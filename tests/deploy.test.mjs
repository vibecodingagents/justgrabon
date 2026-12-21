import test from "node:test";
import assert from "node:assert/strict";
import { release } from "../scripts/deploy.mjs";

function fixture() {
  const env = {
    CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
    CLOUDFLARE_API_TOKEN: "fixture",
    GITHUB_SHA: "b".repeat(40),
  };
  const config = {
    name: "justgrabon",
    vars: { SITE_URL: "https://justgrabon.com", PAYMENT_MODE: "test" },
    d1_databases: [
      {
        binding: "DB",
        database_name: "justgrabon",
        database_id: "00000000-0000-0000-0000-000000000000",
      },
    ],
    r2_buckets: [{ binding: "FILES", bucket_name: "justgrabon-files" }],
  };
  const db = {
    name: "justgrabon",
    uuid: "12345678-1234-1234-1234-123456789abc",
  };
  const calls = [];
  const results = [];
  const ops = {
    request: async (url, options) => {
      const u = new URL(url);
      if (u.hostname === "justgrabon.com") {
        assert.equal(options.headers, undefined);
        if (u.pathname === "/") return results.shift();
        assert.equal(u.pathname, "/api/health");
        return Response.json({ revision: results.shift() });
      }
      assert.equal(u.hostname, "api.cloudflare.com");
      assert.equal(options.headers.Authorization, "Bearer fixture");
      calls.push([
        options.method,
        u.pathname.split(env.CLOUDFLARE_ACCOUNT_ID)[1] ?? u.pathname,
        options.body && JSON.parse(options.body),
      ]);
      const result = results.shift();
      assert.notEqual(result, undefined);
      if (result instanceof Response) return result;
      if (typeof result === "number")
        return Response.json({ success: false }, { status: result });
      return Response.json({ success: true, result });
    },
    run: (args) => calls.push(args),
    save: () => {},
    wait: async () => {},
  };
  return {
    run: () => release(env, config, ops),
    env,
    config,
    db,
    calls,
    results,
    ops,
  };
}
test("first release only provisions missing resources and verifies the exact revision", async () => {
  const f = fixture();
  f.results.push(404, f.db, 404, {}, "old", [], {}, f.env.GITHUB_SHA);
  await f.run();
  assert.equal(f.config.d1_databases[0].database_id, f.db.uuid);
  assert.equal(f.config.vars.PAYMENT_MODE, "test");
  assert.deepEqual(
    f.calls.map((c) => c[0]),
    ["GET", "POST", "GET", "POST", "d1", "deploy", "GET", "PUT"],
  );
  assert.ok(f.calls[4].includes("--remote"));
  assert.equal(f.calls.at(-1)[2].override_existing_origin, false);
  assert.equal(f.calls.at(-1)[2].override_existing_dns_record, false);
});
test("later releases reuse storage and leave a working domain alone", async () => {
  const f = fixture();
  f.results.push(f.db, {}, f.env.GITHUB_SHA);
  await f.run();
  assert.deepEqual(
    f.calls.map((c) => c[0]),
    ["GET", "GET", "d1", "deploy"],
  );
});
test("missing secrets, denied access and failed migrations stop the deployment", async () => {
  const f = fixture();
  f.env.CLOUDFLARE_API_TOKEN = "";
  await assert.rejects(f.run(), /CLOUDFLARE_API_TOKEN/);
  assert.equal(f.calls.length, 0);
  f.env.CLOUDFLARE_API_TOKEN = "fixture";
  f.results.push(403);
  await assert.rejects(f.run(), /HTTP 403/);
  assert.equal(f.calls.length, 1);
  f.results.push(f.db, {});
  f.ops.run = (args) => {
    assert.equal(args[0], "d1");
    throw Error("migration failed");
  };
  await assert.rejects(f.run(), /migration failed/);
});
test("refuse another Worker on the domain and fail on a stale revision", async () => {
  const f = fixture();
  f.results.push(f.db, {}, "old", [
    { hostname: "justgrabon.com", service: "unrelated" },
  ]);
  await assert.rejects(f.run(), /existing custom domain/);
  assert.ok(!f.calls.some((c) => c[0] === "PUT"));
  f.results.push(f.db, {}, "old", [
    { hostname: "justgrabon.com", service: "justgrabon" },
  ]);
  await assert.rejects(f.run(), /did not confirm/);
});

test("trim pasted secrets for the API and Wrangler without disclosing invalid IDs", async () => {
  const f = fixture();
  f.env.CLOUDFLARE_ACCOUNT_ID = "invalid-private-value";
  await assert.rejects(f.run(), (error) => {
    assert.match(error.message, /Copy account ID/);
    assert.ok(!error.message.includes(f.env.CLOUDFLARE_ACCOUNT_ID));
    return true;
  });
  assert.equal(f.calls.length, 0);
  const account = "c".repeat(32);
  f.env.CLOUDFLARE_ACCOUNT_ID = " " + account + "\r\n";
  f.env.CLOUDFLARE_API_TOKEN = " fixture\n";
  f.results.push(f.db, {}, f.env.GITHUB_SHA);
  await f.run();
  assert.equal(f.calls[0][1], "/d1/database/justgrabon");
  assert.equal(f.env.CLOUDFLARE_ACCOUNT_ID, account);
  assert.equal(f.env.CLOUDFLARE_API_TOKEN, "fixture");
});

function dnsConflict(f, routes = []) {
  f.results.push(
    f.db,
    {},
    "old",
    [],
    Response.json(
      { success: false, errors: [{ code: 100117 }] },
      { status: 409 },
    ),
    [
      {
        id: "e".repeat(32),
        name: "justgrabon.com",
        account: { id: f.env.CLOUDFLARE_ACCOUNT_ID },
        status: "active",
      },
    ],
    routes,
  );
}
test("attach only the empty proxied apex, keep existing DNS and reuse the route", async () => {
  const f = fixture();
  dnsConflict(f, [{ pattern: "www.justgrabon.com/*", script: "other" }]);
  f.results.push(
    new Response(null, { status: 404, headers: { "cf-ray": "test" } }),
    { id: "route" },
    f.env.GITHUB_SHA,
  );
  await f.run();
  assert.deepEqual(f.calls.at(-1), [
    "POST",
    "/client/v4/zones/" + "e".repeat(32) + "/workers/routes",
    { pattern: "justgrabon.com/*", script: "justgrabon" },
  ]);
  const again = fixture();
  dnsConflict(again, [{ pattern: "justgrabon.com/*", script: "justgrabon" }]);
  again.results.push(f.env.GITHUB_SHA);
  await again.run();
  assert.equal(again.calls.at(-1)[0], "GET");
});
test("do not take over other routes, a working site or an unproxied hostname", async () => {
  for (const route of [
    "*justgrabon.com/*",
    "justgrabon.com/*",
    "https://justgrabon.com/app/*",
  ]) {
    const f = fixture();
    dnsConflict(f, [{ pattern: route, script: "other" }]);
    await assert.rejects(f.run(), /existing route/);
    assert.equal(f.calls.at(-1)[0], "GET");
  }
  for (const home of [
    new Response(null, { status: 200, headers: { "cf-ray": "test" } }),
    new Response(null, { status: 404 }),
  ]) {
    const f = fixture();
    dnsConflict(f);
    f.results.push(home);
    await assert.rejects(f.run(), /Review the existing site/);
    assert.equal(f.calls.at(-1)[0], "GET");
  }
});
