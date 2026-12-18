import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, getEnv } from "@/lib/cf";
import { webhookEvents } from "@/db/schema";
import { verifyCreemWebhook, refId } from "@/lib/creem";
import { fulfillCheckout, revokeForOrder } from "@/lib/fulfillment";

type CreemEvent = {
  id: string;
  eventType?: string;
  type?: string;
  object?: Record<string, unknown>;
  data?: Record<string, unknown>;
};

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const env = getEnv();
  if (!(await verifyCreemWebhook(raw, req.headers, env.CREEM_WEBHOOK_SECRET))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  const event = JSON.parse(raw) as CreemEvent;
  const type = event.eventType ?? event.type ?? "unknown";
  const obj = (event.object ?? event.data ?? {}) as Record<string, unknown>;
  const db = getDb();

  // Idempotency: Creem retries until it gets a 2xx; process each event id once.
  const inserted = await db
    .insert(webhookEvents)
    .values({ id: event.id, type })
    .onConflictDoNothing()
    .returning();
  if (!inserted.length) return NextResponse.json({ ok: true, duplicate: true });

  try {
    switch (type) {
      case "checkout.completed":
        await fulfillCheckout(obj as Parameters<typeof fulfillCheckout>[0]);
        break;
      case "refund.created":
        await revokeForOrder({ checkoutId: refId(obj.checkout), orderId: refId(obj.order) }, "refunded");
        break;
      case "dispute.created":
        await revokeForOrder({ checkoutId: refId(obj.checkout), orderId: refId(obj.order) }, "disputed");
        break;
      default:
        // Subscription events etc. are recorded but need no action for one-time licenses.
        break;
    }
  } catch (err) {
    // Let Creem retry: forget the event so the retry is processed.
    await db.delete(webhookEvents).where(eq(webhookEvents.id, event.id));
    console.error(`[webhook] ${type} failed`, err);
    return NextResponse.json({ error: "processing failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
