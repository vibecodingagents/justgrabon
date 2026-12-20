import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_PATH,
});
try {
  const baseURL = "http://127.0.0.1:4321";
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 1280, height: 850 },
  });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) console.error(r.status(), r.url());
  });
  const add = async (slug) => {
    const form = page.locator('[data-add="' + slug + '"]');
    await form.locator("button").click();
    await form.locator("a").waitFor({ state: "visible" });
  };
  const openCart = async () => {
    await page.locator("header .cart-link").click();
    await page.waitForURL("**/cart");
  };
  await page.goto("/cart");
  await page.waitForSelector("text=Your cart is empty");
  await page.locator(".cart-empty a").click();
  await add("creator-hub");
  await add("brand-kit");
  await page.locator('[data-product="prompt-book"]').click();
  await add("prompt-book");
  await openCart();
  await page.reload();
  assert.equal(await page.locator(".cart-item").count(), 3);
  assert.match(await page.locator(".order-total").innerText(), /60 USD/);
  for (const w of [1280, 390, 320, 768, 820]) {
    await page.setViewportSize({ width: w, height: 850 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images).map((i) => i.decode()));
    });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + w,
    );
    if ([1280, 390].includes(w))
      await page.screenshot({
        path: "test-results/cart-" + w + ".png",
        fullPage: true,
      });
  }
  await page.setViewportSize({ width: 390, height: 850 });
  await page.click('button[aria-label="Remove Brand Identity Kit"]');
  await page.waitForSelector("text=$31 USD");
  assert.equal(await page.locator(".cart-item").count(), 2);
  await page.locator("[data-cart-checkout] button").click();
  await page.waitForSelector("text=Your files are ready");
  const links = page.locator('a[href^="/api/download"]');
  assert.equal(await links.count(), 2);
  for (const l of await links.all()) {
    const r = await page.request.get(await l.getAttribute("href"));
    assert.equal(r.status(), 200);
    assert.match(await r.text(), /Sample file/);
  }
  await openCart();
  await page.waitForSelector("text=Your cart is empty");
  await page.goto("/#shop");
  await add("budget");
  await openCart();
  await page.getByText("Clear cart").click();
  await page.waitForSelector("text=Your cart is empty");
  assert.deepEqual(errors, []);
  console.log(
    "Empty cart, product and catalog add, persistence, totals, responsive widths, removal, two downloads, cart reset and clear passed.",
  );
} finally {
  await browser.close();
}
