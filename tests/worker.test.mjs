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
  let emailBody = "";
  const origin = "https://shop.example.test";
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      modules: true,
      script: outputFiles[0].text,
      compatibilityDate: "2026-08-01",
      compatibilityFlags: ["nodejs_compat"],
      d1Databases: ["DB"],
      r2Buckets: ["FILES"],
      bindings: {
        SITE_URL: origin,
        PAYMENT_MODE: "test",
        CREEM_WEBHOOK_SECRET: "fixture",
        RESEND_API_KEY: "fixture",
        CREEM_API_KEY: "fixture",
      },
      outboundService: async (req) => {
        const host = new URL(req.url).hostname;
        if (host === "api.resend.com") {
          emailBody = (await req.json()).text;
          return Response.json({ id: "msg" });
        }
        if (host === "test-api.creem.io")
          return Response.json({
            checkout_url: "https://checkout.creem.io/example",
          });
        throw Error("Unexpected outbound request");
      },
    }),
  );
  try {
    const db = await mf.getD1Database("DB");
    const bucket = await mf.getR2Bucket("FILES");
    await db.batch(
      (
        readFileSync("migrations/0001_store.sql", "utf8") +
        readFileSync("migrations/0002_signup.sql", "utf8")
      )
        .split(";")
        .filter((x) => x.trim())
        .map((sql) => db.prepare(sql)),
    );
    await db.prepare(readFileSync("tests/sample.sql", "utf8")).run();
    await db
      .prepare(
        "UPDATE products SET creem='prod_123',file='products/book.pdf' WHERE slug='creator-hub'",
      )
      .run();
    await bucket.put("products/book.pdf", "test content");
    const get = (path, options = {}) =>
      mf.dispatchFetch(origin + path, { redirect: "manual", ...options });
    const auth = (data) =>
      get("/api/auth", {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(data).toString(),
      });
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
    const token = emailBody.split("#")[1].split("\n")[0];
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
      token: emailBody.split("#")[1].split("\n")[0],
    });
    assert.equal(
      await db
        .prepare("SELECT display_name FROM customers WHERE email=?")
        .bind(email)
        .first("display_name"),
      "River",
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
    assert.equal(await hook("checkout.completed", c), 200);
    assert.equal(await hook("checkout.completed", c), 200);
    assert.equal(
      await db
        .prepare("SELECT count(*) AS n FROM orders WHERE sent=1")
        .first("n"),
      1,
    );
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
  } finally {
    await mf.dispose();
  }
});
