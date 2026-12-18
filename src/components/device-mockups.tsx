/** Illustrative CMS screens in desktop, tablet and phone frames (pure CSS). */

function AdminScreen({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex h-full bg-slate-50">
      {!compact && (
        <div className="flex w-1/5 flex-col gap-2 bg-ink p-2">
          <div className="h-3 w-2/3 rounded bg-lime/80" />
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={`h-2 rounded ${i === 1 ? "bg-brand-500" : "bg-white/15"}`} />
          ))}
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2 p-2">
        <div className="flex items-center justify-between">
          <div className="h-2.5 w-1/3 rounded bg-slate-300" />
          <div className="h-3 w-8 rounded bg-brand-600" />
        </div>
        <div className={`grid gap-1.5 ${compact ? "grid-cols-2" : "grid-cols-4"}`}>
          {["bg-brand-100", "bg-lime/40", "bg-sky-100", "bg-amber-100"].slice(0, compact ? 2 : 4).map((c) => (
            <div key={c} className={`h-8 rounded ${c}`} />
          ))}
        </div>
        <div className="flex flex-1 items-end gap-1 rounded bg-white p-1.5">
          {[40, 65, 50, 80, 60, 90, 75, 95, 70, 85].slice(0, compact ? 6 : 10).map((h, i) => (
            <div key={i} className="flex-1 rounded-t bg-brand-500/80" style={{ height: `${h}%` }} />
          ))}
        </div>
        <div className="space-y-1 rounded bg-white p-1.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex gap-1">
              <div className="h-2 w-2 rounded-full bg-slate-300" />
              <div className="h-2 flex-1 rounded bg-slate-200" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DeviceMockups() {
  return (
    <div className="relative mx-auto w-full max-w-3xl pb-6 sm:pb-10" aria-hidden>
      {/* Desktop */}
      <div className="rounded-2xl border border-white/15 bg-slate-800 p-2 shadow-2xl shadow-brand-900/40">
        <div className="mb-2 flex gap-1.5 px-1">
          <span className="size-2.5 rounded-full bg-red-400" />
          <span className="size-2.5 rounded-full bg-amber-400" />
          <span className="size-2.5 rounded-full bg-green-400" />
        </div>
        <div className="aspect-[16/9] overflow-hidden rounded-lg">
          <AdminScreen />
        </div>
      </div>
      {/* iPad */}
      <div className="absolute -bottom-2 -left-2 hidden w-[34%] rounded-[1.1rem] border border-white/15 bg-slate-900 p-1.5 shadow-2xl sm:block lg:-left-10">
        <div className="aspect-[3/4] overflow-hidden rounded-xl">
          <AdminScreen compact />
        </div>
      </div>
      {/* Phone */}
      <div className="absolute -right-1 -bottom-4 w-[24%] rounded-[1.3rem] border border-white/15 bg-slate-900 p-1 shadow-2xl sm:w-[19%] lg:-right-8">
        <div className="aspect-[9/19] overflow-hidden rounded-[1rem]">
          <AdminScreen compact />
        </div>
      </div>
    </div>
  );
}
