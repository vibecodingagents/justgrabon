import type { AstroCookies } from "astro";
import { all, type Product } from "./store";

export const limit = 25;
export const isSlug = (slug: string) => /^[a-z0-9][a-z0-9-]{0,70}$/.test(slug);
export function getCart(cookies: AstroCookies) {
  return [
    ...new Set(
      (cookies.get("jgo_cart")?.value ?? "").split(".").filter(isSlug),
    ),
  ].slice(0, limit);
}
export function setCart(cookies: AstroCookies, url: URL, slugs: string[]) {
  if (slugs.length)
    cookies.set("jgo_cart", slugs.join("."), {
      path: "/",
      maxAge: 2592000,
      httpOnly: true,
      sameSite: "lax",
      secure: url.protocol === "https:",
    });
  else cookies.delete("jgo_cart", { path: "/" });
}
export async function getItems(slugs: string[]) {
  if (!slugs.length) return [];
  const rows = await all<Product>(
    "SELECT * FROM products WHERE published=1 AND is_sample=0 AND slug IN (" +
      slugs.map(() => "?").join(",") +
      ")",
    ...slugs,
  );
  return rows.sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug));
}
export const subtotal = (items: Product[]) =>
  items.reduce((sum, item) => sum + item.price, 0);
