import "server-only";
import { getDb } from "./cf";
import { settings } from "@/db/schema";

export type SiteSettings = {
  heroTitle: string;
  heroSubtitle: string;
  announcement: string;
  demoUrl: string;
  demoAdminUrl: string;
  supportEmail: string;
  productName: string;
};

export const defaultSettings: SiteSettings = {
  heroTitle: "Launch a complete CMS website in minutes",
  heroSubtitle:
    "Grab a ready-made, fully responsive CMS with a powerful admin panel. Pay once, download instantly, and go live today.",
  announcement: "Launch offer: lifetime updates on the Agency plan",
  demoUrl: "https://demo.justgrabon.com",
  demoAdminUrl: "https://demo.justgrabon.com/admin",
  supportEmail: "support@justgrabon.com",
  productName: "GrabOn CMS",
};

export async function getSettings(): Promise<SiteSettings> {
  const rows = await getDb().select().from(settings);
  const merged = { ...defaultSettings };
  for (const r of rows) {
    if (r.key in merged) (merged as Record<string, unknown>)[r.key] = r.value;
  }
  return merged;
}

export async function saveSettings(values: Partial<SiteSettings>) {
  const db = getDb();
  for (const [key, value] of Object.entries(values)) {
    await db
      .insert(settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: settings.key, set: { value } });
  }
}
