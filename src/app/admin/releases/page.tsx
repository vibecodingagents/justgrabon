import { desc } from "drizzle-orm";
import { getDb } from "@/lib/cf";
import { releases } from "@/db/schema";
import { formatBytes, formatDate } from "@/lib/format";
import { AdminTable, PageHeader, StatusBadge } from "@/components/admin-table";
import { deleteRelease, toggleRelease } from "../actions";
import { ReleaseForm } from "./release-form";

export default async function ReleasesPage() {
  const rows = await getDb().select().from(releases).orderBy(desc(releases.createdAt));
  return (
    <>
      <PageHeader title="Releases" description="Upload a new CMS version. Customers whose updates are active can download it right away." />
      <ReleaseForm />
      <h2 className="mt-10 mb-4 text-lg font-bold">All versions</h2>
      <AdminTable
        rows={rows}
        empty="No releases yet. Upload your first ZIP above."
        columns={[
          { label: "Version", cell: (r) => <span className="font-semibold">v{r.version}</span> },
          { label: "File", cell: (r) => <span className="text-xs">{r.fileName} · {formatBytes(r.sizeBytes)}</span> },
          { label: "Date", cell: (r) => formatDate(r.createdAt) },
          { label: "Status", cell: (r) => <StatusBadge status={r.published ? "published" : "draft"} /> },
          {
            label: "Actions",
            cell: (r) => (
              <div className="flex justify-end gap-2 md:justify-start">
                <a href={`/api/download/${r.id}`} className="btn-ghost min-h-9 px-3 text-xs">Download</a>
                <form action={toggleRelease}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="published" value={String(!r.published)} />
                  <button className="btn-ghost min-h-9 px-3 text-xs">{r.published ? "Unpublish" : "Publish"}</button>
                </form>
                <form action={deleteRelease}>
                  <input type="hidden" name="id" value={r.id} />
                  <button className="btn-danger min-h-9 px-3 text-xs">Delete</button>
                </form>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
