import type { Metadata } from "next";
import { ExternalLink, Monitor, LayoutDashboard } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { DeviceMockups } from "@/components/device-mockups";

export const metadata: Metadata = { title: "Live demo" };

export default async function DemoPage() {
  const s = await getSettings();
  return (
    <div className="container-x py-14 sm:py-20">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Try it before you buy</h1>
        <p className="mt-4 text-slate-600">
          Explore the live website and log in to the demo admin panel. Demo data resets every hour.
        </p>
      </div>
      <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-2">
        <a href={s.demoUrl} target="_blank" rel="noopener" className="card group transition hover:shadow-md">
          <Monitor className="size-8 text-brand-600" />
          <h2 className="mt-4 flex items-center gap-2 text-lg font-bold">
            Website demo <ExternalLink className="size-4 text-slate-400 group-hover:text-brand-600" />
          </h2>
          <p className="mt-2 text-sm text-slate-600">See the public site your visitors will use.</p>
        </a>
        <a href={s.demoAdminUrl} target="_blank" rel="noopener" className="card group transition hover:shadow-md">
          <LayoutDashboard className="size-8 text-brand-600" />
          <h2 className="mt-4 flex items-center gap-2 text-lg font-bold">
            Admin panel demo <ExternalLink className="size-4 text-slate-400 group-hover:text-brand-600" />
          </h2>
          <p className="mt-2 text-sm text-slate-600">Explore the dashboard with the demo login shown on that page.</p>
        </a>
      </div>
      <div className="mt-16 rounded-3xl bg-ink px-4 py-12 sm:px-10">
        <DeviceMockups />
      </div>
    </div>
  );
}
