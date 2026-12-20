import type { APIRoute } from "astro";
import { getCart, setCart, isSlug, limit, getItems } from "../../lib/cart";
export const POST: APIRoute = async ({ request, cookies, url, redirect }) => {
  const data = await request.formData();
  const action = data.get("action"),
    slug = String(data.get("slug") || "");
  let cart = getCart(cookies);
  const ajax = request.headers.get("Accept") === "application/json";
  const error = (reason: string) =>
    ajax
      ? Response.json({ error: reason }, { status: 409 })
      : redirect("/cart?notice=" + reason, 303);
  if (action === "clear") cart = [];
  else if (!isSlug(slug)) return error("unavailable");
  else if (action === "remove") cart = cart.filter((s) => s !== slug);
  else if (action === "add") {
    if (!cart.includes(slug)) {
      if (cart.length >= limit) return error("limit");
      if (!(await getItems([slug])).length) return error("unavailable");
      cart.push(slug);
    }
  } else return error("unavailable");
  setCart(cookies, url, cart);
  return ajax ? Response.json({ slugs: cart }) : redirect("/cart", 303);
};
