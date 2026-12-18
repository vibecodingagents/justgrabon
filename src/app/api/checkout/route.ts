import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, getEnv } from "@/lib/cf";
import { plans } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { createCheckout } from "@/lib/creem";
import { rateLimit } from "@/lib/rate-limit";

/** Pricing "Buy" form → Creem hosted checkout. */
export async function POST(req: NextRequest) {
  const env = getEnv();
  const back = (error: string) => NextResponse.redirect(`${env.APP_URL}/pricing?error=${error}`, 303);

  const ip = req.headers.get("cf-connecting-ip") ?? "unknown";
  if (!(await rateLimit(`checkout:${ip}`, 20, 600))) return back("rate");

  const form = await req.formData();
  const planId = String(form.get("planId") ?? "");
  const discountCode = String(form.get("discountCode") ?? "").trim() || undefined;
  const plan = await getDb().query.plans.findFirst({ where: eq(plans.id, planId) });
  if (!plan || !plan.active || !plan.creemProductId) return back("unavailable");

  const user = await getCurrentUser();
  try {
    const checkout = await createCheckout({
      productId: plan.creemProductId,
      requestId: crypto.randomUUID(),
      successUrl: `${env.APP_URL}/checkout/success`,
      email: user?.email,
      discountCode,
      metadata: { planId: plan.id, ...(user ? { userId: user.id, email: user.email } : {}) },
    });
    return NextResponse.redirect(checkout.url, 303);
  } catch (err) {
    console.error("[checkout]", err);
    return back("checkout");
  }
}
