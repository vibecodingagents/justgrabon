import { env } from "cloudflare:workers";
import type { AstroCookies } from "astro";
import { hash } from "./payments.ts";
export const cfg = env as unknown as {
  DB: D1Database;
  FILES: R2Bucket;
  SITE_URL: string;
  PAYMENT_MODE: string;
  CREEM_CART_PRODUCT_ID: string;
  CREEM_CHECKOUT?: string;
  CREEM_HOSTED_PLANNER_ID?: string;
  GA_ID: string;
  ADMIN_EMAIL: string;
  SUPPORT_EMAIL: string;
  EMAIL: SendEmail;
  MAIL_FROM: string;
  CREEM_API_KEY: string;
  CREEM_LIVE_WEBHOOK_SECRET?: string;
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
  !cfg.CREEM_WEBHOOK_SECRET &&
  !cfg.CREEM_LIVE_WEBHOOK_SECRET;
export const mode = (u: URL) =>
  demo(u) ? "demo" : cfg.CREEM_LIVE_WEBHOOK_SECRET ? "live" : cfg.PAYMENT_MODE;
// This product uses its own live Creem payment page and Creem file delivery.
// Never infer a live redirect from test mode, a client field or a failed API call.
export function hostedPlanner(p: Product, url: URL) {
  const id = cfg.CREEM_HOSTED_PLANNER_ID;
  return (
    url.origin === cfg.SITE_URL &&
    !demo(url) &&
    !!id &&
    /^prod_[a-zA-Z0-9_-]+$/.test(id) &&
    p.slug === "planner" &&
    p.creem === id &&
    p.published === 1 &&
    !p.is_sample
  );
}
export function hostedProduct(p: Product, url: URL) {
  if (cfg.CREEM_CHECKOUT !== "hosted") return hostedPlanner(p, url);
  return (
    !demo(url) &&
    url.origin === cfg.SITE_URL &&
    !!cfg.CREEM_LIVE_WEBHOOK_SECRET &&
    p.published === 1 &&
    !p.is_sample &&
    !!p.file &&
    /^prod_[a-zA-Z0-9_-]+$/.test(p.creem || "") &&
    p.creem !== cfg.CREEM_CART_PRODUCT_ID
  );
}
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
export async function send(to: string, subject: string, text: string) {
  if (!cfg.EMAIL || !cfg.MAIL_FROM)
    throw Error("Email delivery is not configured");
  await cfg.EMAIL.send({
    from: { name: "JustGrabOn", email: cfg.MAIL_FROM },
    to,
    subject,
    text,
  });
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
