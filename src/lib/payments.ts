const bytes = (value: string) => new TextEncoder().encode(value);
const hex = (v: ArrayBuffer) =>
  Array.from(new Uint8Array(v), (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
export const hash = async (token: string) =>
  hex(await crypto.subtle.digest("SHA-256", bytes(token)));
export const token = () => crypto.randomUUID() + crypto.randomUUID();
export async function validSignature(raw: string, sig: string, secret: string) {
  if (!secret || !/^[a-f0-9]{64}$/i.test(sig)) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify(
    "HMAC",
    key,
    Uint8Array.from(sig.match(/../g)!, (v) => parseInt(v, 16)),
    bytes(raw),
  );
}
export function address(value: unknown) {
  const s = typeof value === "string" ? value.trim().toLowerCase() : "";
  return s.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(s)
    ? s
    : null;
}
export type Intent = { id: string; price: number; creem: string; mode: string };
export function paid(checkout: any, i: Intent) {
  const o = checkout?.order,
    email = address(checkout?.customer?.email);
  if (
    !o?.id ||
    !email ||
    checkout.status !== "completed" ||
    o.status !== "paid" ||
    o.currency !== "USD" ||
    checkout.request_id !== i.id ||
    o.product !== i.creem ||
    o.amount !== i.price ||
    (checkout.product?.id && checkout.product.id !== i.creem) ||
    (checkout.units ?? 1) !== 1 ||
    (o.amount_paid !== undefined &&
      (!Number.isSafeInteger(o.amount_paid) || o.amount_paid <= 0))
  )
    return null;
  return { email, id: o.id, total: o.amount_paid ?? o.amount };
}
export function checkoutURL(value: string) {
  const u = new URL(value);
  if (
    u.protocol !== "https:" ||
    !(u.hostname === "creem.io" || u.hostname.endsWith(".creem.io"))
  )
    throw Error("Unexpected checkout domain");
  return u.href;
}
