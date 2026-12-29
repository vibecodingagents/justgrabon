import type { APIRoute } from "astro";
import { allowed, demo, user } from "../../lib/store";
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
  if (!(await allowed("admin:preview-planner", 3))) return result("limit");
  return result(await previewPlanner(url));
};
