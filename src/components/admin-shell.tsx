"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  LayoutDashboard, ShoppingCart, Users, KeyRound, Tags, Package, FileText, Newspaper,
  Menu, X, ExternalLink, LogOut,
} from "lucide-react";
import { Logo } from "./logo";

const nav = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/orders", label: "Orders", icon: ShoppingCart },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/licenses", label: "Licenses", icon: KeyRound },
  { href: "/admin/plans", label: "Plans & pricing", icon: Tags },
  { href: "/admin/releases", label: "Releases", icon: Package },
  { href: "/admin/content", label: "Site content", icon: FileText },
  { href: "/admin/blog", label: "Blog", icon: Newspaper },
];

export function AdminShell({ email, children }: { email: string; children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/admin" ? pathname === href : pathname.startsWith(href));

  const sidebar = (
    <div className="flex h-full flex-col bg-ink text-slate-300">
      <div className="flex h-16 items-center justify-between px-5">
        <Logo dark href="/admin" />
        <button className="grid size-10 place-items-center rounded-lg lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="size-5" />
        </button>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Admin">
        {nav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition md:justify-center md:px-0 lg:justify-start lg:px-3 ${
              isActive(item.href) ? "bg-brand-700 text-white" : "hover:bg-white/5 hover:text-white"
            }`}
            title={item.label}
          >
            <item.icon className="size-5 shrink-0" />
            <span className="md:hidden lg:inline">{item.label}</span>
          </Link>
        ))}
      </nav>
      <div className="space-y-1 border-t border-white/10 p-3 text-sm">
        <Link href="/" className="flex min-h-11 items-center gap-3 rounded-xl px-3 hover:bg-white/5 md:justify-center lg:justify-start" title="View site">
          <ExternalLink className="size-5" /> <span className="md:hidden lg:inline">View site</span>
        </Link>
        <form action="/auth/logout" method="post">
          <button className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 hover:bg-white/5 md:justify-center lg:justify-start" title="Sign out">
            <LogOut className="size-5" /> <span className="md:hidden lg:inline">Sign out</span>
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-full flex-1 bg-slate-50">
      {/* Tablet: icon rail · Desktop: full sidebar */}
      <aside className="sticky top-0 hidden h-screen w-20 shrink-0 md:block lg:w-64">{sidebar}</aside>
      {/* Phone: drawer */}
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl">{sidebar}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button className="grid size-11 place-items-center rounded-xl border border-slate-200 md:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <p className="text-sm font-semibold text-slate-500">Admin panel</p>
          <span className="truncate text-sm text-slate-500">{email}</span>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
