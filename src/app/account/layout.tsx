import Link from "next/link";
import { LogOut, Shield } from "lucide-react";
import { Logo } from "@/components/logo";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "My account", robots: { index: false } };

export default async function AccountLayout({ children }: LayoutProps<"/account">) {
  const user = await requireUser("/account");
  return (
    <div className="flex min-h-full flex-1 flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="container-x flex h-16 items-center justify-between gap-3">
          <Logo />
          <div className="flex items-center gap-2">
            {user.role === "admin" && (
              <Link href="/admin" className="btn-ghost hidden sm:inline-flex">
                <Shield className="size-4" /> Admin
              </Link>
            )}
            <span className="hidden max-w-48 truncate text-sm text-slate-500 md:inline">{user.email}</span>
            <form action="/auth/logout" method="post">
              <button className="btn-ghost" aria-label="Sign out">
                <LogOut className="size-4" /> <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="container-x flex-1 py-8 sm:py-10">{children}</main>
    </div>
  );
}
