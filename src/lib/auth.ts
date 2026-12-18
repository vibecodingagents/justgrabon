import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb, getEnv } from "./cf";
import { loginTokens, sessions, users, type User } from "@/db/schema";
import { randomToken, sha256 } from "./crypto";
import { sendEmail, emailLayout, button } from "./email";

const COOKIE = "jg_session";
const SESSION_DAYS = 30;
const TOKEN_MINUTES = 20;

export function isAdminEmail(email: string) {
  const list = (getEnv().ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

/** Creates a one-time sign-in link. Returns the link only in local dev (no email provider). */
export async function createLoginLink(email: string, redirectTo = "/account") {
  const env = getEnv();
  const token = randomToken();
  await getDb()
    .insert(loginTokens)
    .values({
      id: await sha256(token),
      email: email.toLowerCase(),
      redirectTo: redirectTo.startsWith("/") ? redirectTo : "/account",
      expiresAt: new Date(Date.now() + TOKEN_MINUTES * 60_000),
    });
  return `${env.APP_URL}/auth/verify?token=${token}`;
}

export async function sendLoginEmail(email: string, redirectTo?: string) {
  const link = await createLoginLink(email, redirectTo);
  const result = await sendEmail({
    to: email,
    subject: "Your JustGrabOn sign-in link",
    html: emailLayout(
      "Sign in to JustGrabOn",
      `<p>Click the button to sign in. This link expires in ${TOKEN_MINUTES} minutes and works once.</p><p>${button(link, "Sign in")}</p>`,
    ),
    text: `Sign in to JustGrabOn: ${link}`,
  });
  return result.dev ? link : null;
}

/** Finds or creates the user for an email, promoting admins listed in ADMIN_EMAILS. */
export async function upsertUser(email: string, extra: Partial<User> = {}) {
  const db = getDb();
  const normalized = email.toLowerCase();
  const existing = await db.query.users.findFirst({ where: eq(users.email, normalized) });
  const role = isAdminEmail(normalized) ? "admin" : (existing?.role ?? "customer");
  if (existing) {
    const patch: Partial<User> = { role };
    if (extra.name && !existing.name) patch.name = extra.name;
    if (extra.creemCustomerId) patch.creemCustomerId = extra.creemCustomerId;
    await db.update(users).set(patch).where(eq(users.id, existing.id));
    return { ...existing, ...patch };
  }
  const [created] = await db
    .insert(users)
    .values({ email: normalized, role, name: extra.name, creemCustomerId: extra.creemCustomerId })
    .returning();
  return created;
}

/** Consumes a login token and starts a session. Returns the redirect path, or null. */
export async function consumeLoginToken(token: string) {
  const db = getDb();
  const hash = await sha256(token);
  const row = await db.query.loginTokens.findFirst({
    where: and(
      eq(loginTokens.id, hash),
      isNull(loginTokens.usedAt),
      gt(loginTokens.expiresAt, new Date()),
    ),
  });
  if (!row) return null;
  await db.update(loginTokens).set({ usedAt: new Date() }).where(eq(loginTokens.id, hash));
  const user = await upsertUser(row.email);
  await startSession(user.id);
  if (user.role === "admin" && (!row.redirectTo || row.redirectTo === "/account")) return "/admin";
  return row.redirectTo || "/account";
}

async function startSession(userId: string) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await getDb()
    .insert(sessions)
    .values({ id: await sha256(token), userId, expiresAt });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: getEnv().APP_URL.startsWith("https"),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function getCurrentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = getDb();
  const row = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, await sha256(token)), gt(sessions.expiresAt, new Date())))
    .get();
  return row?.user ?? null;
}

export async function requireUser(next = "/account") {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export async function requireAdmin() {
  const user = await requireUser("/admin");
  if (user.role !== "admin") redirect("/account");
  return user;
}

export async function signOut() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await getDb().delete(sessions).where(eq(sessions.id, await sha256(token)));
  store.delete(COOKIE);
}
