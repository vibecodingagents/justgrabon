import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const domain = "justgrabon.com";
const worker = "justgrabon";
const bucket = "justgrabon-files";
const configFile = "dist/server/wrangler.json";

export async function release(env, config, { request, run, save, wait }) {
  const required = ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"];
  const missing = required.filter((key) => !env[key]?.trim());
  if (missing.length)
    throw Error(
      "Add these GitHub Actions secrets, then re-run the job: " +
        missing.join(", "),
    );
  // Wrangler inherits this same environment for migrations and publication.
  for (const key of required) env[key] = env[key].trim();
  const account = env.CLOUDFLARE_ACCOUNT_ID;
  if (!/^[a-f0-9]{32}$/i.test(account))
    throw Error(
      "CLOUDFLARE_ACCOUNT_ID must be the 32-character hexadecimal account ID. In Cloudflare, use Ctrl+K (or Cmd+K) and select Copy account ID. Update the GitHub Actions repository secret and re-run.",
    );
  if (!/^[a-f0-9]{40}$/.test(env.GITHUB_SHA))
    throw Error("Missing release revision.");
  const database = config.d1_databases?.find((d) => d.binding === "DB");
  if (
    config.name !== worker ||
    config.vars?.SITE_URL !== "https://" + domain ||
    database?.database_name !== worker ||
    !config.r2_buckets?.some(
      (b) => b.binding === "FILES" && b.bucket_name === bucket,
    ) ||
    config.routes?.length ||
    config.route
  )
    throw Error("Unexpected Worker, domain or storage configuration.");

  async function api(
    path,
    { method = "GET", data, allowMissing = false, zoneApi = false } = {},
  ) {
    const response = await request(
      "https://api.cloudflare.com/client/v4" +
        (zoneApi ? "" : "/accounts/" + account) +
        path,
      {
        method,
        redirect: "error",
        signal: AbortSignal.timeout(30000),
        headers: {
          Authorization: "Bearer " + env.CLOUDFLARE_API_TOKEN,
          "Content-Type": "application/json",
        },
        body: data && JSON.stringify(data),
      },
    );
    const json = await response.json().catch(() => null);
    if (allowMissing && response.status === 404 && json?.success === false)
      return null;
    if (!response.ok || !json?.success || json.result == null) {
      const code = Number(json?.errors?.[0]?.code);
      const endpoint = path
        .split("?")[0]
        .replace(/^\/zones\/[0-9a-f]{32}/i, "/zones/[zone]");
      throw Object.assign(
        new Error(
          `Cloudflare ${method} ${endpoint} failed (HTTP ${response.status}${code ? ", code " + code : ""}). Check permissions and resource configuration.`,
        ),
        { code, status: response.status },
      );
    }
    return json.result;
  }

  // An apex Worker route uses the existing proxied DNS record unchanged.
  async function routeExistingDomain() {
    const zones = await api(
      "/zones?name=" + domain + "&account.id=" + account,
      { zoneApi: true },
    );
    const zone = zones.find(
      (z) =>
        z.name === domain && z.account?.id === account && z.status === "active",
    );
    if (!zone || !/^[a-f0-9]{32}$/i.test(zone.id))
      throw Error("No matching active Cloudflare zone.");
    const endpoint = "/zones/" + zone.id + "/workers/routes";
    const routes = await api(endpoint, { zoneApi: true });
    const pattern = domain + "/*";
    for (const route of routes) {
      if (route.pattern === pattern && route.script === worker) return;
      const host = route.pattern
        .replace(/^https?:\/\//i, "")
        .split("/")[0]
        .toLowerCase();
      if (
        host === domain ||
        (host.startsWith("*") && domain.endsWith(host.slice(1)))
      )
        throw Error(
          "An existing route already covers the storefront. No route changed.",
        );
    }
    // Only take over the confirmed empty, proxied apex, never a working website.
    const home = await request("https://" + domain + "/", {
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    if (home.status !== 404 || !home.headers.has("cf-ray"))
      throw Error(
        "Apex is not the expected proxied 404. Review the existing site before routing.",
      );
    await api(endpoint, {
      zoneApi: true,
      method: "POST",
      data: { pattern, script: worker },
    });
    console.log("Added justgrabon.com/* without replacing DNS.");
  }

  // Only create resources after an explicit not-found response.
  const db =
    (await api("/d1/database/" + worker, { allowMissing: true })) ??
    (await api("/d1/database", { method: "POST", data: { name: worker } }));
  if (
    db.name !== worker ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(db.uuid)
  )
    throw Error("Unexpected D1 database.");
  if (
    database.database_id !== "00000000-0000-0000-0000-000000000000" &&
    database.database_id !== db.uuid
  )
    throw Error("Configured DB does not match the Cloudflare database.");
  database.database_id = db.uuid;
  if (env.R2_ALREADY_PROVISIONED !== "true") {
    const existing = await api("/r2/buckets/" + bucket, { allowMissing: true });
    if (!existing)
      await api("/r2/buckets", { method: "POST", data: { name: bucket } });
  }
  config.vars.RELEASE_SHA = env.GITHUB_SHA;
  save(config);
  run([
    "d1",
    "migrations",
    "apply",
    "DB",
    "--remote",
    "--force",
    "--config",
    configFile,
  ]);
  run(["deploy", "--keep-vars", "--config", configFile]);

  // Never pass credentials to the public hostname. Never override another origin.
  async function healthy() {
    try {
      const r = await request("https://" + domain + "/api/health", {
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      return r.ok && (await r.json()).revision === env.GITHUB_SHA;
    } catch {
      return false;
    }
  }
  if (await healthy()) return;
  const domains = await api("/workers/domains?hostname=" + domain);
  const current = domains.find((d) => d.hostname === domain);
  if (current && (current.service !== worker || current.enabled === false))
    throw Error(
      "Check the existing custom domain in Cloudflare. No DNS override attempted.",
    );
  if (!current) {
    try {
      await api("/workers/domains", {
        method: "PUT",
        data: {
          hostname: domain,
          service: worker,
          environment: "production",
          override_existing_origin: false,
          override_existing_dns_record: false,
        },
      });
    } catch (error) {
      if (error.status !== 409 || error.code !== 100117) throw error;
      await routeExistingDomain();
    }
  }
  for (let i = 0; i < 24; i++) {
    await wait(5000);
    if (await healthy()) return;
  }
  throw Error(
    "Worker deployed but justgrabon.com did not confirm this revision. Check the domain and TLS certificate.",
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    await release(process.env, JSON.parse(readFileSync(configFile, "utf8")), {
      request: fetch,
      wait: delay,
      save: (config) => writeFileSync(configFile, JSON.stringify(config)),
      run: (args) =>
        execFileSync("./node_modules/.bin/wrangler", args, {
          stdio: "inherit",
        }),
    });
    console.log(
      "Verified https://justgrabon.com for " + process.env.GITHUB_SHA,
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
