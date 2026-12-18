import { desc, eq, like, or } from "drizzle-orm";
import { getDb } from "@/lib/cf";
import { orders, users } from "@/db/schema";
import { formatDate, formatPrice } from "@/lib/format";
import { AdminTable, PageHeader, StatusBadge } from "@/components/admin-table";

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  const { q } = await searchParams;
  const term = typeof q === "string" ? q.trim() : "";
  const db = getDb();
  const rows = await db
    .select({
      id: orders.id,
      email: users.email,
      planId: orders.planId,
      amountCents: orders.amountCents,
      currency: orders.currency,
      status: orders.status,
      creemOrderId: orders.creemOrderId,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .innerJoin(users, eq(orders.userId, users.id))
    .where(term ? or(like(users.email, `%${term}%`), like(orders.creemOrderId, `%${term}%`)) : undefined)
    .orderBy(desc(orders.createdAt))
    .limit(200);

  return (
    <>
      <PageHeader title="Orders" description="Refunds are issued in the Creem dashboard and sync back automatically.">
        <form className="flex gap-2">
          <input name="q" defaultValue={term} placeholder="Search email or order ID" className="input sm:w-64" />
          <button className="btn-ghost">Search</button>
        </form>
      </PageHeader>
      <AdminTable
        rows={rows}
        empty="No orders yet."
        columns={[
          { label: "Customer", cell: (r) => <span className="font-medium">{r.email}</span> },
          { label: "Plan", cell: (r) => <span className="capitalize">{r.planId}</span> },
          { label: "Amount", cell: (r) => formatPrice(r.amountCents, r.currency) },
          { label: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          { label: "Creem order", cell: (r) => <code className="text-xs text-slate-500">{r.creemOrderId ?? "—"}</code> },
          { label: "Date", cell: (r) => formatDate(r.createdAt) },
        ]}
      />
    </>
  );
}
