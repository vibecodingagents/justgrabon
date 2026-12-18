import Link from "next/link";

export function Logo({ dark = false, href = "/" }: { dark?: boolean; href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2" aria-label="JustGrabOn home">
      <span className="grid size-8 place-items-center rounded-lg bg-brand-700 text-sm font-black text-lime">
        JG
      </span>
      <span className={`text-lg font-extrabold tracking-tight ${dark ? "text-white" : "text-ink"}`}>
        JustGrab<span className="text-brand-600">On</span>
      </span>
    </Link>
  );
}
