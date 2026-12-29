import type { APIRoute } from "astro";
import {
  cfg,
  db,
  query,
  mode,
  hostedProduct,
  allowed,
  user,
  cookieSettings,
} from "../../lib/store";
import { getCart, getItems, subtotal, isSlug } from "../../lib/cart";
import { token, hash, checkoutURL } from "../../lib/payments";
import { fulfill } from "../../lib/fulfill";
export const POST: APIRoute = async ({ url, cookies, request, redirect }) => {
  const form = await request.formData();
  const cart = form.get("source") === "cart";
  const fail = () =>
    redirect(cart ? "/cart?notice=checkout" : "/thanks?unavailable=1", 303);
  if (
    !(await allowed("checkout:" + request.headers.get("cf-connecting-ip"), 40))
  )
    return fail();
  const slugs = cart ? getCart(cookies) : [String(form.get("slug") || "")];
  if (!slugs.length || !slugs.every(isSlug)) return fail();
  const items = await getItems(slugs);
  if (
    cart &&
    (items.length !== slugs.length ||
      form.get("snapshot") !==
        items.map((p) => p.slug + ":" + p.price).join(","))
  )
    return redirect("/cart?notice=changed", 303);
  const hosted = items.find((p) => hostedProduct(p, url));
  if (hosted) {
    if (items.length !== 1) return redirect("/cart?notice=separate", 303);
    if (cfg.CREEM_CHECKOUT === "hosted") {
      if (!cfg.EMAIL || !cfg.MAIL_FROM || !(await cfg.FILES.head(hosted.file)))
        return fail();
    } else if (hosted.price !== 1999) return fail();
    return redirect("https://www.creem.io/payment/" + hosted.creem, 303);
  }
  if (cfg.CREEM_CHECKOUT === "hosted" && mode(url) !== "demo") return fail();
  if (!items.length || items.some((p) => !p.creem || !p.file)) return fail();
  const m = mode(url),
    id = crypto.randomUUID(),
    receipt = token(),
    { email } = await user(cookies, url);
  const price = subtotal(items);
  const base =
    m === "live" ? "https://api.creem.io" : "https://test-api.creem.io";
  if (m !== "demo") {
    if (
      m !== cfg.PAYMENT_MODE ||
      !["test", "live"].includes(m) ||
      !cfg.CREEM_API_KEY ||
      !cfg.CREEM_WEBHOOK_SECRET ||
      !cfg.EMAIL ||
      !cfg.MAIL_FROM ||
      items.some((p) => !p.creem.startsWith("prod_"))
    )
      return fail();
    if (
      (await Promise.all(items.map((p) => cfg.FILES.head(p.file)))).some(
        (f) => !f,
      )
    )
      return fail();
  }
  const multiple = items.length > 1;
  const creem = multiple
    ? m === "demo"
      ? "demo_cart"
      : cfg.CREEM_CART_PRODUCT_ID
    : items[0].creem;
  if (
    m !== "demo" &&
    multiple &&
    (!/^prod_[a-zA-Z0-9_-]+$/.test(creem) || price < 100 || price > 99999999)
  )
    return fail();
  await db.batch([
    query(
      "INSERT INTO intents(id,slug,price,creem,receipt,mode) VALUES(?,?,?,?,?,?)",
      id,
      items[0].slug,
      price,
      creem,
      await hash(receipt),
      m,
    ),
    ...items.map((p, i) =>
      query(
        "INSERT INTO checkout_lines(intent,slug,price,position) VALUES(?,?,?,?)",
        id,
        p.slug,
        p.price,
        i,
      ),
    ),
  ]);
  const success = "/thanks?ref=" + id;
  let destination = success;
  if (m === "demo") {
    for (const p of items)
      if (p.file.startsWith("demo/"))
        await cfg.FILES.put(
          p.file,
          "JustGrabOn preview • " +
            p.title +
            "\nSample file only. No payment was made.",
        );
    const o = {
      request_id: id,
      status: "completed",
      customer: { email: email || "buyer@example.test" },
      order: {
        id: "demo_" + id,
        amount: price,
        status: "paid",
        currency: "USD",
        product: creem,
      },
    };
    if (
      (await fulfill({ eventType: "checkout.completed", object: o }, m)) !== 200
    )
      return fail();
  } else {
    try {
      const res = await fetch(base + "/v1/checkouts", {
        method: "POST",
        headers: {
          "x-api-key": cfg.CREEM_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          product_id: creem,
          ...(multiple
            ? {
                custom_price: price,
                metadata: { item_count: String(items.length) },
              }
            : {}),
          units: 1,
          request_id: id,
          success_url: cfg.SITE_URL + success,
          ...(email ? { customer: { email } } : {}),
        }),
      });
      if (!res.ok) return fail();
      destination = checkoutURL(
        ((await res.json()) as { checkout_url: string }).checkout_url,
      );
    } catch {
      return fail();
    }
  }
  cookies.set("receipt_" + id, receipt, cookieSettings(url, 3600));
  return redirect(destination, 303);
};
