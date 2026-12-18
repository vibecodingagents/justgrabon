import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, Mail } from "lucide-react";

export const metadata: Metadata = { title: "Thank you", robots: { index: false } };

export default function SuccessPage() {
  return (
    <div className="container-x flex max-w-xl flex-col items-center py-20 text-center sm:py-28">
      <span className="grid size-16 place-items-center rounded-full bg-green-100 text-green-600">
        <CircleCheck className="size-9" />
      </span>
      <h1 className="mt-6 text-3xl font-extrabold tracking-tight sm:text-4xl">Payment successful!</h1>
      <p className="mt-4 text-slate-600">
        Thank you for your purchase. We&apos;re preparing your license now, which takes a few seconds.
      </p>
      <div className="mt-8 flex w-full items-start gap-3 rounded-2xl bg-brand-50 p-5 text-left text-sm text-brand-900">
        <Mail className="mt-0.5 size-5 shrink-0" />
        <p>
          Check your inbox for an email with your <strong>license key</strong> and a one-click link to your dashboard,
          where you can download the CMS.
        </p>
      </div>
      <div className="mt-8 flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
        <Link href="/account" className="btn-primary">Go to my dashboard</Link>
        <Link href="/" className="btn-ghost">Back to home</Link>
      </div>
    </div>
  );
}
