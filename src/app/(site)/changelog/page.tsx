import type { Metadata } from "next";
import { getPublishedReleases } from "@/lib/queries";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Changelog" };

export default async function ChangelogPage() {
  const releases = await getPublishedReleases();
  return (
    <div className="container-x max-w-3xl py-14 sm:py-20">
      <h1 className="text-4xl font-extrabold tracking-tight">Changelog</h1>
      <p className="mt-3 text-slate-600">Every release of the CMS, newest first.</p>
      <ol className="mt-10 space-y-8 border-l-2 border-brand-100 pl-6">
        {releases.length === 0 && <p className="text-slate-500">The first release is coming soon.</p>}
        {releases.map((r) => (
          <li key={r.id} className="relative">
            <span className="absolute top-1.5 -left-[1.95rem] size-3 rounded-full bg-brand-600 ring-4 ring-white" />
            <h2 className="text-lg font-bold">
              v{r.version} <span className="ml-2 text-sm font-normal text-slate-500">{formatDate(r.createdAt)}</span>
            </h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{r.changelog}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
