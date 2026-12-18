import type { ReactNode } from "react";

export type Column<T> = { label: string; cell: (row: T) => ReactNode; className?: string };

/** Table on tablet/desktop, stacked cards on phones. */
export function AdminTable<T extends { id: string }>({
  rows,
  columns,
  empty = "Nothing here yet.",
}: {
  rows: T[];
  columns: Column<T>[];
  empty?: string;
}) {
  if (!rows.length) return <div className="card text-center text-sm text-slate-500">{empty}</div>;
  return (
    <>
      <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
            <tr>
              {columns.map((c) => (
                <th key={c.label} className={`px-4 py-3 font-semibold ${c.className ?? ""}`}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50/60">
                {columns.map((c) => (
                  <td key={c.label} className={`px-4 py-3 align-middle ${c.className ?? ""}`}>{c.cell(r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-3 md:hidden">
        {rows.map((r) => (
          <div key={r.id} className="card space-y-2 p-4">
            {columns.map((c) => (
              <div key={c.label} className="flex items-start justify-between gap-3 text-sm">
                <span className="shrink-0 text-xs font-medium tracking-wide text-slate-500 uppercase">{c.label}</span>
                <span className="min-w-0 text-right">{c.cell(r)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const color =
    status === "paid" || status === "active" || status === "published"
      ? "bg-green-50 text-green-700"
      : status === "draft"
        ? "bg-slate-100 text-slate-600"
        : "bg-red-50 text-red-700";
  return <span className={`badge capitalize ${color}`}>{status}</span>;
}
