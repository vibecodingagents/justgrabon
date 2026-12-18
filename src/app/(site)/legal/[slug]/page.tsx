import { notFound } from "next/navigation";
import { getSettings } from "@/lib/settings";

// Starter legal templates. Have them reviewed for your business and country before launch.
const docs: Record<string, { title: string; sections: [string, string][] }> = {
  terms: {
    title: "Terms of Service",
    sections: [
      ["Agreement", "By purchasing or using products from JustGrabOn you agree to these terms."],
      ["Purchases", "Payments are processed by Creem, our merchant of record, which is responsible for billing, taxes and invoices."],
      ["Delivery", "Digital products are delivered immediately after payment through your account dashboard and by email."],
      ["Accounts", "You are responsible for keeping access to your email address secure, as it is used to sign in."],
      ["Liability", "Products are provided as described. Our liability is limited to the amount you paid for the product."],
      ["Changes", "We may update these terms. The latest version is always published on this page."],
    ],
  },
  privacy: {
    title: "Privacy Policy",
    sections: [
      ["What we collect", "Your email address, name, order history, license activations (domain names) and basic download logs."],
      ["Why", "To deliver your purchase, provide updates and support, prevent fraud, and meet legal obligations."],
      ["Payments", "Card details are handled by Creem and never touch our servers."],
      ["Processors", "We use Cloudflare (hosting and storage), Creem (payments) and Resend (email)."],
      ["Your rights", "You can request a copy or deletion of your data at any time by contacting support."],
    ],
  },
  refund: {
    title: "Refund Policy",
    sections: [
      ["14-day guarantee", "If the product does not work as described, contact us within 14 days of purchase for a full refund."],
      ["How", "Email support with your order details. Refunds are issued by Creem to your original payment method."],
      ["After a refund", "The license keys from a refunded order are deactivated and downloads are no longer available."],
    ],
  },
  license: {
    title: "License Agreement",
    sections: [
      ["Grant", "Each license lets you install the CMS on the number of websites included in your plan."],
      ["Updates", "You receive updates for the period included in your plan. You keep the last version you downloaded forever."],
      ["Restrictions", "You may not resell or redistribute the source code as a competing product, except where your plan allows white-label use for client projects."],
      ["Ownership", "JustGrabOn keeps all intellectual property rights in the product."],
    ],
  },
};

export async function generateMetadata({ params }: PageProps<"/legal/[slug]">) {
  const doc = docs[(await params).slug];
  return doc ? { title: doc.title } : {};
}

export default async function LegalPage({ params }: PageProps<"/legal/[slug]">) {
  const doc = docs[(await params).slug];
  if (!doc) notFound();
  const { supportEmail } = await getSettings();
  return (
    <article className="container-x max-w-3xl py-14 sm:py-20">
      <h1 className="text-4xl font-extrabold tracking-tight">{doc.title}</h1>
      <div className="prose-lite mt-6">
        {doc.sections.map(([h, p]) => (
          <section key={h}>
            <h2>{h}</h2>
            <p>{p}</p>
          </section>
        ))}
        <h2>Contact</h2>
        <p>
          Questions? Email <a className="text-brand-700 underline" href={`mailto:${supportEmail}`}>{supportEmail}</a>.
        </p>
      </div>
    </article>
  );
}
