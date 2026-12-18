"use server";

import { z } from "zod";
import { sendLoginEmail } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";

export type LoginState = { status: "idle" | "sent" | "error"; message?: string; devLink?: string };

export async function requestLogin(_: LoginState, form: FormData): Promise<LoginState> {
  const parsed = z.string().trim().email().safeParse(form.get("email"));
  if (!parsed.success) return { status: "error", message: "Enter a valid email address." };
  const email = parsed.data.toLowerCase();
  if (!(await rateLimit(`login:${email}`, 5, 900))) {
    return { status: "error", message: "Too many requests. Please wait a few minutes." };
  }
  const next = String(form.get("next") ?? "/account");
  const devLink = await sendLoginEmail(email, next.startsWith("/") ? next : "/account");
  return { status: "sent", devLink: devLink ?? undefined };
}
