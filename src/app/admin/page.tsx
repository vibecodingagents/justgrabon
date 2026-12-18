import Link from "next/link";
import { and, count, desc, eq, gte, sql, sum } from "drizzle-orm";
import { DollarSign, ShoppingCart, Users, KeyRound } from "lucide-react";
import { getDb } from "@/lib/cf";
import { licenses, orders, users } from "@/db/schema";
import { formatDate, formatPrice } from "@/lib/format";
import { PageHeader, StatusBadge } from "@/components/admin-table";

async function loadDashboard() {
  const db = getDb();
  const since = new Date(Date.now() - 30 * 86_400_000);
  const paid = eq(orders.status, "paid");
  const [[revenue], [revenue30], [orderCount], [customerCount], [activeLicenses], recent, daily] = await Promise.all([
    db.select({ v: sum(orders.amountCents) }).from(orders).where(paid),
    db.select({ v: sum(orders.amountCents) }).from(orders).where(and(paid, gte(orders.createdAt, since))),
    db.select({ v: count() }).from(orders).where(paid),
    db.select({ v: count() }).from(users).where(eq(users.role, "customer")),
    db.select({ v: count() }).from(licenses).where(eq(licenses.status, "active")),
    db.query.orders.findMany({ orderBy: desc(orders.createdAt), limit: 8 }),
    db
      .select({
        day: sql<string>`date(${orders.createdAt}, 'unixepoch')`.as("day"),
        cents: sum(orders.amountCents),
      })
      .from(orders)
      .where(and(paid, gte(orders.createdAt, new Date(Date.now() - 14 * 86_400_000))))
      .groupBy(sql`day`),
  ]);

  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() - (13 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day: d, cents: Number(daily.find((r) => r.day === d)?.cents ?? 0) };
  });
  const max = Math.max(1, ...days.map((d) => d.cents));
  const emails = new Map(
    (await db.query.users.findMany({ columns: { id: true, email: true } })).map((u) => [u.id, u.email]),
  );

  const stats = [
    { label: "Total revenue", value: formatPrice(Number(revenue.v ?? 0)), icon: DollarSign },
    { label: "Last 30 days", value: formatPrice(Number(revenue30.v ?? 0)), icon: DollarSign },
    { label: "Paid orders", value: orderCount.v, icon: ShoppingCart },
    { label: "Customers", value: customerCount.v, icon: Users },
    { label: "Active licenses", value: activeLicenses.v, icon: KeyRound },
  ];

  return { stats, days, max, recent, emails };
}

export default async function AdminDashboard() {
  const { stats, days, max, recent, emails } = await loadDashboard();
  return (
    <>
      <PageHeader title="Dashboard" description="Sales and license activity at a glance." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="card p-4 sm:p-5">
            <s.icon className="size-5 text-brand-600" />
            <p className="mt-3 text-xl font-extrabold sm:text-2xl">{s.value}</p>
            <p className="text-xs text-slate-500 sm:text-sm">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <section className="card xl:col-span-3">
          <h2 className="font-bold">Revenue, last 14 days</h2>
          <div className="mt-6 flex h-48 items-end gap-1 sm:gap-2" role="img" aria-label="Daily revenue chart">
            {days.map((d) => (
              <div key={d.day} className="group relative flex h-full flex-1 flex-col justify-end">
                <div
                  className="rounded-t-md bg-brand-500 transition group-hover:bg-brand-700"
                  style={{ height: `${Math.max(2, (d.cents / max) * 100)}%` }}
                />
                <span className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 rounded bg-ink px-1.5 py-0.5 text-[10px] whitespace-nowrap text-white group-hover:block">
                  {formatPrice(d.cents)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-slate-400">
            <span>{formatDate(new Date(days[0].day))}</span>
            <span>Today</span>
          </div>
        </section>

        <section className="card xl:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Recent orders</h2>
            <Link href="/admin/orders" className="text-sm font-medium text-brand-700 hover:underline">View all</Link>
          </div>
          <ul className="mt-4 divide-y divide-slate-100">
            {recent.length === 0 && <li className="py-6 text-center text-sm text-slate-500">No orders yet.</li>}
            {recent.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{emails.get(o.userId)}</p>
                  <p className="text-xs text-slate-500 capitalize">{o.planId} · {formatDate(o.createdAt)}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{formatPrice(o.amountCents, o.currency)}</p>
                  <StatusBadge status={o.status} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
