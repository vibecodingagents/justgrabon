import { count, desc, eq, like, sum } from "drizzle-orm";
import { getDb } from "@/lib/cf";
import { orders, users } from "@/db/schema";
import { formatDate, formatPrice } from "@/lib/format";
import { AdminTable, PageHeader } from "@/components/admin-table";

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const { q } = await searchParams;
  const term = typeof q === "string" ? q.trim() : "";
  const rows = await getDb()
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      createdAt: users.createdAt,
      orders: count(orders.id),
      spent: sum(orders.amountCents),
    })
    .from(users)
    .leftJoin(orders, eq(orders.userId, users.id))
    .where(term ? like(users.email, `%${term}%`) : undefined)
    .groupBy(users.id)
    .orderBy(desc(users.createdAt))
    .limit(200);

  return (
    <>
      <PageHeader title="Customers">
        <form className="flex gap-2">
          <input name="q" defaultValue={term} placeholder="Search email" className="input sm:w-64" />
          <button className="btn-ghost">Search</button>
        </form>
      </PageHeader>
      <AdminTable
        rows={rows}
        empty="No customers yet."
        columns={[
          { label: "Email", cell: (r) => <span className="font-medium">{r.email}</span> },
          { label: "Name", cell: (r) => r.name ?? "—" },
          { label: "Role", cell: (r) => <span className="capitalize">{r.role}</span> },
          { label: "Orders", cell: (r) => r.orders },
          { label: "Spent", cell: (r) => formatPrice(Number(r.spent ?? 0)) },
          { label: "Joined", cell: (r) => formatDate(r.createdAt) },
        ]}
      />
    </>
  );
}
