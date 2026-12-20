import type { APIRoute } from "astro";
import {
  cfg,
  query,
  mode,
  allowed,
  user,
  cookieSettings,
  type Product,
} from "../../lib/store";
import { token, hash, checkoutURL } from "../../lib/payments";
import { fulfill } from "../../lib/fulfill";
export const POST: APIRoute = async ({ url, cookies, request, redirect }) => {
  const fail = () => redirect("/thanks?unavailable=1", 303);
  if (
    !(await allowed("checkout:" + request.headers.get("cf-connecting-ip"), 40))
  )
    return fail();
  const slug = String((await request.formData()).get("slug"));
  const p = await query(
    "SELECT * FROM products WHERE slug=? AND published=1",
    slug,
  ).first<Product>();
  if (!p?.creem || !p.file) return fail();
  const m = mode(url),
    id = crypto.randomUUID(),
    receipt = token(),
    { email } = await user(cookies, url);
  if (
    m !== "demo" &&
    (!["test", "live"].includes(m) ||
      !cfg.CREEM_API_KEY ||
      !cfg.CREEM_WEBHOOK_SECRET ||
      !cfg.RESEND_API_KEY ||
      !p.creem.startsWith("prod_") ||
      !(await cfg.FILES.head(p.file)))
  )
    return fail();
  await query(
    "INSERT INTO intents(id,slug,price,creem,receipt,mode) VALUES(?,?,?,?,?,?)",
    id,
    slug,
    p.price,
    p.creem,
    await hash(receipt),
    m,
  ).run();
  const success = "/thanks?ref=" + id;
  let destination = success;
  if (m === "demo") {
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
        amount: p.price,
        status: "paid",
        currency: "USD",
        product: p.creem,
      },
    };
    await fulfill({ eventType: "checkout.completed", object: o }, m);
  } else {
    try {
      const base =
        m === "live" ? "https://api.creem.io" : "https://test-api.creem.io";
      const res = await fetch(base + "/v1/checkouts", {
        method: "POST",
        headers: {
          "x-api-key": cfg.CREEM_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          product_id: p.creem,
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
