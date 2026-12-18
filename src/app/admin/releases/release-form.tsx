"use client";

import { useState } from "react";
import { UploadCloud, CheckCircle2 } from "lucide-react";
import { createRelease } from "../actions";

export function ReleaseForm() {
  const [uploaded, setUploaded] = useState<{ key: string; size: number; name: string } | null>(null);
  const [progress, setProgress] = useState<"idle" | "uploading" | "error">("idle");
  const [error, setError] = useState("");

  async function upload(file: File) {
    setProgress("uploading");
    setError("");
    const res = await fetch(`/api/admin/upload?name=${encodeURIComponent(file.name)}`, { method: "PUT", body: file });
    const data = (await res.json().catch(() => ({ error: "Upload failed" }))) as {
      key: string;
      size: number;
      name: string;
      error?: string;
    };
    if (!res.ok) {
      setProgress("error");
      setError(data.error ?? "Upload failed");
      return;
    }
    setUploaded(data);
    setProgress("idle");
  }

  return (
    <form action={createRelease} className="card grid gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <label className="label">CMS ZIP file</label>
        <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 p-4 text-center text-sm text-slate-600 hover:border-brand-500 hover:bg-brand-50/40">
          {uploaded ? (
            <><CheckCircle2 className="size-7 text-green-600" /> {uploaded.name} uploaded ({(uploaded.size / 1024 / 1024).toFixed(1)} MB)</>
          ) : (
            <><UploadCloud className="size-7 text-brand-600" /> {progress === "uploading" ? "Uploading…" : "Tap to choose a .zip (max 90 MB)"}</>
          )}
          <input type="file" accept=".zip,application/zip" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </label>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>
      <input type="hidden" name="r2Key" value={uploaded?.key ?? ""} />
      <input type="hidden" name="sizeBytes" value={uploaded?.size ?? 0} />
      <input type="hidden" name="fileName" value={uploaded?.name ?? ""} />
      <div><label className="label" htmlFor="version">Version</label><input id="version" name="version" required placeholder="1.0.0" className="input" /></div>
      <div className="flex items-end">
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked className="size-4 accent-brand-700" /> Publish to customers now</label>
      </div>
      <div className="md:col-span-2"><label className="label" htmlFor="changelog">Changelog</label><textarea id="changelog" name="changelog" rows={4} className="input py-2" placeholder={"- New page builder\n- Faster image loading"} /></div>
      <button className="btn-primary md:col-span-2" disabled={!uploaded}>Create release</button>
    </form>
  );
}
