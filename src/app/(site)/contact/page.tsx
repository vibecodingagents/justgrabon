import type { Metadata } from "next";
import { Mail, LifeBuoy } from "lucide-react";
import Link from "next/link";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Contact" };

export default async function ContactPage() {
  const s = await getSettings();
  return (
    <div className="container-x max-w-3xl py-14 sm:py-20">
      <h1 className="text-4xl font-extrabold tracking-tight">Contact us</h1>
      <p className="mt-3 text-slate-600">We usually reply within one business day.</p>
      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        <a href={`mailto:${s.supportEmail}`} className="card transition hover:shadow-md">
          <Mail className="size-7 text-brand-600" />
          <h2 className="mt-3 font-bold">Email</h2>
          <p className="mt-1 text-sm text-slate-600">{s.supportEmail}</p>
        </a>
        <Link href="/account" className="card transition hover:shadow-md">
          <LifeBuoy className="size-7 text-brand-600" />
          <h2 className="mt-3 font-bold">Customer support</h2>
          <p className="mt-1 text-sm text-slate-600">Sign in to see your licenses, downloads and orders.</p>
        </Link>
      </div>
    </div>
  );
}
