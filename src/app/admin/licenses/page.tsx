import { count, desc, eq, like, or } from "drizzle-orm";
import { getDb } from "@/lib/cf";
import { licenseActivations, licenses, plans, users } from "@/db/schema";
import { formatDate } from "@/lib/format";
import { AdminTable, PageHeader, StatusBadge } from "@/components/admin-table";
import { createManualLicense, extendUpdates, resetActivations, setLicenseStatus } from "../actions";

export default async function LicensesPage({ searchParams }: PageProps<"/admin/licenses">) {
  const { q } = await searchParams;
  const term = typeof q === "string" ? q.trim() : "";
  const db = getDb();
  const [rows, allPlans] = await Promise.all([
    db
      .select({
        id: licenses.id,
        key: licenses.key,
        email: users.email,
        planId: licenses.planId,
        status: licenses.status,
        sitesAllowed: licenses.sitesAllowed,
        updatesUntil: licenses.updatesUntil,
        createdAt: licenses.createdAt,
        activations: count(licenseActivations.id),
      })
      .from(licenses)
      .innerJoin(users, eq(licenses.userId, users.id))
      .leftJoin(licenseActivations, eq(licenseActivations.licenseId, licenses.id))
      .where(term ? or(like(users.email, `%${term}%`), like(licenses.key, `%${term.toUpperCase()}%`)) : undefined)
      .groupBy(licenses.id)
      .orderBy(desc(licenses.createdAt))
      .limit(200),
    db.select().from(plans),
  ]);

  return (
    <>
      <PageHeader title="Licenses" description="Revoke, re-enable, reset site activations or extend updates.">
        <form className="flex gap-2">
          <input name="q" defaultValue={term} placeholder="Search email or key" className="input sm:w-64" />
          <button className="btn-ghost">Search</button>
        </form>
      </PageHeader>

      <details className="card mb-6">
        <summary className="cursor-pointer font-semibold">+ Create a license manually (gift, partner, support)</summary>
        <form action={createManualLicense} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><label className="label" htmlFor="ml-email">Customer email</label><input id="ml-email" name="email" type="email" required className="input" /></div>
          <div>
            <label className="label" htmlFor="ml-plan">Plan</label>
            <select id="ml-plan" name="planId" className="input">
              {allPlans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div><label className="label" htmlFor="ml-note">Note</label><input id="ml-note" name="note" className="input" placeholder="Optional" /></div>
          <div className="flex items-end"><button className="btn-primary w-full">Create license</button></div>
        </form>
      </details>

      <AdminTable
        rows={rows}
        empty="No licenses yet."
        columns={[
          { label: "Key", cell: (r) => <code className="text-xs">{r.key}</code> },
          { label: "Customer", cell: (r) => r.email },
          { label: "Plan", cell: (r) => <span className="capitalize">{r.planId}</span> },
          { label: "Sites", cell: (r) => `${r.activations} / ${r.sitesAllowed === 0 ? "∞" : r.sitesAllowed}` },
          { label: "Updates", cell: (r) => (r.updatesUntil ? formatDate(r.updatesUntil) : "Lifetime") },
          { label: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          {
            label: "Actions",
            cell: (r) => (
              <div className="flex flex-wrap justify-end gap-2 md:justify-start">
                <form action={setLicenseStatus}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="status" value={r.status === "active" ? "revoked" : "active"} />
                  <button className={`${r.status === "active" ? "btn-danger" : "btn-ghost"} min-h-9 px-3 text-xs`}>
                    {r.status === "active" ? "Revoke" : "Re-enable"}
                  </button>
                </form>
                <form action={resetActivations}>
                  <input type="hidden" name="id" value={r.id} />
                  <button className="btn-ghost min-h-9 px-3 text-xs">Reset sites</button>
                </form>
                <form action={extendUpdates} className="flex gap-1">
                  <input type="hidden" name="id" value={r.id} />
                  <select name="months" className="input min-h-9 w-auto py-0 text-xs" aria-label="Extend updates by">
                    <option value="6">+6 mo</option>
                    <option value="12">+12 mo</option>
                    <option value="0">Lifetime</option>
                  </select>
                  <button className="btn-ghost min-h-9 px-3 text-xs">Extend</button>
                </form>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
