import "server-only";
import { getEnv } from "./cf";
import { hmacSha256, timingSafeEqual, toHex } from "./crypto";

async function creemFetch<T>(path: string, body: unknown): Promise<T> {
  const env = getEnv();
  const res = await fetch(`${env.CREEM_API_URL}${path}`, {
    method: "POST",
    headers: { "x-api-key": env.CREEM_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Creem ${path} failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as T;
}

export async function createCheckout(input: {
  productId: string;
  requestId: string;
  successUrl: string;
  email?: string;
  discountCode?: string;
  metadata: Record<string, string>;
}) {
  const data = await creemFetch<{ id: string; checkout_url: string }>("/v1/checkouts", {
    product_id: input.productId,
    request_id: input.requestId,
    success_url: input.successUrl,
    ...(input.email ? { customer: { email: input.email } } : {}),
    ...(input.discountCode ? { discount_code: input.discountCode } : {}),
    metadata: input.metadata,
  });
  return { id: data.id, url: data.checkout_url };
}

export async function createCustomerPortalLink(customerId: string) {
  const data = await creemFetch<{ customer_portal_link: string }>("/v1/customers/billing", {
    customer_id: customerId,
  });
  return data.customer_portal_link;
}

function fromBase64(value: string) {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}
function toBase64(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

/**
 * Verifies a Creem webhook. Supports the Standard Webhooks headers
 * (webhook-id / webhook-timestamp / webhook-signature) and the
 * `creem-signature` header (hex HMAC-SHA256 of the raw body).
 */
export async function verifyCreemWebhook(raw: string, headers: Headers, secret: string) {
  const id = headers.get("webhook-id");
  const ts = headers.get("webhook-timestamp");
  const sig = headers.get("webhook-signature");
  if (id && ts && sig) {
    const t = Number.parseInt(ts, 10);
    if (Number.isNaN(t) || Math.abs(Date.now() / 1000 - t) > 300) return false;
    const key = fromBase64(secret.startsWith("whsec_") ? secret.slice(6) : secret);
    const expected = toBase64(await hmacSha256(key, `${id}.${t}.${raw}`));
    return sig.split(" ").some((part) => {
      const [version, value] = part.split(",");
      return version === "v1" && !!value && timingSafeEqual(value, expected);
    });
  }
  const legacy = headers.get("creem-signature") ?? headers.get("x-creem-signature");
  if (!legacy) return false;
  const expected = toHex(await hmacSha256(new TextEncoder().encode(secret), raw));
  const given = legacy.trim().replace(/^sha256=/, "").toLowerCase();
  return timingSafeEqual(given, expected);
}

/** Creem objects can be expanded objects or bare ids. */
export function refId(v: unknown): string | undefined {
  if (!v) return undefined;
  if (typeof v === "string") return v;
  if (typeof v === "object" && "id" in v) return String((v as { id: unknown }).id);
  return undefined;
}

/**
 * Creates or updates a one-time product in Creem keyed by our own external_id
 * ("catalog as code"): rerunning it never creates a duplicate.
 */
export async function upsertProduct(input: {
  externalId: string;
  name: string;
  description: string;
  priceCents: number;
  currency: string;
}) {
  const data = await creemFetch<{ id: string; write_result?: { result?: string } }>("/v1/products", {
    external_id: input.externalId,
    name: input.name,
    description: input.description,
    price: input.priceCents,
    currency: input.currency,
    billing_type: "onetime",
    tax_category: "digital-goods-service",
  });
  return { id: data.id, result: data.write_result?.result ?? "created" };
}
