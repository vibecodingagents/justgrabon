"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, getEnv } from "@/lib/cf";
import { auditLog, faqs, licenseActivations, licenses, plans, posts, releases } from "@/db/schema";
import { requireAdmin, upsertUser } from "@/lib/auth";
import { generateLicenseKey } from "@/lib/crypto";
import { saveSettings, defaultSettings, type SiteSettings } from "@/lib/settings";
import { upsertProduct } from "@/lib/creem";

async function audit(action: string, target?: string, detail?: string) {
  const admin = await requireAdmin();
  await getDb().insert(auditLog).values({ actorId: admin.id, action, target, detail });
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const int = (f: FormData, k: string) => Number.parseInt(str(f, k) || "0", 10) || 0;

/* ── Licenses ─────────────────────────────────────────── */
export async function setLicenseStatus(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  const status = str(form, "status") === "active" ? "active" : "revoked";
  await getDb().update(licenses).set({ status }).where(eq(licenses.id, id));
  await audit(`license.${status}`, id);
  revalidatePath("/admin/licenses");
}

export async function resetActivations(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  await getDb().delete(licenseActivations).where(eq(licenseActivations.licenseId, id));
  await audit("license.reset_activations", id);
  revalidatePath("/admin/licenses");
}

export async function extendUpdates(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  const months = int(form, "months");
  const db = getDb();
  const lic = await db.query.licenses.findFirst({ where: eq(licenses.id, id) });
  if (!lic) return;
  const updatesUntil =
    months === 0
      ? null
      : new Date(Math.max(Date.now(), lic.updatesUntil?.getTime() ?? Date.now()) + months * 30 * 86_400_000);
  await db.update(licenses).set({ updatesUntil }).where(eq(licenses.id, id));
  await audit("license.extend", id, months === 0 ? "lifetime" : `${months} months`);
  revalidatePath("/admin/licenses");
}

export async function createManualLicense(form: FormData) {
  await requireAdmin();
  const email = z.string().email().parse(str(form, "email"));
  const plan = await getDb().query.plans.findFirst({ where: eq(plans.id, str(form, "planId")) });
  if (!plan) throw new Error("Unknown plan");
  const user = await upsertUser(email);
  const key = generateLicenseKey();
  await getDb().insert(licenses).values({
    key,
    userId: user.id,
    planId: plan.id,
    sitesAllowed: plan.sitesAllowed,
    updatesUntil: plan.updatesMonths === 0 ? null : new Date(Date.now() + plan.updatesMonths * 30 * 86_400_000),
    note: str(form, "note") || "Manual license",
  });
  await audit("license.create_manual", key, email);
  revalidatePath("/admin/licenses");
}

/* ── Plans ────────────────────────────────────────────── */
export async function savePlan(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  const values = {
    name: str(form, "name"),
    tagline: str(form, "tagline"),
    priceCents: Math.round(Number.parseFloat(str(form, "price") || "0") * 100),
    creemProductId: str(form, "creemProductId") || null,
    sitesAllowed: int(form, "sitesAllowed"),
    updatesMonths: int(form, "updatesMonths"),
    features: str(form, "features").split("\n").map((s) => s.trim()).filter(Boolean),
    highlighted: form.get("highlighted") === "on",
    active: form.get("active") === "on",
    sortOrder: int(form, "sortOrder"),
  };
  await getDb().update(plans).set(values).where(eq(plans.id, id));
  await audit("plan.update", id);
  revalidatePath("/admin/plans");
  revalidatePath("/pricing");
}

/** Creates or updates the plan's product in Creem (test or live, per the environment's key). */
export async function syncPlanToCreem(form: FormData) {
  await requireAdmin();
  const db = getDb();
  const ids = str(form, "id") ? [str(form, "id")] : (await db.select({ id: plans.id }).from(plans)).map((p) => p.id);
  let status = "ok";
  for (const id of ids) {
    const plan = await db.query.plans.findFirst({ where: eq(plans.id, id) });
    if (!plan) continue;
    try {
      const product = await upsertProduct({
        externalId: `justgrabon-${plan.id}`,
        name: `${plan.name} license`,
        description: [plan.tagline, ...plan.features].filter(Boolean).join(" · "),
        priceCents: plan.priceCents,
        currency: plan.currency,
      });
      await db.update(plans).set({ creemProductId: product.id }).where(eq(plans.id, plan.id));
      await audit("plan.sync_creem", plan.id, product.result);
    } catch (err) {
      console.error("[creem sync]", err);
      status = "error";
    }
  }
  revalidatePath("/admin/plans");
  redirect(`/admin/plans?creem=${status}`);
}

/* ── Releases ─────────────────────────────────────────── */
export async function createRelease(form: FormData) {
  await requireAdmin();
  const version = str(form, "version").replace(/^v/i, "");
  if (!/^\d+\.\d+(\.\d+)?([-.][\w.]+)?$/.test(version)) throw new Error("Use a version like 1.2.0");
  const r2Key = str(form, "r2Key");
  if (!r2Key.startsWith("releases/")) throw new Error("Upload the ZIP first");
  await getDb().insert(releases).values({
    version,
    changelog: str(form, "changelog"),
    r2Key,
    fileName: str(form, "fileName") || `cms-${version}.zip`,
    sizeBytes: int(form, "sizeBytes"),
    published: form.get("published") === "on",
  });
  await audit("release.create", version);
  revalidatePath("/admin/releases");
}

export async function toggleRelease(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  await getDb().update(releases).set({ published: str(form, "published") === "true" }).where(eq(releases.id, id));
  await audit("release.toggle", id, str(form, "published"));
  revalidatePath("/admin/releases");
}

export async function deleteRelease(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  const db = getDb();
  const rel = await db.query.releases.findFirst({ where: eq(releases.id, id) });
  if (!rel) return;
  await getEnv().FILES.delete(rel.r2Key);
  try {
    await db.delete(releases).where(eq(releases.id, id));
  } catch {
    // Downloads reference it: keep the row, just unpublish.
    await db.update(releases).set({ published: false }).where(eq(releases.id, id));
  }
  await audit("release.delete", rel.version);
  revalidatePath("/admin/releases");
}

/* ── Content ──────────────────────────────────────────── */
export async function saveSiteSettings(form: FormData) {
  await requireAdmin();
  const values: Partial<SiteSettings> = {};
  for (const key of Object.keys(defaultSettings) as (keyof SiteSettings)[]) {
    values[key] = str(form, key);
  }
  await saveSettings(values);
  await audit("settings.update");
  revalidatePath("/", "layout");
}

export async function saveFaq(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  const values = { question: str(form, "question"), answer: str(form, "answer"), sortOrder: int(form, "sortOrder") };
  if (!values.question || !values.answer) return;
  const db = getDb();
  if (id) await db.update(faqs).set(values).where(eq(faqs.id, id));
  else await db.insert(faqs).values(values);
  await audit("faq.save", id || "new");
  revalidatePath("/admin/content");
}

export async function deleteFaq(form: FormData) {
  await requireAdmin();
  await getDb().delete(faqs).where(eq(faqs.id, str(form, "id")));
  revalidatePath("/admin/content");
}

/* ── Blog ─────────────────────────────────────────────── */
export async function savePost(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  const published = form.get("published") === "on";
  const slug =
    str(form, "slug")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || crypto.randomUUID().slice(0, 8);
  const values = {
    title: str(form, "title"),
    slug,
    excerpt: str(form, "excerpt"),
    body: str(form, "body"),
    published,
  };
  const db = getDb();
  if (id) {
    const current = await db.query.posts.findFirst({ where: eq(posts.id, id) });
    await db
      .update(posts)
      .set({ ...values, publishedAt: published ? (current?.publishedAt ?? new Date()) : current?.publishedAt })
      .where(eq(posts.id, id));
  } else {
    await db.insert(posts).values({ ...values, publishedAt: published ? new Date() : null });
  }
  await audit("post.save", slug);
  revalidatePath("/admin/blog");
  redirect("/admin/blog");
}

export async function deletePost(form: FormData) {
  await requireAdmin();
  await getDb().delete(posts).where(eq(posts.id, str(form, "id")));
  revalidatePath("/admin/blog");
  redirect("/admin/blog");
}
