import "server-only";
import { and, count, eq } from "drizzle-orm";
import { getDb } from "./cf";
import { licenseActivations, licenses, type License, type Release } from "@/db/schema";
import { normalizeDomain } from "./format";

export function coversRelease(license: License, release: Release) {
  if (license.status !== "active") return false;
  return !license.updatesUntil || release.createdAt <= license.updatesUntil;
}

type Result =
  | { ok: true; license: License; activations: number }
  | { ok: false; status: number; error: string };

async function load(key: string): Promise<Result> {
  const db = getDb();
  const license = await db.query.licenses.findFirst({ where: eq(licenses.key, key.trim().toUpperCase()) });
  if (!license) return { ok: false, status: 404, error: "license_not_found" };
  if (license.status !== "active") return { ok: false, status: 403, error: "license_revoked" };
  const [{ n }] = await db
    .select({ n: count() })
    .from(licenseActivations)
    .where(eq(licenseActivations.licenseId, license.id));
  return { ok: true, license, activations: n };
}

export async function activateLicense(key: string, rawDomain: string): Promise<Result> {
  const domain = normalizeDomain(rawDomain);
  if (!domain) return { ok: false, status: 400, error: "invalid_domain" };
  const res = await load(key);
  if (!res.ok) return res;
  const db = getDb();
  const existing = await db.query.licenseActivations.findFirst({
    where: and(eq(licenseActivations.licenseId, res.license.id), eq(licenseActivations.domain, domain)),
  });
  if (existing) {
    await db.update(licenseActivations).set({ lastSeenAt: new Date() }).where(eq(licenseActivations.id, existing.id));
    return res;
  }
  if (res.license.sitesAllowed > 0 && res.activations >= res.license.sitesAllowed) {
    return { ok: false, status: 409, error: "activation_limit_reached" };
  }
  await db.insert(licenseActivations).values({ licenseId: res.license.id, domain, lastSeenAt: new Date() });
  return { ...res, activations: res.activations + 1 };
}

export async function validateLicense(key: string, rawDomain: string): Promise<Result> {
  const res = await load(key);
  if (!res.ok) return res;
  const domain = normalizeDomain(rawDomain);
  const db = getDb();
  const act = await db.query.licenseActivations.findFirst({
    where: and(eq(licenseActivations.licenseId, res.license.id), eq(licenseActivations.domain, domain)),
  });
  if (!act) return { ok: false, status: 403, error: "domain_not_activated" };
  await db.update(licenseActivations).set({ lastSeenAt: new Date() }).where(eq(licenseActivations.id, act.id));
  return res;
}

export async function deactivateLicense(key: string, rawDomain: string): Promise<Result> {
  const res = await load(key);
  if (!res.ok) return res;
  await getDb()
    .delete(licenseActivations)
    .where(
      and(
        eq(licenseActivations.licenseId, res.license.id),
        eq(licenseActivations.domain, normalizeDomain(rawDomain)),
      ),
    );
  return { ...res, activations: Math.max(0, res.activations - 1) };
}

export function licensePayload(r: Extract<Result, { ok: true }>) {
  const l = r.license;
  return {
    valid: true,
    plan: l.planId,
    sites_allowed: l.sitesAllowed === 0 ? "unlimited" : l.sitesAllowed,
    activations: r.activations,
    updates_until: l.updatesUntil ? l.updatesUntil.toISOString() : null,
    updates_active: !l.updatesUntil || l.updatesUntil > new Date(),
  };
}
