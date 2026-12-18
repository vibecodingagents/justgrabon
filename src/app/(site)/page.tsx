import Link from "next/link";
import {
  LayoutDashboard,
  Smartphone,
  Search,
  ShieldCheck,
  Zap,
  Palette,
  FileText,
  Users,
  Download,
  CreditCard,
  Rocket,
  Star,
} from "lucide-react";
import { DeviceMockups } from "@/components/device-mockups";
import { PricingCards } from "@/components/pricing-cards";
import { FaqList } from "@/components/faq-list";
import { getActivePlans, getFaqs } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

const features = [
  { icon: LayoutDashboard, title: "Powerful admin panel", text: "Manage pages, posts, media, menus and users from one clean dashboard." },
  { icon: Smartphone, title: "Responsive everywhere", text: "Looks and works great on phones, iPads and desktops, front end and admin alike." },
  { icon: Search, title: "SEO built in", text: "Meta tags, sitemaps, clean URLs and structured data out of the box." },
  { icon: Zap, title: "Blazing fast", text: "Optimized pages and assets for top Core Web Vitals scores." },
  { icon: Palette, title: "Easy theming", text: "Change colors, fonts and layouts without touching code." },
  { icon: ShieldCheck, title: "Secure by default", text: "Role-based access, hardened auth and regular security updates." },
  { icon: FileText, title: "Blog & pages", text: "A rich editor for landing pages, blog posts and documentation." },
  { icon: Users, title: "Team roles", text: "Invite editors and authors with exactly the access they need." },
];

const steps = [
  { icon: CreditCard, title: "Choose a plan", text: "Pick the license that fits and pay securely through Creem." },
  { icon: Download, title: "Download instantly", text: "Your license key and download link arrive in seconds." },
  { icon: Rocket, title: "Launch your site", text: "Follow the quick-start guide and go live the same day." },
];

// PLACEHOLDER testimonials: replace with real customer quotes before launch.
const testimonials = [
  { name: "Sarah K.", role: "Freelance designer", text: "I launched three client sites in one week. The admin panel is so easy my clients update content themselves." },
  { name: "Marcus D.", role: "Agency owner", text: "The Agency license paid for itself on the first project. Clean code and great updates." },
  { name: "Priya R.", role: "Startup founder", text: "We went from zero to a polished marketing site with a blog in an afternoon." },
];

export default async function HomePage() {
  const [settings, plans, faqs] = await Promise.all([getSettings(), getActivePlans(), getFaqs()]);
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-ink text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(124,58,237,0.45),transparent_60%)]" />
        <div className="container-x relative grid items-center gap-12 py-16 sm:py-20 lg:grid-cols-2 lg:py-28">
          <div className="text-center lg:text-left">
            <span className="badge bg-white/10 text-lime ring-1 ring-white/15">
              {settings.productName} · New version available
            </span>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              {settings.heroTitle}
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg lg:mx-0">
              {settings.heroSubtitle}
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
              <Link href="/pricing" className="btn-lime px-7 text-base">
                Grab it now
              </Link>
              <Link href="/demo" className="btn border border-white/20 px-7 text-base text-white hover:bg-white/10">
                View live demo
              </Link>
            </div>
            <div className="mt-8 flex items-center justify-center gap-3 text-sm text-slate-400 lg:justify-start">
              <div className="flex text-lime">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="size-4 fill-current" />
                ))}
              </div>
              Loved by freelancers, startups and agencies
            </div>
          </div>
          <DeviceMockups />
        </div>
      </section>

      {/* Stats */}
      <section className="border-b border-slate-200 bg-slate-50">
        <div className="container-x grid grid-cols-2 gap-6 py-10 text-center md:grid-cols-4">
          {[
            ["5 min", "Average setup time"],
            ["100%", "Responsive on every device"],
            ["One-time", "Payment, no subscription"],
            ["14-day", "Money-back guarantee"],
          ].map(([value, label]) => (
            <div key={label}>
              <p className="text-2xl font-extrabold text-brand-700 sm:text-3xl">{value}</p>
              <p className="mt-1 text-sm text-slate-500">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="container-x scroll-mt-20 py-16 sm:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Everything you need to run a website</h2>
          <p className="mt-4 text-slate-600">
            A complete CMS with a polished front end and a full admin panel, ready to customize and launch.
          </p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div key={f.title} className="card transition hover:-translate-y-0.5 hover:shadow-md">
              <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-700">
                <f.icon className="size-5" />
              </span>
              <h3 className="mt-4 font-bold">{f.title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="bg-slate-50 py-16 sm:py-24">
        <div className="container-x">
          <h2 className="text-center text-3xl font-extrabold tracking-tight sm:text-4xl">Live in three steps</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <div key={s.title} className="card relative">
                <span className="absolute top-5 right-5 text-5xl font-black text-slate-100">{i + 1}</span>
                <s.icon className="size-8 text-brand-600" />
                <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="container-x scroll-mt-20 py-16 sm:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Simple, one-time pricing</h2>
          <p className="mt-4 text-slate-600">Pay once and own it. Choose how many sites and how long you want updates.</p>
        </div>
        <div className="mt-14">
          <PricingCards plans={plans} />
        </div>
      </section>

      {/* Testimonials */}
      <section className="bg-brand-50 py-16 sm:py-24">
        <div className="container-x">
          <h2 className="text-center text-3xl font-extrabold tracking-tight sm:text-4xl">What customers say</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {testimonials.map((t) => (
              <figure key={t.name} className="card">
                <blockquote className="leading-7 text-slate-700">“{t.text}”</blockquote>
                <figcaption className="mt-5 text-sm">
                  <span className="font-bold">{t.name}</span>
                  <span className="text-slate-500"> · {t.role}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="container-x max-w-3xl scroll-mt-20 py-16 sm:py-24">
        <h2 className="text-center text-3xl font-extrabold tracking-tight sm:text-4xl">Frequently asked questions</h2>
        <div className="mt-10">
          <FaqList items={faqs} />
        </div>
      </section>

      {/* CTA */}
      <section className="container-x pb-16 sm:pb-24">
        <div className="rounded-3xl bg-gradient-to-br from-brand-700 to-brand-900 px-6 py-12 text-center text-white sm:px-12 sm:py-16">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Ready to launch your website?</h2>
          <p className="mx-auto mt-4 max-w-xl text-brand-100">
            Grab {settings.productName} today and have your site live before dinner.
          </p>
          <Link href="/pricing" className="btn-lime mt-8 px-8 text-base">
            See pricing
          </Link>
        </div>
      </section>
    </>
  );
}
