import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { Download, KeyRound, Receipt, Globe, X, ExternalLink } from "lucide-react";
import { getDb } from "@/lib/cf";
import { licenseActivations, licenses, orders } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getPublishedReleases } from "@/lib/queries";
import { coversRelease } from "@/lib/licenses";
import { formatBytes, formatDate, formatPrice } from "@/lib/format";
import { CopyButton } from "./copy-button";
import { openBillingPortal, removeActivation } from "./actions";

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const user = await requireUser();
  const { billing } = await searchParams;
  const db = getDb();
  const [myLicenses, myOrders, allReleases] = await Promise.all([
    db.query.licenses.findMany({ where: eq(licenses.userId, user.id), orderBy: desc(licenses.createdAt) }),
    db.query.orders.findMany({ where: eq(orders.userId, user.id), orderBy: desc(orders.createdAt) }),
    getPublishedReleases(),
  ]);
  const activations = myLicenses.length
    ? await db.query.licenseActivations.findMany({
        where: inArray(licenseActivations.licenseId, myLicenses.map((l) => l.id)),
      })
    : [];
  const available = allReleases.filter((r) => myLicenses.some((l) => coversRelease(l, r)));
  const latest = available[0];

  if (!myLicenses.length) {
    return (
      <div className="card mx-auto max-w-lg text-center">
        <KeyRound className="mx-auto size-10 text-brand-600" />
        <h1 className="mt-4 text-xl font-bold">No licenses yet</h1>
        <p className="mt-2 text-sm text-slate-600">
          Just purchased? Your license appears here within a minute. Otherwise, choose a plan to get started.
        </p>
        <Link href="/pricing" className="btn-primary mt-6">View pricing</Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Welcome back{user.name ? `, ${user.name}` : ""}</h1>
        <p className="mt-1 text-slate-600">Download the CMS, manage your licenses and view your orders.</p>
      </div>

      {/* Latest download */}
      <section className="card flex flex-col gap-4 bg-gradient-to-br from-brand-700 to-brand-900 text-white sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-brand-200">Latest version for your license</p>
          <p className="mt-1 text-2xl font-bold">{latest ? `v${latest.version}` : "Coming soon"}</p>
          {latest && <p className="text-sm text-brand-200">{formatDate(latest.createdAt)} · {formatBytes(latest.sizeBytes)}</p>}
        </div>
        {latest && (
          <a href={`/api/download/${latest.id}`} className="btn-lime">
            <Download className="size-4" /> Download ZIP
          </a>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Licenses */}
        <section className="space-y-4 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-lg font-bold"><KeyRound className="size-5" /> Licenses</h2>
          {myLicenses.map((l) => {
            const acts = activations.filter((a) => a.licenseId === l.id);
            return (
              <div key={l.id} className="card space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge bg-brand-50 capitalize text-brand-700">{l.planId}</span>
                  <span className={`badge ${l.status === "active" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                    {l.status}
                  </span>
                  <span className="text-xs text-slate-500">
                    Updates {l.updatesUntil ? `until ${formatDate(l.updatesUntil)}` : "for life"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-lg bg-slate-100 px-3 py-2.5 font-mono text-sm">{l.key}</code>
                  <CopyButton value={l.key} />
                </div>
                <div>
                  <p className="text-sm font-medium">
                    Sites: {acts.length} / {l.sitesAllowed === 0 ? "unlimited" : l.sitesAllowed}
                  </p>
                  <ul className="mt-2 space-y-2">
                    {acts.length === 0 && <li className="text-sm text-slate-500">Not activated on any site yet.</li>}
                    {acts.map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2 text-sm">
                        <span className="flex min-w-0 items-center gap-2"><Globe className="size-4 shrink-0 text-slate-400" /><span className="truncate">{a.domain}</span></span>
                        <form action={removeActivation}>
                          <input type="hidden" name="activationId" value={a.id} />
                          <button className="grid size-9 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Deactivate ${a.domain}`}>
                            <X className="size-4" />
                          </button>
                        </form>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </section>

        {/* Orders + versions */}
        <aside className="space-y-8">
          <section>
            <h2 className="flex items-center gap-2 text-lg font-bold"><Receipt className="size-5" /> Orders</h2>
            <div className="card mt-4 divide-y divide-slate-100 p-0 sm:p-0">
              {myOrders.map((o) => (
                <div key={o.id} className="flex items-center justify-between gap-2 p-4 text-sm">
                  <div>
                    <p className="font-medium capitalize">{o.planId} plan</p>
                    <p className="text-xs text-slate-500">{formatDate(o.createdAt)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{formatPrice(o.amountCents, o.currency)}</p>
                    <p className={`text-xs capitalize ${o.status === "paid" ? "text-green-600" : "text-red-600"}`}>{o.status}</p>
                  </div>
                </div>
              ))}
            </div>
            <form action={openBillingPortal} className="mt-3">
              <button className="btn-ghost w-full"><ExternalLink className="size-4" /> Invoices & billing</button>
            </form>
            {billing === "none" && <p className="mt-2 text-xs text-slate-500">No billing profile found for this account yet.</p>}
          </section>
          {available.length > 1 && (
            <section>
              <h2 className="text-lg font-bold">Previous versions</h2>
              <ul className="card mt-4 space-y-2 text-sm">
                {available.slice(1).map((r) => (
                  <li key={r.id} className="flex items-center justify-between">
                    <span>v{r.version}</span>
                    <a href={`/api/download/${r.id}`} className="font-medium text-brand-700 hover:underline">Download</a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
