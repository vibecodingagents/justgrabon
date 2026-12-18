import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () =>
  integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`);

export const users = sqliteTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name"),
  role: text("role", { enum: ["customer", "admin"] }).notNull().default("customer"),
  creemCustomerId: text("creem_customer_id"),
  createdAt: createdAt(),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(), // SHA-256 of the cookie token
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  createdAt: createdAt(),
});

export const loginTokens = sqliteTable("login_tokens", {
  id: text("id").primaryKey(), // SHA-256 of the emailed token
  email: text("email").notNull(),
  redirectTo: text("redirect_to"),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  usedAt: integer("used_at", { mode: "timestamp" }),
  createdAt: createdAt(),
});

export const plans = sqliteTable("plans", {
  id: text("id").primaryKey(), // slug: starter, pro, agency
  name: text("name").notNull(),
  tagline: text("tagline"),
  priceCents: integer("price_cents").notNull(),
  currency: text("currency").notNull().default("USD"),
  creemProductId: text("creem_product_id"),
  sitesAllowed: integer("sites_allowed").notNull().default(1), // 0 = unlimited
  updatesMonths: integer("updates_months").notNull().default(12), // 0 = lifetime
  features: text("features", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
  highlighted: integer("highlighted", { mode: "boolean" }).notNull().default(false),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

export const orders = sqliteTable(
  "orders",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id),
    planId: text("plan_id").notNull().references(() => plans.id),
    creemCheckoutId: text("creem_checkout_id").unique(),
    creemOrderId: text("creem_order_id"),
    creemCustomerId: text("creem_customer_id"),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull().default("USD"),
    status: text("status", { enum: ["paid", "refunded", "disputed"] }).notNull().default("paid"),
    createdAt: createdAt(),
  },
  (t) => [index("orders_user_idx").on(t.userId)],
);

export const licenses = sqliteTable(
  "licenses",
  {
    id: id(),
    key: text("key").notNull().unique(),
    userId: text("user_id").notNull().references(() => users.id),
    orderId: text("order_id").references(() => orders.id),
    planId: text("plan_id").notNull().references(() => plans.id),
    sitesAllowed: integer("sites_allowed").notNull(), // 0 = unlimited
    updatesUntil: integer("updates_until", { mode: "timestamp" }), // null = lifetime
    status: text("status", { enum: ["active", "revoked"] }).notNull().default("active"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("licenses_user_idx").on(t.userId)],
);

export const licenseActivations = sqliteTable(
  "license_activations",
  {
    id: id(),
    licenseId: text("license_id").notNull().references(() => licenses.id, { onDelete: "cascade" }),
    domain: text("domain").notNull(),
    lastSeenAt: integer("last_seen_at", { mode: "timestamp" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("activation_license_domain_idx").on(t.licenseId, t.domain)],
);

export const releases = sqliteTable("releases", {
  id: id(),
  version: text("version").notNull().unique(),
  changelog: text("changelog").notNull().default(""),
  r2Key: text("r2_key").notNull(),
  fileName: text("file_name").notNull(),
  sizeBytes: integer("size_bytes").notNull().default(0),
  published: integer("published", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

export const downloads = sqliteTable(
  "downloads",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id),
    releaseId: text("release_id").notNull().references(() => releases.id),
    licenseId: text("license_id").notNull().references(() => licenses.id),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [index("downloads_user_idx").on(t.userId)],
);

export const webhookEvents = sqliteTable("webhook_events", {
  id: text("id").primaryKey(), // Creem event id
  type: text("type").notNull(),
  createdAt: createdAt(),
});

export const faqs = sqliteTable("faqs", {
  id: id(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

export const posts = sqliteTable("posts", {
  id: id(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  excerpt: text("excerpt").notNull().default(""),
  body: text("body").notNull().default(""),
  published: integer("published", { mode: "boolean" }).notNull().default(false),
  publishedAt: integer("published_at", { mode: "timestamp" }),
  createdAt: createdAt(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
});

export const auditLog = sqliteTable("audit_log", {
  id: id(),
  actorId: text("actor_id"),
  action: text("action").notNull(),
  target: text("target"),
  detail: text("detail"),
  createdAt: createdAt(),
});

export type User = typeof users.$inferSelect;
export type Plan = typeof plans.$inferSelect;
export type License = typeof licenses.$inferSelect;
export type Release = typeof releases.$inferSelect;
