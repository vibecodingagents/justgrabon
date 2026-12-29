import {
  cfg,
  db,
  hostedPlanner,
  query,
  type Product,
  type Sale,
} from "./store";
import { hash, token } from "./payments";
import { deliverOnce } from "./fulfill";
import { salesRecipient, sendSalesAlert } from "./sales-alerts";

// Never use sample customer data or grant access to another recipient.
export async function previewPlanner(url: URL) {
  const email = salesRecipient();
  if (!email) return "unavailable";
  const p = await query(
    "SELECT * FROM products WHERE slug='planner'",
  ).first<Product>();
  if (
    !p ||
    !hostedPlanner(p, url) ||
    !p.file ||
    !(await cfg.FILES.head(p.file))
  )
    return "missing";
  const id = "TEST-PLANNER-" + (await hash(email)).slice(0, 16);
  const ref = crypto.randomUUID();
  await db.batch([
    query("INSERT OR IGNORE INTO customers(email) VALUES(?)", email),
    query(
      "INSERT INTO intents(id,slug,price,creem,receipt,mode) SELECT ?, 'planner', ?, ?, ?, 'admin-preview' WHERE NOT EXISTS (SELECT 1 FROM orders WHERE id=?)",
      ref,
      p.price,
      p.creem,
      await hash(token()),
      id,
    ),
    query(
      "INSERT OR IGNORE INTO orders(id,intent,email,total,sent,admin_sent) VALUES(?,?,?,0,1,0)",
      id,
      ref,
      email,
    ),
  ]);
  const sale = await query(
    "SELECT * FROM order_summary WHERE id=? AND email=? AND mode='admin-preview'",
    id,
    email,
  ).first<Sale>();
  if (!sale) return "missing";
  try {
    await deliverOnce(id, "admin_sent", () => sendSalesAlert(sale));
  } catch {
    return "unavailable";
  }
  return "preview";
}
