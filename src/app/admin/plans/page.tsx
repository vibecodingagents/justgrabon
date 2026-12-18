import { asc } from "drizzle-orm";
import { getDb } from "@/lib/cf";
import { plans } from "@/db/schema";
import { PageHeader } from "@/components/admin-table";
import { savePlan, syncPlanToCreem } from "../actions";

export default async function PlansPage({ searchParams }: PageProps<"/admin/plans">) {
  const { creem } = await searchParams;
  const all = await getDb().select().from(plans).orderBy(asc(plans.sortOrder));
  return (
    <>
      <PageHeader
        title="Plans & pricing"
        description="Save your changes, then sync to create or update the matching one-time products in Creem. A plan without a Creem product ID cannot be bought."
      >
        <form action={syncPlanToCreem}>
          <button className="btn-primary">Sync all plans to Creem</button>
        </form>
      </PageHeader>
      {creem === "ok" && <p className="mb-6 rounded-xl bg-green-50 p-3 text-sm text-green-700">Plans synced to Creem.</p>}
      {creem === "error" && (
        <p className="mb-6 rounded-xl bg-red-50 p-3 text-sm text-red-700">
          Some plans could not be synced. Check that CREEM_API_KEY is set for this environment.
        </p>
      )}
      <div className="grid gap-6 xl:grid-cols-3">
        {all.map((p) => (
          <form key={p.id} action={savePlan} className="card space-y-4">
            <input type="hidden" name="id" value={p.id} />
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{p.name}</h2>
              {!p.creemProductId && <span className="badge bg-amber-50 text-amber-700">Needs Creem ID</span>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><label className="label">Name</label><input name="name" defaultValue={p.name} className="input" required /></div>
              <div className="col-span-2"><label className="label">Tagline</label><input name="tagline" defaultValue={p.tagline ?? ""} className="input" /></div>
              <div><label className="label">Price (USD)</label><input name="price" type="number" step="0.01" min="0" defaultValue={(p.priceCents / 100).toFixed(2)} className="input" /></div>
              <div><label className="label">Sort order</label><input name="sortOrder" type="number" defaultValue={p.sortOrder} className="input" /></div>
              <div><label className="label">Sites (0 = ∞)</label><input name="sitesAllowed" type="number" min="0" defaultValue={p.sitesAllowed} className="input" /></div>
              <div><label className="label">Updates months (0 = life)</label><input name="updatesMonths" type="number" min="0" defaultValue={p.updatesMonths} className="input" /></div>
              <div className="col-span-2"><label className="label">Creem product ID</label><input name="creemProductId" defaultValue={p.creemProductId ?? ""} placeholder="prod_..." className="input font-mono" /></div>
              <div className="col-span-2"><label className="label">Features (one per line)</label><textarea name="features" rows={5} defaultValue={p.features.join("\n")} className="input py-2" /></div>
            </div>
            <div className="flex flex-wrap gap-5 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={p.active} className="size-4 accent-brand-700" /> Active</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="highlighted" defaultChecked={p.highlighted} className="size-4 accent-brand-700" /> Most popular</label>
            </div>
            <p className="text-xs text-slate-500">After changing the name, price or features, save, then sync so Creem charges the same price.</p>
            <button className="btn-primary w-full">Save {p.name}</button>
            <button formAction={syncPlanToCreem} className="btn-ghost w-full">Sync {p.name} to Creem</button>
          </form>
        ))}
      </div>
    </>
  );
}
