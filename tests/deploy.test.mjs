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
        assert.equal(u.pathname, "/api/health");
        return Response.json({ revision: results.shift() });
      }
      assert.equal(u.hostname, "api.cloudflare.com");
      assert.equal(options.headers.Authorization, "Bearer fixture");
      calls.push([
        options.method,
        u.pathname.split(env.CLOUDFLARE_ACCOUNT_ID)[1],
        options.body && JSON.parse(options.body),
      ]);
      const result = results.shift();
      assert.notEqual(result, undefined);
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
