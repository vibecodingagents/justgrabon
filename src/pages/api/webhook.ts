import type { APIRoute } from "astro";
import { cfg } from "../../lib/store";
import { validSignature } from "../../lib/payments";
import { fulfill } from "../../lib/fulfill";
export const POST: APIRoute = async ({ request }) => {
  const raw = await request.text();
  if (
    !(await validSignature(
      raw,
      request.headers.get("creem-signature") || "",
      cfg.CREEM_WEBHOOK_SECRET,
    ))
  )
    return new Response(null, { status: 401 });
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  try {
    return new Response(null, {
      status: await fulfill(event, cfg.PAYMENT_MODE),
    });
  } catch {
    console.error("Order processing or email failed. Retry webhook.");
    return new Response(null, { status: 503 });
  }
};
