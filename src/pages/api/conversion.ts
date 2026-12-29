import type { APIRoute } from "astro";
import { marketing } from "../../lib/marketing";
import { query, user, mode } from "../../lib/store";
import { hash } from "../../lib/payments";
export const POST: APIRoute = async ({ request, url, cookies }) => {
  const empty = () => new Response(null, { status: 204 });
  if (mode(url) !== "live" || request.headers.get("x-store-consent") !== "yes")
    return empty();
  const settings = await marketing();
  if (!settings.enabled || !(settings.ga || settings.pixel || settings.gtm))
    return empty();
  const { email } = await user(cookies, url);
  const checkout = request.headers.get("x-checkout") || "";
  if (!email && !checkout) return empty();
  // A checkout identifier can only match an already verified order. Never expose buyer data.
  const sale = await query(
    `SELECT s.id,s.slug,s.title,s.total FROM sales s JOIN purchase_metrics m ON m.sale=s.id
 WHERE s.mode='live' AND s.reason IS NULL AND s.total>0 AND m.reported IS NULL
 AND s.created>=? AND s.created>unixepoch()-86400
 AND ((?<>'' AND m.checkout=?) OR (?='' AND s.email=?))
 ORDER BY s.created DESC LIMIT 1`,
    settings.updated,
    checkout,
    checkout,
    checkout,
    email,
  ).first<{ id: string; slug: string; title: string; total: number }>();
  if (!sale) return empty();
  const claimed = await query(
    "UPDATE purchase_metrics SET reported=unixepoch() WHERE sale=? AND reported IS NULL RETURNING sale",
    sale.id,
  ).first();
  if (!claimed) return empty();
  return Response.json({
    transaction_id: await hash(sale.id),
    value: sale.total / 100,
    items: [
      {
        item_id: sale.slug,
        item_name: sale.title,
        price: sale.total / 100,
        quantity: 1,
      },
    ],
  });
};
