import type { APIRoute } from "astro";
import { cfg } from "../../lib/store";
import { validSignature } from "../../lib/payments";
import { previewPlanner } from "../../lib/planner-preview";
import { fulfill } from "../../lib/fulfill";
export const POST: APIRoute = async ({ request, url }) => {
  const hosted = url.pathname === "/api/creem-live";
  const secret = hosted
    ? cfg.CREEM_LIVE_WEBHOOK_SECRET
    : cfg.CREEM_WEBHOOK_SECRET;
  if (!secret) return new Response(null, { status: 401 });
  const raw = await request.text();
  if (
    !(await validSignature(
      raw,
      request.headers.get("creem-signature") || "",
      secret,
    ))
  )
    return new Response(null, { status: 401 });
  // A test endpoint must never change a live order, even on refunds.
  if (!hosted && cfg.CREEM_LIVE_WEBHOOK_SECRET && cfg.PAYMENT_MODE !== "live")
    return new Response(null, { status: 204 });
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  try {
    // Dashboard samples sent to this specific live endpoint are signed with
    // the live secret. Only the store owner gets one isolated $0 preview.
    if (
      hosted &&
      event?.eventType === "checkout.completed" &&
      [event.mode, event.object?.mode, event.object?.order?.mode].includes(
        "test",
      )
    ) {
      const status = await previewPlanner(url);
      return new Response(null, {
        status: status === "unavailable" ? 503 : 200,
      });
    }
    return new Response(null, {
      status: await fulfill(event, hosted ? "live" : cfg.PAYMENT_MODE, hosted),
    });
  } catch {
    console.error("Order processing or email failed. Retry webhook.");
    return new Response(null, { status: 503 });
  }
};
