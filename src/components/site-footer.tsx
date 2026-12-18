import Link from "next/link";
import { Logo } from "./logo";

const groups = [
  {
    title: "Product",
    links: [
      ["Features", "/#features"],
      ["Pricing", "/pricing"],
      ["Live demo", "/demo"],
      ["Changelog", "/changelog"],
    ],
  },
  {
    title: "Resources",
    links: [
      ["Blog", "/blog"],
      ["FAQ", "/#faq"],
      ["Contact", "/contact"],
      ["My account", "/account"],
    ],
  },
  {
    title: "Legal",
    links: [
      ["Terms", "/legal/terms"],
      ["Privacy", "/legal/privacy"],
      ["Refund policy", "/legal/refund"],
      ["License", "/legal/license"],
    ],
  },
];

export function SiteFooter({ supportEmail }: { supportEmail: string }) {
  return (
    <footer className="mt-auto bg-ink text-slate-400">
      <div className="container-x grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <Logo dark />
          <p className="mt-4 max-w-sm text-sm leading-6">
            A ready-made CMS website with a powerful admin panel. Pay once, download instantly, launch today.
          </p>
          <a href={`mailto:${supportEmail}`} className="mt-4 inline-block text-sm text-lime hover:underline">
            {supportEmail}
          </a>
        </div>
        {groups.map((g) => (
          <div key={g.title}>
            <h3 className="text-sm font-semibold text-white">{g.title}</h3>
            <ul className="mt-4 space-y-3 text-sm">
              {g.links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="hover:text-white">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col gap-2 py-6 text-xs sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} JustGrabOn. All rights reserved.</p>
          <p>Payments securely processed by Creem, our merchant of record.</p>
        </div>
      </div>
    </footer>
  );
}
