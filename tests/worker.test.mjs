import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
test("compiled Worker with real local D1 and R2 handles webhooks and revokes access", async () => {
  assert.ok(existsSync("dist/server/entry.mjs"), "Run npm run build first");
  const { outputFiles } = await build({
    entryPoints: ["dist/server/entry.mjs"],
    bundle: true,
    format: "esm",
    write: false,
    platform: "neutral",
    external: ["node:*", "cloudflare:*"],
  });
  let checkoutBody;
  const emails = [];
  let failDelivery = false;
  const sender = "orders@justgrabon.com";
  const origin = "https://shop.example.test";
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      workers: [
        {
          name: "store",
          serviceBindings: { EMAIL: "outbox" },
          modules: true,
          script: outputFiles[0].text,
          compatibilityDate: "2026-08-01",
          compatibilityFlags: ["nodejs_compat"],
          d1Databases: ["DB"],
          r2Buckets: ["FILES"],
          bindings: {
            SITE_URL: origin,
            RELEASE_SHA: "test-revision",
            PAYMENT_MODE: "test",
            CREEM_WEBHOOK_SECRET: "fixture",
            MAIL_FROM: sender,
            SUPPORT_EMAIL: "support@justgrabon.com",
            CREEM_API_KEY: "fixture",
            CREEM_CART_PRODUCT_ID: "prod_cart",
          },
          outboundService: async (req) => {
            const host = new URL(req.url).hostname;
            if (host === "test-api.creem.io") {
              checkoutBody = await req.json();
              return Response.json({
                checkout_url: "https://checkout.creem.io/example",
              });
            }
            throw Error("Unexpected outbound request");
          },
        },
        {
          // Validate real binding calls locally and capture only simulated messages.
          name: "outbox",
          modules: true,
          compatibilityDate: "2026-08-01",
          email: {
            send_email: [
              { name: "SIMULATOR", allowed_sender_addresses: [sender] },
            ],
          },
          serviceBindings: {
            CAPTURE: async (req) => {
              if (failDelivery) return new Response(null, { status: 503 });
              emails.push(await req.json());
              return new Response(null);
            },
          },
          script: `import { WorkerEntrypoint } from "cloudflare:workers";
       export default class extends WorkerEntrypoint {
         async send(message) {
           const result = await this.env.SIMULATOR.send(message);
           const capture = await this.env.CAPTURE.fetch("https://outbox.test/", {method:"POST", body:JSON.stringify(message)});
           if (!capture.ok) throw Error("Simulated email failure");
           return result;
         }
       }`,
        },
      ],
    }),
  );
  try {
    const db = await mf.getD1Database("DB", "store");
    const bucket = await mf.getR2Bucket("FILES", "store");
    await db.batch(
      (
        readFileSync("migrations/0001_store.sql", "utf8") +
        readFileSync("migrations/0002_signup.sql", "utf8") +
        readFileSync("migrations/0003_cart.sql", "utf8") +
        readFileSync("migrations/0004_catalog_previews.sql", "utf8")
      )
        .split(";")
        .filter((x) => x.trim())
        .map((sql) => db.prepare(sql)),
    );
    const get = (path, options = {}) =>
      mf.dispatchFetch(origin + path, { redirect: "manual", ...options });
    const previews = await db
      .prepare(
        "SELECT slug, price FROM products WHERE is_sample=1 AND published=1 AND file IS NULL AND creem IS NULL",
      )
      .all();
    assert.equal(previews.results.length, 6);
    const catalog = await (await get("/")).text();
    assert.equal(catalog.match(/class="sample-badge"/g)?.length, 6);
    assert.doesNotMatch(catalog, /action="\/api\/cart"/);
    assert.doesNotMatch(
      await (await get("/sitemap.xml")).text(),
      /\/products\//,
    );
    const submit = (path, params, cookie = "") =>
      get(path, {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          cookie,
        },
        body: new URLSearchParams(params).toString(),
      });
    for (const { slug, price } of previews.results) {
      const page = await get("/products/" + slug);
      assert.equal(page.status, 200);
      const html = await page.text();
      assert.match(html, /Sample product/);
      assert.doesNotMatch(
        html,
        /action="\/api\/(cart|checkout)"|schema.org\/InStock/,
      );
      assert.equal(
        (await submit("/api/cart", { action: "add", slug })).status,
        409,
      );
      assert.equal(
        (await submit("/api/checkout", { slug })).headers.get("location"),
        "/thanks?unavailable=1",
      );
      assert.equal(
        (
          await submit(
            "/api/checkout",
            { source: "cart", snapshot: slug + ":" + price },
            "jgo_cart=" + slug,
          )
        ).headers.get("location"),
        "/cart?notice=changed",
      );
    }
    // Even a prepared sample with working credentials must not be purchasable.
    await db
      .prepare(
        "UPDATE products SET creem='prod_ready',file='products/ready.pdf' WHERE slug='budget'",
      )
      .run();
    await bucket.put("products/ready.pdf", "test file");
    assert.equal(
      (await submit("/api/checkout", { slug: "budget" })).headers.get(
        "location",
      ),
      "/thanks?unavailable=1",
    );
    assert.equal(
      await db.prepare("SELECT COUNT(*) n FROM intents").first("n"),
      0,
    );
    assert.equal(checkoutBody, undefined);
    await db.prepare(readFileSync("tests/sample.sql", "utf8")).run();
    await db
      .prepare(
        "UPDATE products SET creem='prod_123',file='products/book.pdf' WHERE slug='creator-hub'",
      )
      .run();
    await bucket.put("products/book.pdf", "test content");
    const auth = (data) =>
      get("/api/auth", {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(data).toString(),
      });
    const health = await get("/api/health");
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { revision: "test-revision" });
    assert.match(health.headers.get("cache-control"), /no-store/);
    const signupMarkup = await (await get("/signup")).text();
    // A literal backslash must survive Astro's template compilation.
    assert.ok(signupMarkup.includes('pattern=".*\\S.*"'));
    const email = "demo@example.test";
    assert.equal(
      (await auth({ action: "signup", email, name: " " })).headers.get(
        "location",
      ),
      "/signup?message=invalid",
    );
    assert.equal(
      (await auth({ action: "signup", email, name: "River" })).headers.get(
        "location",
      ),
      "/signup?message=sent",
    );
    assert.equal(
      await db.prepare("SELECT count(*) n FROM customers").first("n"),
      0,
    );
    assert.equal(emails.length, 1);
    assert.deepEqual(emails[0].from, { name: "JustGrabOn", email: sender });
    assert.equal(emails[0].to, email);
    assert.match(emails[0].subject, /Confirm/);
    const token = emails.at(-1).text.split("#")[1].split("\n")[0];
    const verified = await auth({ action: "verify", token });
    assert.equal(verified.headers.get("location"), "/account");
    assert.match(verified.headers.get("set-cookie"), /HttpOnly/i);
    assert.equal(
      (await auth({ action: "verify", token })).headers.get("location"),
      "/login?message=expired",
    );
    assert.equal(
      await db
        .prepare("SELECT display_name FROM customers WHERE email=?")
        .bind(email)
        .first("display_name"),
      "River",
    );
    await auth({ action: "signup", email, name: "Other" });
    await auth({
      action: "verify",
      token: emails.at(-1).text.split("#")[1].split("\n")[0],
    });
    assert.equal(
      await db
        .prepare("SELECT display_name FROM customers WHERE email=?")
        .bind(email)
        .first("display_name"),
      "River",
    );
    failDelivery = true;
    assert.equal(
      (await auth({ action: "request", email })).headers.get("location"),
      "/login?message=unavailable",
    );
    assert.equal(
      await db
        .prepare("SELECT count(*) n FROM auth WHERE purpose='login'")
        .first("n"),
      0,
    );
    failDelivery = false;
    assert.equal(
      (await auth({ action: "request", email })).headers.get("location"),
      "/login?message=sent",
    );
    assert.match(emails.at(-1).subject, /Sign in/);
    assert.ok(emails.at(-1).text.includes(origin + "/verify#"));
    const create = async () => {
      const response = await get("/api/checkout", {
        method: "POST",
        body: "slug=creator-hub",
        headers: {
          Origin: origin,
          "Content-Type": "application/x-www-form-urlencoded",
        },
      });
      assert.equal(response.status, 303);
      assert.equal(
        response.headers.get("location"),
        "https://checkout.creem.io/example",
      );
      const cookie = response.headers.get("set-cookie").split(";")[0];
      const id = cookie.split("=")[0].slice(8);
      return { cookie, id };
    };
    async function hook(eventType, object, secret = "fixture") {
      const body = JSON.stringify({ eventType, object });
      return (
        await get("/api/webhook", {
          method: "POST",
          body,
          headers: {
            "Content-Type": "application/json",
            "creem-signature": createHmac("sha256", secret)
              .update(body)
              .digest("hex"),
          },
        })
      ).status;
    }
    const { cookie, id } = await create();
    const download = () =>
      get("/api/download?ref=" + id, { headers: { cookie } });
    assert.equal((await download()).status, 403);
    const c = {
      request_id: id,
      status: "completed",
      customer: { email: "buyer@example.test" },
      order: {
        id: "ord_1",
        amount: 1900,
        amount_paid: 1900,
        product: "prod_123",
        status: "paid",
        currency: "USD",
      },
    };
    assert.equal(await hook("checkout.completed", c, "wrong"), 401);
    const before = emails.length;
    failDelivery = true;
    assert.equal(await hook("checkout.completed", c), 503);
    assert.equal(
      await db
        .prepare("SELECT sent FROM orders WHERE id='ord_1'")
        .first("sent"),
      0,
    );
    failDelivery = false;
    assert.deepEqual(
      await Promise.all([
        hook("checkout.completed", c),
        hook("checkout.completed", c),
      ]),
      [200, 200],
    );
    assert.equal(emails.length, before + 1);
    assert.equal(emails.at(-1).to, c.customer.email);
    assert.ok(emails.at(-1).text.includes(origin + "/account"));
    assert.equal(await hook("checkout.completed", c), 200);
    assert.equal(await hook("checkout.completed", c), 200);
    assert.equal(
      await db
        .prepare("SELECT count(*) AS n FROM orders WHERE sent=1")
        .first("n"),
      1,
    );
    assert.equal(emails.length, before + 1);
    assert.equal(await (await download()).text(), "test content");
    assert.equal(
      await hook("refund.created", {
        order: { id: "ord_1" },
        status: "succeeded",
      }),
      200,
    );
    assert.equal(await hook("checkout.completed", c), 200);
    assert.equal((await download()).status, 403);
    const second = await create();
    c.request_id = second.id;
    c.order.id = "ord_2";
    assert.equal(
      await hook("dispute.created", { order: { id: "ord_2" } }),
      200,
    );
    assert.equal(await hook("checkout.completed", c), 200);
    assert.equal(
      await db
        .prepare("SELECT count(*) AS n FROM sales WHERE reason IS NULL")
        .first("n"),
      0,
    );

    await db
      .prepare(
        "UPDATE products SET creem='prod_other',file='products/brand.zip' WHERE slug='brand-kit'",
      )
      .run();
    await bucket.put("products/brand.zip", "second item");
    const cartCookie = "jgo_cart=creator-hub.brand-kit";
    const submitCart = (snapshot) =>
      get("/api/checkout", {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/x-www-form-urlencoded",
          cookie: cartCookie,
        },
        body: new URLSearchParams({
          source: "cart",
          snapshot,
          price: "1",
        }).toString(),
      });
    assert.match(
      (await submitCart("creator-hub:1,brand-kit:2900")).headers.get(
        "location",
      ),
      /changed/,
    );
    const checkout = await submitCart("creator-hub:1900,brand-kit:2900");
    assert.equal(
      checkout.headers.get("location"),
      "https://checkout.creem.io/example",
    );
    assert.equal(checkoutBody.custom_price, 4800);
    assert.equal(checkoutBody.product_id, "prod_cart");
    const ref = checkoutBody.request_id;
    const rc = checkout.headers.get("set-cookie").split(";")[0];
    const file = (slug) =>
      get("/api/download?ref=" + ref + "&item=" + slug, {
        headers: { cookie: rc },
      });
    assert.equal((await file("brand-kit")).status, 403);
    c.request_id = ref;
    Object.assign(c.order, {
      id: "ord_cart",
      product: "prod_cart",
      amount: 100,
      amount_paid: 100,
    });
    assert.equal(await hook("checkout.completed", c), 422);
    Object.assign(c.order, { amount: 4800, amount_paid: 4800 });
    assert.equal(await hook("checkout.completed", c), 200);
    assert.equal(await hook("checkout.completed", c), 200);
    assert.equal(
      await db
        .prepare("SELECT COUNT(*) AS n FROM order_summary WHERE reason IS NULL")
        .first("n"),
      1,
    );
    assert.match(emails.at(-1).text, /Creator Dashboard/);
    assert.match(emails.at(-1).text, /Brand Identity Kit/);
    assert.equal(await (await file("creator-hub")).text(), "test content");
    assert.equal(await (await file("brand-kit")).text(), "second item");
    assert.equal((await file("budget")).status, 403);
    assert.equal(
      await hook("refund.created", {
        order: { id: "ord_cart" },
        status: "succeeded",
      }),
      200,
    );
    assert.equal((await file("creator-hub")).status, 403);
    assert.equal((await file("brand-kit")).status, 403);
  } finally {
    await mf.dispose();
  }
});
