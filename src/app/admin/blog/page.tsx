import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/cf";
import { posts } from "@/db/schema";
import { formatDate } from "@/lib/format";
import { AdminTable, PageHeader, StatusBadge } from "@/components/admin-table";

export default async function BlogAdminPage() {
  const rows = await getDb().select().from(posts).orderBy(desc(posts.createdAt));
  return (
    <>
      <PageHeader title="Blog" description="Write guides and news to bring in search traffic.">
        <Link href="/admin/blog/new" className="btn-primary">New post</Link>
      </PageHeader>
      <AdminTable
        rows={rows}
        empty="No posts yet."
        columns={[
          { label: "Title", cell: (r) => <Link href={`/admin/blog/${r.id}`} className="font-medium text-brand-700 hover:underline">{r.title}</Link> },
          { label: "Slug", cell: (r) => <code className="text-xs">/blog/{r.slug}</code> },
          { label: "Status", cell: (r) => <StatusBadge status={r.published ? "published" : "draft"} /> },
          { label: "Published", cell: (r) => formatDate(r.publishedAt) },
        ]}
      />
    </>
  );
}
