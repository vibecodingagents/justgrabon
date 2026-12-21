import { cfg, db, query, send, type Sale } from "./store";
import { paid, type Intent } from "./payments";
export async function fulfill(event: any, mode: string) {
  const c = event?.object;
  if (["refund.created", "dispute.created"].includes(event?.eventType)) {
    const id =
      c?.order?.id ?? c?.transaction?.order?.id ?? c?.transaction?.order;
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
  if (!c?.request_id) return 200;
  const intent = await query(
    "SELECT * FROM intents WHERE id=? AND mode=?",
    c.request_id,
    mode,
  ).first<Intent>();
  if (!intent) return 200;
  const payment = paid(c, intent);
  if (!payment) return 422;
  await db.batch([
    query("INSERT OR IGNORE INTO customers(email) VALUES(?)", payment.email),
    query(
      "INSERT OR IGNORE INTO orders(id,intent,email,total) VALUES(?,?,?,?)",
      payment.id,
      intent.id,
      payment.email,
      payment.total,
    ),
  ]);
  const sale = await query(
    "SELECT * FROM order_summary WHERE id=? AND intent=?",
    payment.id,
    intent.id,
  ).first<Sale>();
  if (!sale) return 409;
  if (!sale.reason && !sale.sent && mode !== "demo") {
    // Serialize concurrent Creem retries. The lease expires if a Worker stops mid-send.
    const key = "receipt:" + sale.id;
    const lock = await query(
      `INSERT INTO throttle(key,expires) SELECT ?,unixepoch()+300
       WHERE EXISTS (SELECT 1 FROM sales WHERE id=? AND sent=0 AND reason IS NULL)
       ON CONFLICT(key) DO UPDATE SET expires=excluded.expires
       WHERE throttle.expires<=unixepoch() RETURNING expires`,
      key,
      sale.id,
    ).first<number>("expires");
    if (!lock) return 200;
    try {
      await send(
        sale.email,
        "Your JustGrabOn order is ready",
        `Thanks for buying ${sale.title}.\n\nOpen your library to download your purchase. Sign in with this email address.\n${cfg.SITE_URL}/account\n\nOrder ${sale.id}\nNeed help? ${cfg.SUPPORT_EMAIL}`,
      );
      await query("UPDATE orders SET sent=1 WHERE id=?", sale.id).run();
    } finally {
      await query(
        "DELETE FROM throttle WHERE key=? AND expires=?",
        key,
        lock,
      ).run();
    }
  }
  return 200;
}
