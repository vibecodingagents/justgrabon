import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  validSignature,
  checkoutURL,
  paid,
  address,
} from "../src/lib/payments.ts";
const i = { id: "req", price: 1500, creem: "prod_123", mode: "test" };
const checkout = {
  request_id: i.id,
  status: "completed",
  customer: { email: "Buyer@Example.test" },
  order: {
    id: "ord_1",
    product: i.creem,
    amount: 1500,
    amount_paid: 1600,
    currency: "USD",
    status: "paid",
  },
};
test("accepts the exact signed body only", async () => {
  const body = JSON.stringify(checkout);
  const sig = createHmac("sha256", "fixture").update(body).digest("hex");
  assert.ok(await validSignature(body, sig, "fixture"));
  assert.equal(await validSignature(body + " ", sig, "fixture"), false);
  assert.equal(await validSignature(body, "", "fixture"), false);
  assert.equal(await validSignature(body, sig, "other"), false);
});
test("matches the immutable checkout price, with tax recorded separately from the catalog price", () => {
  assert.deepEqual(paid(checkout, i), {
    email: "buyer@example.test",
    id: "ord_1",
    total: 1600,
  });
  for (const update of [
    { currency: "EUR" },
    { status: "pending" },
    { amount: 100 },
    { amount_paid: 0 },
    { product: "prod_other" },
  ])
    assert.equal(
      paid({ ...checkout, order: { ...checkout.order, ...update } }, i),
      null,
    );
  for (const update of [
    { units: 2 },
    { status: "pending" },
    { request_id: "another" },
    { customer: {} },
  ])
    assert.equal(paid({ ...checkout, ...update }, i), null);
});
test("validates addresses and HTTPS checkout hosts", () => {
  assert.equal(address("a@b.c,other@b.c"), null);
  assert.throws(() => checkoutURL("https://creem.io.example.org/pay"));
  assert.throws(() => checkoutURL("http://creem.io/pay"));
  assert.equal(
    checkoutURL("https://checkout.creem.io/pay"),
    "https://checkout.creem.io/pay",
  );
});
