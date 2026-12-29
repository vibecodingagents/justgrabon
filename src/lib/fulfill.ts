import { cfg, db, query, send, type Sale } from "./store";
import { hash, token, paid, type Intent } from "./payments";
import { salesRecipient, sendSalesAlert } from "./sales-alerts";

// Use independent, expiring claims so retries can deliver only the missing email.
export async function deliverOnce(
  id: string,
  column: "sent" | "admin_sent",
  deliver: () => Promise<void>,
) {
  const key = (column === "sent" ? "receipt:" : "sale-alert:") + id;
  const lock = await query(
    `INSERT INTO throttle(key,expires) SELECT ?,unixepoch()+90
     WHERE EXISTS (SELECT 1 FROM orders WHERE id=? AND ${column}=0)
     AND NOT EXISTS (SELECT 1 FROM revoked WHERE id=?)
     ON CONFLICT(key) DO UPDATE SET expires=excluded.expires
     WHERE throttle.expires<=unixepoch() RETURNING expires`,
    key,
    id,
    id,
  ).first<number>("expires");
  if (!lock) return;
  try {
    await deliver();
    await query(`UPDATE orders SET ${column}=1 WHERE id=?`, id).run();
  } finally {
    await query(
      "DELETE FROM throttle WHERE key=? AND expires=?",
      key,
      lock,
    ).run();
  }
}

export async function fulfill(event: any, mode: string, hosted = false) {
  const c = event?.object;
  if (
    hosted &&
    (mode !== "live" ||
      [event, c, c?.order, c?.product, c?.transaction, c?.customer].some(
        (value) =>
          value?.mode && !["prod", "production", "live"].includes(value.mode),
      ))
  )
    return 200;
  if (["refund.created", "dispute.created"].includes(event?.eventType)) {
    const id =
      c?.order?.id ??
      (typeof c?.order === "string" ? c.order : undefined) ??
      c?.transaction?.order?.id ??
      c?.transaction?.order;
    if (typeof id !== "string" || !id) return 400;
    if (
      event.eventType === "refund.created" &&
      c.status &&
      c.status !== "succeeded"
    )
      return 200;
    // A reversal may be delivered before checkout.completed.
    await query(
      "INSERT OR IGNORE INTO revoked(id,reason) VALUES(?,?)",
      id,
      event.eventType,
    ).run();
    return 200;
  }
  if (event?.eventType !== "checkout.completed") return 200;
  let intent: Intent | null;
  if (hosted) {
    const product = cfg.CREEM_HOSTED_PLANNER_ID;
    if (!product || c?.order?.product !== product) return 200;
    if (
      typeof c.order.id !== "string" ||
      !c.order.id ||
      !Number.isSafeInteger(c.order.amount_paid)
    )
      return 422;
    const planner = await query(
      "SELECT price FROM products WHERE slug='planner' AND creem=? AND is_sample=0",
      product,
    ).first<number>("price");
    if (planner !== 1999) return 409;
    // Stable across concurrent deliveries. Only an authenticated buyer can access it.
    const key = await hash("hosted:" + c.order.id);
    const id = [
      key.slice(0, 8),
      key.slice(8, 12),
      key.slice(12, 16),
      key.slice(16, 20),
      key.slice(20, 32),
    ].join("-");
    intent = { id, mode, price: planner, creem: product };
  } else {
    if (!c?.request_id) return 200;
    intent = await query(
      "SELECT * FROM intents WHERE id=? AND mode=?",
      c.request_id,
      mode,
    ).first<Intent>();
    if (!intent) return 200;
  }
  const payment = paid(hosted ? { ...c, request_id: intent.id } : c, intent);
  if (!payment) return 422;
  await db.batch([
    ...(hosted
      ? [
          query(
            "INSERT OR IGNORE INTO intents(id,slug,price,creem,receipt,mode) VALUES(?,'planner',?,?,?,'live')",
            intent.id,
            intent.price,
            intent.creem,
            await hash(token()),
          ),
        ]
      : []),
    query("INSERT OR IGNORE INTO customers(email) VALUES(?)", payment.email),
    query(
      "INSERT OR IGNORE INTO orders(id,intent,email,total,admin_sent,sent) VALUES(?,?,?,?,?,?)",
      payment.id,
      intent.id,
      payment.email,
      payment.total,
      mode !== "demo" && salesRecipient() ? 0 : null,
      hosted ? 1 : 0, // Creem delivers the hosted file and receipt.
    ),
  ]);
  const sale = await query(
    "SELECT s.*,o.admin_sent FROM order_summary s JOIN orders o ON o.id=s.id WHERE s.id=? AND s.intent=?",
    payment.id,
    intent.id,
  ).first<Sale & { admin_sent: number | null }>();
  if (!sale) return 409;
  if (sale.reason || mode === "demo") return 200;

  // The purchase is already committed. Finish both attempts before asking
  // Creem to retry, so one delivery failure never cancels the other.
  const deliveries: Promise<void>[] = [];
  if (!sale.sent) {
    deliveries.push(
      deliverOnce(sale.id, "sent", () =>
        send(
          sale.email,
          "Your JustGrabOn order is ready",
          `Thanks for buying ${sale.title}.\n\nOpen your library to download your purchase. Sign in with this email address.\n${cfg.SITE_URL}/account\n\nOrder ${sale.id}\nNeed help? ${cfg.SUPPORT_EMAIL}`,
        ),
      ),
    );
  }
  if (sale.admin_sent === 0) {
    deliveries.push(
      deliverOnce(sale.id, "admin_sent", () => sendSalesAlert(sale)),
    );
  }
  const results = await Promise.allSettled(deliveries);
  if (results.some((r) => r.status === "rejected"))
    throw Error("Order email pending");
  return 200;
}
