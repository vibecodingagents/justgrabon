import { cfg, db, query, send, type Sale } from "./store";
import { paid, type Intent } from "./payments";
import { salesRecipient, sendSalesAlert } from "./sales-alerts";

// Use independent, expiring claims so retries can deliver only the missing email.
async function deliverOnce(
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
      "INSERT OR IGNORE INTO orders(id,intent,email,total,admin_sent) VALUES(?,?,?,?,?)",
      payment.id,
      intent.id,
      payment.email,
      payment.total,
      mode !== "demo" && salesRecipient() ? 0 : null,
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
