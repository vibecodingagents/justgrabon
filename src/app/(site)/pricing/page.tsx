import type { Metadata } from "next";
import { ShieldCheck, Download, RefreshCw } from "lucide-react";
import { PricingCards } from "@/components/pricing-cards";
import { FaqList } from "@/components/faq-list";
import { getActivePlans, getFaqs } from "@/lib/queries";

export const metadata: Metadata = { title: "Pricing" };

export default async function PricingPage({ searchParams }: PageProps<"/pricing">) {
  const { error } = await searchParams;
  const [plans, faqs] = await Promise.all([getActivePlans(), getFaqs()]);
  return (
    <div className="container-x py-14 sm:py-20">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Choose your license</h1>
        <p className="mt-4 text-slate-600">One-time payment. Instant download. Taxes handled for you.</p>
      </div>
      {error && (
        <p className="mx-auto mt-8 max-w-xl rounded-xl bg-red-50 p-4 text-center text-sm text-red-700">
          {error === "unavailable"
            ? "That plan isn't available for purchase yet. Please try again shortly."
            : "We couldn't start the checkout. Please try again."}
        </p>
      )}
      <div className="mt-14">
        <PricingCards plans={plans} />
      </div>
      <div className="mt-16 grid gap-4 text-sm sm:grid-cols-3">
        {[
          [ShieldCheck, "14-day money-back guarantee"],
          [Download, "Instant download after payment"],
          [RefreshCw, "Free updates during your plan"],
        ].map(([Icon, text]) => {
          const I = Icon as typeof ShieldCheck;
          return (
            <div key={text as string} className="flex items-center justify-center gap-2 rounded-xl bg-slate-50 p-4">
              <I className="size-5 text-brand-600" /> {text as string}
            </div>
          );
        })}
      </div>
      <div className="mx-auto mt-20 max-w-3xl">
        <h2 className="mb-8 text-center text-2xl font-bold">Questions</h2>
        <FaqList items={faqs} />
      </div>
    </div>
  );
}
