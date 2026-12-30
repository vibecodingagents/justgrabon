import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
for (const mode of ["test", "live", "catalog"]) {
  test(`Local Worker: ${mode} mode with simulated Creem, receipts, sales alerts and revocations`, () =>
    exerciseStore(mode));
}
async function exerciseStore(mode) {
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
  let blockedRecipient;
  const owner = "owner@example.test";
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
            PAYMENT_MODE: mode === "catalog" ? "test" : mode,
            ...(mode === "catalog"
              ? {
                  CREEM_CHECKOUT: "hosted",
                  CREEM_LIVE_WEBHOOK_SECRET: "catalog-key",
                }
              : {}),
            ADMIN_EMAIL: owner,
            CREEM_WEBHOOK_SECRET: "fixture",
            ...(mode === "live"
              ? { CREEM_LIVE_WEBHOOK_SECRET: "hosted-fixture" }
              : {}),
            MAIL_FROM: sender,
            SUPPORT_EMAIL: "support@justgrabon.com",
            CREEM_API_KEY: "fixture",
            CREEM_CART_PRODUCT_ID: "prod_cart",
            CREEM_HOSTED_PLANNER_ID: "prod_livePlanner",
          },
          outboundService: async (req) => {
            const host = new URL(req.url).hostname;
            if (
              host === (mode === "test" ? "test-api.creem.io" : "api.creem.io")
            ) {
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
              const message = await req.json();
              if (failDelivery || message.to === blockedRecipient)
                return new Response(null, { status: 503 });
              emails.push(message);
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
        readFileSync("migrations/0004_catalog_previews.sql", "utf8") +
        readFileSync("migrations/0005_sales_alerts.sql", "utf8") +
        readFileSync("migrations/0006_marketing.sql", "utf8")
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
    const storefront = await get("/");
    const csp=storefront.headers.get("content-security-policy");
    assert.match(csp,/script-src 'self' 'nonce-[a-f0-9]{32}'/);
    assert.match(csp,/form-action 'self' https:\/\/creem.io/);
    assert.equal(storefront.headers.get("strict-transport-security"),"max-age=31536000");
    const nonce=csp.match(/nonce-([a-f0-9]{32})/)[1];
    const catalog = await storefront.text();
    assert.ok(catalog.includes('nonce="'+nonce+'"'));
    const otherCsp=(await get("/login")).headers.get("content-security-policy");
    assert.ok(!otherCsp.includes(nonce));
    assert.doesNotMatch(otherCsp,/googletagmanager|facebook/);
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
    if (mode === "catalog") {
      await db
        .prepare(
          "UPDATE products SET price=1499,creem='prod_newBook' WHERE slug='creator-hub'",
        )
        .run();
      const checkout = "https://www.creem.io/payment/prod_newBook";
      assert.equal(
        (
          await submit("/api/checkout", {
            slug: "creator-hub",
            product_id: "prod_wrong",
          })
        ).headers.get("location"),
        checkout,
      );
      assert.equal(
        (
          await submit(
            "/api/checkout",
            { source: "cart", snapshot: "creator-hub:1499" },
            "jgo_cart=creator-hub",
          )
        ).headers.get("location"),
        checkout,
      );
      assert.equal(checkoutBody, undefined);
      const buyer = "newbuyer@example.test";
      const order = {
        id: "ord_new",
        amount: 1499,
        amount_paid: 1499,
        status: "paid",
        currency: "USD",
        product: "prod_newBook",
      };
      const event = {
        id: "ch_verified",
        mode: "prod",
        status: "completed",
        order,
        customer: { email: buyer },
      };
      const liveEvent = (obj, type = "checkout.completed") =>
        hook(type, obj, "catalog-key", "/api/creem-live");
      assert.equal(
        await liveEvent({ ...event, order: { ...order, amount: 1 } }),
        422,
      );
      assert.equal(
        await liveEvent({
          ...event,
          order: { ...order, product: "prod_unknown" },
        }),
        200,
      );
      assert.equal(emails.length, 0);
      const opts = {
        ga: "G-ABCD12345",
        gtm: "GTM-ABCD123",
        pixel: "123456789012345",
        verification:
          '<meta name="google-site-verification" content="abc123test456" />',
        enabled: "on",
      };
      assert.equal((await submit("/api/marketing", opts)).status, 403);
      const loginAdmin = async () => {
        await submit("/api/auth", { action: "request", email: owner });
        const response = await submit("/api/auth", {
          action: "verify",
          token: emails.at(-1).text.split("#")[1].split("\n")[0],
        });
        return response.headers.get("set-cookie").split(";")[0];
      };
      const adminCookie = await loginAdmin();
      assert.equal(
        (
          await submit(
            "/api/marketing",
            { ...opts, ga: "<script>" },
            adminCookie,
          )
        ).status,
        400,
      );
      assert.equal(
        (await submit("/api/marketing", opts, adminCookie)).status,
        303,
      );
      const home = await (await get("/")).text();
      for (const val of [
        opts.ga,
        opts.pixel,
        "abc123test456",
        "google-site-verification",
        "store-metrics.js",
      ])
        assert.ok(home.includes(val), val);
      assert.ok(!home.includes(opts.gtm), "GTM must not load during security review");
      assert.doesNotMatch(
        await (
          await get("/admin", { headers: { cookie: adminCookie } })
        ).text(),
        /store-metrics.js/,
      );
      emails.length = 0;
      const conversion = (id, consent = "yes", cookie = "") =>
        get("/api/conversion", {
          method: "POST",
          headers: {
            Origin: origin,
            "x-store-consent": consent,
            "x-checkout": id,
            cookie,
          },
        });
      assert.equal((await conversion("ch_verified")).status, 204);
      assert.equal(await liveEvent(event), 200);
      assert.equal(await liveEvent(event), 200);
      assert.equal(emails.length, 2);
      const message = emails.find((m) => m.to === buyer);
      const link = message.text
        .split("\n")
        .find((line) => line.startsWith(origin + "/api/download?"))
        .slice(origin.length);
      assert.match(link, /item=creator-hub/);
      assert.match(emails.find((m) => m.to === owner).subject, /14\.99 USD/);
      assert.equal((await get(link)).status, 403);
      const login = async (email) => {
        await submit("/api/auth", { action: "request", email });
        const response = await submit("/api/auth", {
          action: "verify",
          token: emails.at(-1).text.split("#")[1].split("\n")[0],
        });
        return {
          headers: { cookie: response.headers.get("set-cookie").split(";")[0] },
        };
      };
      assert.equal((await conversion("ch_verified", "no")).status, 204);
      assert.equal((await conversion("ch_wrong")).status, 204);
      assert.equal((await conversion("ch_verified")).status, 204);
      const session = await login(buyer);
      const tracked = await (await conversion("ch_verified", "yes", session.headers.cookie)).json();
      assert.equal(tracked.value, 14.99);
      assert.equal(tracked.items[0].item_id, "creator-hub");
      assert.equal((await conversion("ch_verified")).status, 204);
      assert.match(
        await (await get("/account", session)).text(),
        /Creator Dashboard/,
      );
      assert.equal(await (await get(link, session)).text(), "test content");
      const adminSession = await login(owner);
      assert.match(await (await get("/admin", adminSession)).text(), /14\.99/);
      assert.equal((await get(link, adminSession)).status, 403);
      assert.equal(
        await liveEvent({ order, status: "succeeded" }, "refund.created"),
        200,
      );
      assert.equal((await get(link, session)).status, 403);
      return;
    }
    // A hosted product goes straight to its allowlisted Creem page. It
    // never starts an API checkout, records an order or grants a download.
    await db
      .prepare(
        "UPDATE products SET creem='prod_livePlanner',price=1999,file=NULL WHERE slug='planner'",
      )
      .run();
    const hostedUrl = "https://www.creem.io/payment/prod_livePlanner";
    const buyPlanner = () =>
      submit("/api/checkout", { slug: "planner", product_id: "prod_other" });
    const plannerCart = (snapshot, slugs = "planner") =>
      submit(
        "/api/checkout",
        { source: "cart", snapshot },
        "jgo_cart=" + slugs,
      );
    for (const result of [
      await buyPlanner(),
      await plannerCart("planner:1999"),
    ]) {
      assert.equal(result.status, 303);
      assert.equal(result.headers.get("location"), hostedUrl);
      assert.equal(result.headers.get("set-cookie"), null);
    }
    assert.match(
      await (await get("/products/planner")).text(),
      /All Planner sales are final[\s\S]*We email your download/,
    );
    assert.match(
      await (
        await get("/cart", { headers: { cookie: "jgo_cart=planner" } })
      ).text(),
      /All Planner sales are final[\s\S]*We email your download/,
    );
    assert.equal(
      (await plannerCart("planner:1900")).headers.get("location"),
      "/cart?notice=changed",
    );
    assert.equal(
      (
        await plannerCart(
          "planner:1999,creator-hub:1900",
          "planner.creator-hub",
        )
      ).headers.get("location"),
      "/cart?notice=separate",
    );
    const thanks = await (await get("/thanks?ref=ORDER_ID")).text();
    assert.match(thanks, /Check your email for your download/);
    assert.doesNotMatch(
      thanks,
      /Waiting for confirmation|api\/download|Your file is ready/,
    );
    for (const change of [
      "price=2000",
      "price=1999,published=0",
      "published=1,is_sample=1",
      "is_sample=0,creem='prod_wrong'",
    ]) {
      await db
        .prepare("UPDATE products SET " + change + " WHERE slug='planner'")
        .run();
      assert.equal(
        (await buyPlanner()).headers.get("location"),
        "/thanks?unavailable=1",
      );
    }
    assert.equal(checkoutBody, undefined);
    assert.equal(
      await db.prepare("SELECT count(*) n FROM intents").first("n"),
      0,
    );
    assert.equal(
      await db.prepare("SELECT count(*) n FROM orders").first("n"),
      0,
    );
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
    const testAlert = (cookie) =>
      submit(
        "/api/admin",
        {
          action: "test-sales-alert",
          to: "untrusted@example.test",
        },
        cookie,
      );
    assert.equal((await testAlert("")).status, 403);
    assert.equal(
      (await testAlert(verified.headers.get("set-cookie").split(";")[0]))
        .status,
      403,
    );
    await auth({ action: "request", email: owner });
    const ownerSession = await auth({
      action: "verify",
      token: emails.at(-1).text.split("#")[1].split("\n")[0],
    });
    const cookieAdmin = ownerSession.headers.get("set-cookie").split(";")[0];
    const dashboard = async () =>
      (await get("/admin", { headers: { cookie: cookieAdmin } })).text();
    assert.match(await dashboard(), /Send test email/);
    assert.match(
      (await testAlert(cookieAdmin)).headers.get("location"),
      /alert=sent/,
    );
    assert.equal(emails.at(-1).to, owner);
    assert.match(emails.at(-1).subject, /^\[TEST\]/);
    assert.match(emails.at(-1).text, /No order was created/);
    assert.equal(
      await db.prepare("SELECT COUNT(*) n FROM orders").first("n"),
      0,
    );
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
    async function hook(
      eventType,
      object,
      secret = "fixture",
      path = "/api/webhook",
    ) {
      const body = JSON.stringify({ eventType, object });
      return (
        await get(path, {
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
    const before = emails.length;
    const alerts = () => emails.slice(before).filter((m) => m.to === owner);
    const receipts = () =>
      emails.slice(before).filter((m) => m.to === c.customer.email);
    assert.equal(await hook("checkout.completed", c, "wrong"), 401);
    assert.equal(
      await hook("checkout.completed", { ...c, status: "pending" }),
      422,
    );
    assert.equal(
      await hook("checkout.completed", { ...c, request_id: "unknown" }),
      200,
    );
    assert.equal(emails.length, before);
    blockedRecipient = c.customer.email;
    assert.equal(await hook("checkout.completed", c), 503);
    assert.equal(
      await db
        .prepare("SELECT sent FROM orders WHERE id='ord_1'")
        .first("sent"),
      0,
    );
    assert.equal(alerts().length, 1);
    assert.equal(receipts().length, 0);
    assert.equal(
      alerts()[0].subject,
      (mode === "live" ? "" : "[TEST] ") + "JustGrabOn sale · $19.00 USD",
    );
    assert.match(alerts()[0].text, /Creator Dashboard/);
    assert.match(alerts()[0].text, /Order ID: ord_1/);
    assert.ok(alerts()[0].text.includes(origin + "/admin"));
    assert.ok(!alerts()[0].text.includes(c.customer.email));
    blockedRecipient = undefined;
    assert.deepEqual(
      await Promise.all([
        hook("checkout.completed", c),
        hook("checkout.completed", c),
      ]),
      [200, 200],
    );
    assert.equal(emails.length, before + 2);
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
    assert.equal(emails.length, before + 2);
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
    assert.equal(alerts().length, 1);
    assert.equal(receipts().length, 1);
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
    assert.equal(alerts().length, 1);
    Object.assign(c.order, { amount: 4800, amount_paid: 4980 });
    blockedRecipient = owner;
    assert.equal(await hook("checkout.completed", c), 503);
    assert.equal(receipts().length, 2);
    assert.equal(alerts().length, 1);
    assert.match(await dashboard(), /admin alert pending/);
    assert.equal(await (await file("brand-kit")).text(), "second item");
    blockedRecipient = undefined;
    assert.deepEqual(
      await Promise.all([
        hook("checkout.completed", c),
        hook("checkout.completed", c),
      ]),
      [200, 200],
    );
    assert.equal(await hook("checkout.completed", c), 200);
    assert.equal(
      await db
        .prepare("SELECT COUNT(*) AS n FROM order_summary WHERE reason IS NULL")
        .first("n"),
      1,
    );
    assert.equal(alerts().length, 2);
    assert.equal(receipts().length, 2);
    assert.doesNotMatch(await dashboard(), /admin alert pending/);
    for (const m of [alerts()[1], receipts()[1]]) {
      assert.match(m.text, /Creator Dashboard/);
      assert.match(m.text, /Brand Identity Kit/);
    }
    assert.match(alerts()[1].text, /\$49\.80 USD/);
    assert.match(alerts()[1].text, /Order ID: ord_cart/);
    assert.ok(!receipts()[1].text.includes(owner));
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
    if (mode === "live") {
      await db
        .prepare(
          "UPDATE products SET creem='prod_livePlanner',file=NULL WHERE slug='planner'",
        )
        .run();
      const order = {
        id: "ord_hosted",
        product: "prod_livePlanner",
        status: "paid",
        amount: 1999,
        amount_paid: 2199,
        currency: "USD",
      };
      const hosted = {
        status: "completed",
        mode: "prod",
        order,
        customer: { email: email.toUpperCase() },
      };
      const live = (
        obj,
        type = "checkout.completed",
        secret = "hosted-fixture",
      ) => hook(type, obj, secret, "/api/creem-live");
      const account = async () =>
        await (
          await get("/account", {
            headers: {
              cookie: verified.headers.get("set-cookie").split(";")[0],
            },
          })
        ).text();
      assert.equal(await live(hosted, "checkout.completed", "fixture"), 401);
      assert.equal(await live({ ...hosted, mode: "test" }), 200);
      assert.equal(
        await live({ ...hosted, order: { ...order, status: "pending" } }),
        422,
      );
      assert.equal(alerts().length, 2);
      assert.deepEqual(
        await Promise.all([live(hosted), live(hosted)]),
        [200, 200],
      );
      assert.equal(await live(hosted), 200);
      assert.equal(alerts().length, 3);
      assert.match(alerts()[2].subject, /21\.99 USD/);
      assert.match(await dashboard(), /21\.99/);
      assert.match(await account(), /Creem receipt/);
      assert.equal(
        await live({ order, status: "succeeded" }, "refund.created"),
        200,
      );
      assert.match(await account(), /Access withdrawn/);
      await db
        .prepare(
          "UPDATE products SET file='products/brand.zip' WHERE slug='planner'",
        )
        .run();
      const preview = (cookie) =>
        submit("/api/test-planner", { email: "other@example.test" }, cookie);
      assert.equal((await preview("")).status, 403);
      const buyerCookie = verified.headers.get("set-cookie").split(";")[0];
      assert.equal((await preview(buyerCookie)).status, 403);
      const count = emails.length;
      const sample = {
        mode: "test",
        customer: { email: "other@example.test" },
      };
      assert.equal(await live(sample, "checkout.completed", "fixture"), 401);
      assert.equal(emails.length, count);
      assert.equal(await live(sample), 200);
      assert.equal(await live(sample), 200);
      assert.equal(emails.length, count + 1);
      for (let i = 0; i < 2; i++)
        assert.match(
          (await preview(cookieAdmin)).headers.get("location"),
          /alert=preview/,
        );
      assert.equal(emails.length, count + 1);
      assert.equal(emails.at(-1).to, owner);
      assert.match(emails.at(-1).subject, /^\[TEST\].*0\.00 USD/);
      assert.match(await dashboard(), /Test · No charge/);
      assert.doesNotMatch(await account(), /Test purchase/);
      const library = await (
        await get("/account", { headers: { cookie: cookieAdmin } })
      ).text();
      assert.match(library, /Test purchase/);
      const ref = await db
        .prepare(
          "SELECT intent FROM sales WHERE mode='admin-preview' AND total=0",
        )
        .first("intent");
      const mailPreview = (cookie) =>
        submit(
          "/api/test-planner?action=customer-email",
          { to: "other@example.test" },
          cookie,
        );
      assert.equal((await mailPreview(buyerCookie)).status, 403);
      assert.equal((await mailPreview("")).status, 403);
      assert.match(
        (await mailPreview(cookieAdmin)).headers.get("location"),
        /alert=customer/,
      );
      assert.equal(emails.length, count + 2);
      assert.equal(emails.at(-1).to, owner);
      assert.ok(
        emails
          .at(-1)
          .text.includes(origin + "/api/download?ref=" + ref + "&item=planner"),
      );
      const fetchPreview = (cookie) =>
        get("/api/download?ref=" + ref + "&item=planner", {
          headers: { cookie },
        });
      assert.equal((await fetchPreview(buyerCookie)).status, 403);
      assert.equal(
        await (await fetchPreview(cookieAdmin)).text(),
        "second item",
      );
    }
  } finally {
    await mf.dispose();
  }
}
