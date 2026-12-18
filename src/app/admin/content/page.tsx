import { asc } from "drizzle-orm";
import { getDb } from "@/lib/cf";
import { faqs } from "@/db/schema";
import { getSettings, type SiteSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin-table";
import { deleteFaq, saveFaq, saveSiteSettings } from "../actions";

const fields: { key: keyof SiteSettings; label: string; long?: boolean }[] = [
  { key: "productName", label: "Product name" },
  { key: "announcement", label: "Announcement bar (leave empty to hide)" },
  { key: "heroTitle", label: "Homepage headline" },
  { key: "heroSubtitle", label: "Homepage sub-headline", long: true },
  { key: "demoUrl", label: "Live demo URL" },
  { key: "demoAdminUrl", label: "Demo admin URL" },
  { key: "supportEmail", label: "Support email" },
];

export default async function ContentPage() {
  const [settings, items] = await Promise.all([
    getSettings(),
    getDb().select().from(faqs).orderBy(asc(faqs.sortOrder)),
  ]);
  return (
    <>
      <PageHeader title="Site content" description="Edit homepage text, links and FAQs. Changes go live immediately." />
      <div className="grid gap-8 xl:grid-cols-2">
        <form action={saveSiteSettings} className="card space-y-4">
          <h2 className="text-lg font-bold">General</h2>
          {fields.map((f) => (
            <div key={f.key}>
              <label className="label" htmlFor={f.key}>{f.label}</label>
              {f.long ? (
                <textarea id={f.key} name={f.key} rows={3} defaultValue={settings[f.key]} className="input py-2" />
              ) : (
                <input id={f.key} name={f.key} defaultValue={settings[f.key]} className="input" />
              )}
            </div>
          ))}
          <button className="btn-primary w-full">Save content</button>
        </form>

        <section className="space-y-4">
          <h2 className="text-lg font-bold">FAQs</h2>
          {items.map((f) => (
            <div key={f.id} className="card space-y-3">
              <form action={saveFaq} className="space-y-3">
                <input type="hidden" name="id" value={f.id} />
                <input name="question" defaultValue={f.question} className="input font-semibold" aria-label="Question" />
                <textarea name="answer" defaultValue={f.answer} rows={3} className="input py-2" aria-label="Answer" />
                <div className="flex items-center gap-2">
                  <input name="sortOrder" type="number" defaultValue={f.sortOrder} className="input w-24" aria-label="Order" />
                  <button className="btn-ghost">Save</button>
                </div>
              </form>
              <form action={deleteFaq}>
                <input type="hidden" name="id" value={f.id} />
                <button className="text-sm font-medium text-red-600 hover:underline">Delete</button>
              </form>
            </div>
          ))}
          <form action={saveFaq} className="card space-y-3 border-dashed">
            <h3 className="font-semibold">Add a question</h3>
            <input name="question" placeholder="Question" className="input" required />
            <textarea name="answer" placeholder="Answer" rows={3} className="input py-2" required />
            <input type="hidden" name="sortOrder" value={items.length + 1} />
            <button className="btn-primary">Add FAQ</button>
          </form>
        </section>
      </div>
    </>
  );
}
