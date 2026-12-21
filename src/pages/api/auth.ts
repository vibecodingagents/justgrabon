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
  const signup = action === "signup";
  const back = (msg: string) =>
    redirect((signup ? "/signup" : "/login") + "?message=" + msg, 303);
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
  if (signup || action === "request") {
    const name = signup ? String(form.get("name") || "").trim() : null;
    if (signup && (!name || name.length > 80 || /[\x00-\x1F\x7F]/.test(name)))
      return back("invalid");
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
      "INSERT INTO auth(token,email,purpose,expires,pending_name) VALUES(?,?,?,unixepoch()+900,?)",
      await hash(code),
      email,
      signup ? "signup" : "login",
      name,
    ).run();
    const link = (signup ? "/verify?signup=1#" : "/verify#") + code;
    if (demo(url)) return redirect(link, 303);
    try {
      await send(
        email,
        signup ? "Confirm your JustGrabOn account" : "Sign in to JustGrabOn",
        "Open this one-time link within 15 minutes to access your library.\n" +
          cfg.SITE_URL +
          link +
          "\nIf you did not request this, ignore this message.",
      );
    } catch {
      await query("DELETE FROM auth WHERE token=?", await hash(code)).run();
      return back("unavailable");
    }
    return back("sent");
  }
  if (action !== "verify") return back("invalid");
  const record = await query(
    "DELETE FROM auth WHERE token=? AND purpose IN ('login','signup') AND expires>unixepoch() RETURNING email,pending_name",
    await hash(String(form.get("token"))),
  ).first<{ email: string; pending_name: string | null }>();
  if (!record) return back("expired");
  const { email, pending_name } = record;
  const session = token(),
    seconds = email === cfg.ADMIN_EMAIL?.toLowerCase() ? 28800 : 604800;
  await query(
    "INSERT INTO customers(email,display_name) VALUES(?,?) ON CONFLICT(email) DO UPDATE SET display_name=coalesce(customers.display_name,excluded.display_name)",
    email,
    pending_name,
  ).run();
  await query(
    "INSERT INTO auth(token,email,purpose,expires) VALUES(?,?,'session',unixepoch()+?)",
    await hash(session),
    email,
    seconds,
  ).run();
  cookies.set("session", session, cookieSettings(url, seconds));
  return redirect("/account", 303);
};
