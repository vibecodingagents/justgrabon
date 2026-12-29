import type { APIRoute } from "astro";
import { query, user, cfg, mode, type Sale } from "../../lib/store";
import { hash } from "../../lib/payments";
export const GET: APIRoute = async ({ url, cookies }) => {
  const id = url.searchParams.get("ref") || "";
  if (!/^[a-f0-9-]{36}$/.test(id))
    return new Response("Invalid link", { status: 400 });
  const { email, admin } = await user(cookies, url);
  const receipt = await hash(cookies.get("receipt_" + id)?.value || "");
  const item = url.searchParams.get("item");
  const sale = await query(
    "SELECT * FROM purchased_items WHERE intent=? AND (mode=? OR (mode='admin-preview' AND ?=1 AND email=?)) AND (slug=? OR (? IS NULL AND position=0)) AND reason IS NULL AND (email=? OR intent IN (SELECT id FROM intents WHERE receipt=? AND created>unixepoch()-3600))",
    id,
    mode(url),
    admin ? 1 : 0,
    email,
    item,
    item,
    email,
    receipt,
  ).first<Sale>();
  if (!sale)
    return new Response(
      "Sign in with your purchase email to access this file.",
      { status: 403 },
    );
  if (!sale.file)
    return new Response("Use the download link in your Creem receipt.", {
      status: 404,
    });
  const file = await cfg.FILES.get(sale.file);
  if (!file)
    return new Response("File unavailable. Contact support.", { status: 503 });
  await query(
    "UPDATE orders SET downloads=downloads+1 WHERE id=?",
    sale.id,
  ).run();
  const ext = sale.file.match(/\.[a-zA-Z0-9]{1,12}$/)?.[0] || ".bin";
  return new Response(file.body, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": 'attachment; filename="' + sale.slug + ext + '"',
      "Cache-Control": "private, no-store",
    },
  });
};
