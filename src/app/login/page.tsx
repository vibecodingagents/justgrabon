import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  const target = typeof next === "string" && next.startsWith("/") ? next : "/account";
  if (await getCurrentUser()) redirect(target);
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-slate-50 px-4 py-16">
      <Logo />
      <div className="card mt-8 w-full max-w-md">
        <h1 className="mb-6 text-center text-2xl font-bold">Sign in to your account</h1>
        {error && (
          <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            That sign-in link is invalid or has expired. Request a new one below.
          </p>
        )}
        <LoginForm next={target} />
      </div>
    </div>
  );
}
