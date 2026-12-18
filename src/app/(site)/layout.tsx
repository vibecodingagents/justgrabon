import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const [user, settings] = await Promise.all([getCurrentUser(), getSettings()]);
  return (
    <>
      {settings.announcement && (
        <div className="bg-brand-700 px-4 py-2 text-center text-xs font-medium text-white sm:text-sm">
          {settings.announcement}
        </div>
      )}
      <SiteHeader signedIn={!!user} />
      <main className="flex-1">{children}</main>
      <SiteFooter supportEmail={settings.supportEmail} />
    </>
  );
}
