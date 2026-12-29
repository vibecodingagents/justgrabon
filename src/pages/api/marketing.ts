import type { APIRoute } from "astro";
import { query, user } from "../../lib/store";
import { formats } from "../../lib/marketing";
export const POST: APIRoute = async ({ request, cookies, url, redirect }) => {
  if (!(await user(cookies, url)).admin)
    return new Response("Forbidden", { status: 403 });
  const f = await request.formData();
  const values: string[] = [];
  for (const key of Object.keys(formats) as (keyof typeof formats)[]) {
    let value = String(f.get(key) ?? "").trim();
    if (
      key === "verification" &&
      /^<meta\s/i.test(value) &&
      /name=["']google-site-verification["']/i.test(value)
    )
      value = value.match(/content=["']([\w-]+)["']/i)?.[1] ?? value;
    if (value && !formats[key].test(value))
      return new Response(
        "Invalid " +
          key +
          " identifier. Go back and check the field. No settings changed.",
        { status: 400 },
      );
    values.push(value);
  }
  await query(
    "INSERT OR REPLACE INTO marketing(id,ga,pixel,gtm,verification,enabled) VALUES(1,?,?,?,?,?)",
    ...values,
    f.has("enabled") ? 1 : 0,
  ).run();
  return redirect("/admin?marketing=saved#marketing", 303);
};
