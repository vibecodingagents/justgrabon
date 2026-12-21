import { env } from "cloudflare:workers";
import type { AstroCookies } from "astro";
import { hash } from "./payments.ts";
export const cfg = env as unknown as {
  DB: D1Database;
  FILES: R2Bucket;
  SITE_URL: string;
  PAYMENT_MODE: string;
  CREEM_CART_PRODUCT_ID: string;
  GA_ID: string;
  ADMIN_EMAIL: string;
  SUPPORT_EMAIL: string;
  RESEND_API_KEY: string;
  MAIL_FROM: string;
  CREEM_API_KEY: string;
  CREEM_WEBHOOK_SECRET: string;
};
export const db = cfg.DB;
export const query = (sql: string, ...args: unknown[]) =>
  db.prepare(sql).bind(...args);
export const all = async <T>(sql: string, ...args: unknown[]) =>
  (await query(sql, ...args).all<T>()).results;
export type Product = {
  slug: string;
  title: string;
  category: string;
  format: string;
  price: number;
  description: string;
  contents: string;
  cover: string;
  alt: string;
  creem: string;
  file: string;
  published: number;
  is_sample: number;
};
export type Sale = Product & {
  id: string;
  email: string;
  intent: string;
  total: number;
  created: number;
  reason: string | null;
  downloads: number;
  sent: number;
  mode: string;
};
export type Copy = { headline: string; accent: string; intro: string };
export const money = (cents: number) =>
  "$" + (cents / 100).toFixed(cents % 100 ? 2 : 0);
export const demo = (url: URL) =>
  import.meta.env.DEV &&
  ["localhost", "127.0.0.1"].includes(url.hostname) &&
  !cfg.CREEM_API_KEY &&
  !cfg.RESEND_API_KEY;
export const mode = (u: URL) => (demo(u) ? "demo" : cfg.PAYMENT_MODE);
export const list = (admin = false) =>
  all<Product>(
    "SELECT * FROM products " +
      (admin ? "" : "WHERE published=1 ") +
      "ORDER BY created DESC,slug",
  );
export const copy = () => query("SELECT * FROM copy").first<Copy>();
export async function user(cookies: AstroCookies, url: URL) {
  const token = cookies.get("session")?.value;
  const email = token
    ? await query(
        "SELECT email FROM auth WHERE purpose='session' AND token=? AND expires>unixepoch()",
        await hash(token),
      ).first<string>("email")
    : null;
  return {
    email,
    admin:
      !!email &&
      email ===
        (demo(url)
          ? "owner@example.test"
          : cfg.ADMIN_EMAIL?.trim().toLowerCase()),
  };
}
export const cookieSettings = (url: URL, seconds: number) => ({
  httpOnly: true,
  secure: url.protocol === "https:",
  sameSite: "lax" as const,
  maxAge: seconds,
  path: "/",
});
export async function send(
  to: string,
  subject: string,
  text: string,
  key: string,
) {
  if (!cfg.RESEND_API_KEY) throw Error("Email delivery is not configured");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + cfg.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({ from: cfg.MAIL_FROM, to: [to], subject, text }),
  });
  if (!r.ok) throw Error("Email delivery failed");
}
export async function allowed(key: string, limit: number) {
  const k = await hash(key);
  await db.batch([
    query("DELETE FROM throttle WHERE expires<=unixepoch()"),
    query("DELETE FROM auth WHERE expires<=unixepoch()"),
  ]);
  const count = await query(
    "INSERT INTO throttle(key,expires) VALUES(?,unixepoch()+600) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits",
    k,
  ).first<number>("hits");
  return !!count && count <= limit;
}
