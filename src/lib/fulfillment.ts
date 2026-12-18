import "server-only";
import { eq, or } from "drizzle-orm";
import { getDb, getEnv } from "./cf";
import { licenses, orders, plans, auditLog } from "@/db/schema";
import { generateLicenseKey } from "./crypto";
import { upsertUser, createLoginLink } from "./auth";
import { sendEmail, emailLayout, button } from "./email";
import { refId } from "./creem";
import { formatPrice } from "./format";

type CreemCustomer = { id?: string; email?: string; name?: string | null };
type CreemOrder = { id?: string; amount?: number; amount_paid?: number; currency?: string };
type CreemCheckout = {
  id: string;
  product?: unknown;
  order?: CreemOrder;
  customer?: CreemCustomer | string;
  metadata?: Record<string, string>;
};

/** checkout.completed → user + order + license + email. Safe to run twice. */
export async function fulfillCheckout(checkout: CreemCheckout) {
  const db = getDb();
  const existing = await db.query.orders.findFirst({
    where: eq(orders.creemCheckoutId, checkout.id),
  });
  if (existing) return existing;

  const productId = refId(checkout.product);
  const planId = checkout.metadata?.planId;
  const plan = await db.query.plans.findFirst({
    where: planId
      ? eq(plans.id, planId)
      : productId
        ? eq(plans.creemProductId, productId)
        : undefined,
  });
  if (!plan) throw new Error(`No plan for checkout ${checkout.id} (product ${productId})`);

  const customer = typeof checkout.customer === "object" ? checkout.customer : undefined;
  const email = customer?.email ?? checkout.metadata?.email;
  if (!email) throw new Error(`No customer email on checkout ${checkout.id}`);
  const user = await upsertUser(email, {
    name: customer?.name ?? undefined,
    creemCustomerId: customer?.id ?? refId(checkout.customer),
  });

  const [order] = await db
    .insert(orders)
    .values({
      userId: user.id,
      planId: plan.id,
      creemCheckoutId: checkout.id,
      creemOrderId: checkout.order?.id,
      creemCustomerId: customer?.id ?? refId(checkout.customer),
      amountCents: checkout.order?.amount_paid ?? checkout.order?.amount ?? plan.priceCents,
      currency: (checkout.order?.currency ?? plan.currency).toUpperCase(),
    })
    .onConflictDoNothing()
    .returning();
  if (!order) {
    return db.query.orders.findFirst({ where: eq(orders.creemCheckoutId, checkout.id) });
  }

  const key = generateLicenseKey();
  await db.insert(licenses).values({
    key,
    userId: user.id,
    orderId: order.id,
    planId: plan.id,
    sitesAllowed: plan.sitesAllowed,
    updatesUntil:
      plan.updatesMonths === 0 ? null : new Date(Date.now() + plan.updatesMonths * 30 * 86_400_000),
  });

  const link = await createLoginLink(user.email, "/account");
  await sendEmail({
    to: user.email,
    subject: `Your ${plan.name} license for JustGrabOn CMS`,
    html: emailLayout(
      "Thanks for your purchase!",
      `<p>You bought the <strong>${plan.name}</strong> plan (${formatPrice(order.amountCents, order.currency)}).</p>
       <p>Your license key:</p>
       <p style="font-family:monospace;font-size:18px;background:#f1f5f9;padding:12px 16px;border-radius:8px">${key}</p>
       <p>Download the CMS and manage your sites in your dashboard:</p>
       <p>${button(link, "Open my dashboard")}</p>
       <p style="font-size:13px;color:#64748b">This sign-in link expires in 20 minutes. Afterwards, sign in at ${getEnv().APP_URL}/login</p>`,
    ),
    text: `License key: ${key}\nDashboard: ${link}`,
  });
  return order;
}

/** refund.created / dispute.created → mark order and revoke its licenses. */
export async function revokeForOrder(
  ref: { checkoutId?: string; orderId?: string },
  status: "refunded" | "disputed",
) {
  const db = getDb();
  const conds = [
    ref.checkoutId ? eq(orders.creemCheckoutId, ref.checkoutId) : undefined,
    ref.orderId ? eq(orders.creemOrderId, ref.orderId) : undefined,
  ].filter(Boolean);
  if (!conds.length) return;
  const order = await db.query.orders.findFirst({ where: or(...conds) });
  if (!order) return;
  await db.update(orders).set({ status }).where(eq(orders.id, order.id));
  await db.update(licenses).set({ status: "revoked" }).where(eq(licenses.orderId, order.id));
  await db.insert(auditLog).values({ action: `order.${status}`, target: order.id });
}
