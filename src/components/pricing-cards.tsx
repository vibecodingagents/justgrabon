import { Check } from "lucide-react";
import type { Plan } from "@/db/schema";
import { formatPrice } from "@/lib/format";

export function PricingCards({ plans }: { plans: Plan[] }) {
  return (
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      {plans.map((plan) => (
        <div
          key={plan.id}
          className={`relative flex flex-col rounded-3xl border p-6 sm:p-8 ${
            plan.highlighted
              ? "border-brand-600 bg-ink text-white shadow-2xl shadow-brand-900/30 md:col-span-2 lg:col-span-1 lg:-my-4 lg:py-12"
              : "border-slate-200 bg-white"
          }`}
        >
          {plan.highlighted && (
            <span className="badge absolute -top-3 left-6 bg-lime text-ink">Most popular</span>
          )}
          <h3 className="text-lg font-bold">{plan.name}</h3>
          <p className={`mt-1 text-sm ${plan.highlighted ? "text-slate-300" : "text-slate-500"}`}>
            {plan.tagline}
          </p>
          <p className="mt-6 flex items-baseline gap-1">
            <span className="text-4xl font-extrabold tracking-tight sm:text-5xl">
              {formatPrice(plan.priceCents, plan.currency)}
            </span>
            <span className={plan.highlighted ? "text-slate-400" : "text-slate-500"}>one-time</span>
          </p>
          <ul className="mt-6 flex-1 space-y-3 text-sm">
            {plan.features.map((f) => (
              <li key={f} className="flex gap-3">
                <Check className={`size-5 shrink-0 ${plan.highlighted ? "text-lime" : "text-brand-600"}`} />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <form action="/api/checkout" method="post" className="mt-8">
            <input type="hidden" name="planId" value={plan.id} />
            <button className={`w-full ${plan.highlighted ? "btn-lime" : "btn-primary"}`}>
              Buy {plan.name}
            </button>
          </form>
        </div>
      ))}
    </div>
  );
}
