import type { APIRoute } from "astro";
import { allowed, cfg, demo, query, send, user } from "../../lib/store";
import { salesRecipient } from "../../lib/sales-alerts";
import { previewPlanner } from "../../lib/planner-preview";
// A single reusable admin preview, separate from both Creem and paid totals.
export const POST: APIRoute = async ({ cookies, url, redirect, request }) => {
  const { admin, email } = await user(cookies, url);
  if (
    !admin ||
    !email ||
    email !== salesRecipient() ||
    demo(url) ||
    request.headers.get("origin") !== url.origin
  )
    return new Response("Forbidden", { status: 403 });
  const result = (status: string) =>
    redirect("/admin?alert=" + status + "#sales-alerts", 303);
  if (url.searchParams.get("action") === "customer-email") {
    if (!(await allowed("admin:planner-customer-email", 3))) return result("limit");
    const order = await query(
      "SELECT intent,file FROM purchased_items WHERE email=? AND mode='admin-preview' AND slug='planner' AND reason IS NULL AND total=0 LIMIT 1",
      email,
    ).first<{intent:string;file:string}>();
    if (!order?.file || !(await cfg.FILES.head(order.file))) return result("missing");
    const download = cfg.SITE_URL + "/api/download?ref=" + encodeURIComponent(order.intent) + "&item=planner";
    try {
      await send(email, "[TEST] Your JustGrabOn Planner is ready", [
        "Your Marigold 2027 Planner is ready to download.",
        "This is a test delivery. You were charged $0.00 USD.",
        "",
        "Download the Planner ZIP while signed in",
        download,
        "",
        "If you’re signed out, open My library and sign in with this email address. Select Download next to Planner.",
        cfg.SITE_URL + "/account",
        "",
        "Need help? " + cfg.SUPPORT_EMAIL,
        "JustGrabOn",
      ].join("\n"));
      return result("customer");
    } catch {
      return result("unavailable");
    }
  }
  if (!(await allowed("admin:preview-planner", 3))) return result("limit");
  return result(await previewPlanner(url));
};
