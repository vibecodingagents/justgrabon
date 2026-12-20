import type { APIRoute } from "astro";
import {
  cfg,
  query,
  demo,
  cookieSettings,
  send,
  allowed,
} from "../../lib/store";
import { token, hash, address } from "../../lib/payments";
export const POST: APIRoute = async ({ url, cookies, request, redirect }) => {
  const form = await request.formData(),
    action = form.get("action");
  const back = (msg: string) => redirect("/account?message=" + msg, 303);
  if (action === "logout") {
    await query(
      "DELETE FROM auth WHERE token=?",
      await hash(cookies.get("session")?.value || ""),
    ).run();
    cookies.delete("session", { path: "/" });
    for (const c of request.headers.get("cookie")?.split(";") || []) {
      const name = c.trim().split("=")[0];
      if (/^receipt_[a-f0-9-]+$/.test(name))
        cookies.delete(name, { path: "/" });
    }
    return redirect("/", 303);
  }
  if (action === "request") {
    const email = address(form.get("email"));
    if (!email) return back("invalid");
    if (
      !(await allowed(
        "login:" + request.headers.get("cf-connecting-ip"),
        20,
      )) ||
      !(await allowed("email:" + email, 5))
    )
      return back("limit");
    const code = token();
    await query(
      "INSERT INTO auth VALUES(?,?,'login',unixepoch()+900)",
      await hash(code),
      email,
    ).run();
    const link = "/verify#" + code;
    if (demo(url)) return redirect(link, 303);
    try {
      await send(
        email,
        "Sign in to JustGrabOn",
        "Open this one-time link within 15 minutes to access your library.\n" +
          cfg.SITE_URL +
          link +
          "\nIf you did not request this, ignore this message.",
        crypto.randomUUID(),
      );
    } catch {
      return back("unavailable");
    }
    return back("sent");
  }
  if (action !== "verify") return back("invalid");
  const email = await query(
    "DELETE FROM auth WHERE token=? AND purpose='login' AND expires>unixepoch() RETURNING email",
    await hash(String(form.get("token"))),
  ).first<string>("email");
  if (!email) return back("invalid");
  const session = token(),
    seconds = email === cfg.ADMIN_EMAIL?.toLowerCase() ? 28800 : 604800;
  await query("INSERT OR IGNORE INTO customers(email) VALUES(?)", email).run();
  await query(
    "INSERT INTO auth VALUES(?,?,'session',unixepoch()+?)",
    await hash(session),
    email,
    seconds,
  ).run();
  cookies.set("session", session, cookieSettings(url, seconds));
  return redirect("/account", 303);
};
