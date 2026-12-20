import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_PATH,
});
try {
  const base = "http://127.0.0.1:4321";
  const page = await browser.newPage({
    baseURL: base,
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url());
  });
  page.setDefaultTimeout(6500);
  await page.goto("/");
  await page.locator("#search").fill("budget");
  assert.equal(await page.locator("article:visible").count(), 1);
  await page.locator("#search").fill("");
  await page.locator("[data-cat=Templates]").click();
  assert.equal(await page.locator("article:visible").count(), 2);
  await page.locator("[data-save=creator-hub]").click();
  await page.locator(".menu").click();
  await page.locator(".mobile-saved").click();
  await page.waitForSelector('#heading:text("Saved products")');
  assert.equal(await page.locator("article:visible").count(), 1);
  await page.locator("[data-product=creator-hub]").click();
  await page.locator("[data-buy] button").click();
  await page.waitForSelector("text=Download now");
  const href = await page
    .locator('a[href^="/api/download"]')
    .getAttribute("href");
  const r = await page.request.get(href);
  assert.equal(r.status(), 200);
  assert.match(await r.text(), /Sample file/);
  const stranger = await browser.newPage({ baseURL: base });
  assert.equal((await stranger.request.get(href)).status(), 403);
  assert.equal(
    (
      await stranger.request.post("/api/admin", { headers: { Origin: base } })
    ).status(),
    403,
  );
  assert.equal(
    (
      await stranger.request.post("/api/webhook", {
        data: { eventType: "checkout.completed" },
      })
    ).status(),
    401,
  );
  console.log(
    "Filter, saves, checkout, authorized R2 download and access checks passed",
  );
  async function login(who) {
    await page.goto("/account");
    await page.fill("input[name=email]", who + "@example.test");
    await page.click('button:has-text("Email me a sign-in link")');
    await page.click('button:has-text("Confirm sign-in")');
    await page.waitForURL("**/account");
  }
  await login("buyer");
  await page.waitForSelector('a:has-text("Download")');
  assert.equal(await page.locator('a[href="/admin"]').count(), 0);
  await page.click('button:has-text("Sign out")');
  await page.waitForURL(base + "/");
  await login("owner");
  await page.click('a:has-text("Admin dashboard")');
  await page.waitForSelector("text=Gross sales");
  await page.click('a:has-text("Add product")');
  const slug = "test-" + Date.now();
  for (const [key, value] of Object.entries({
    title: "Temporary QA product",
    slug,
    price: "4.50",
    category: "Templates",
    format: "TXT",
    description: "A test",
    contents: "Text",
    alt: "Cover",
    creem: "demo_" + slug,
  }))
    await page.fill("#editor [name=" + key + "]", value);
  await page.setInputFiles("input[name=cover]", "public/downloads.webp");
  await page.setInputFiles("input[name=file]", {
    name: "test.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("testing"),
  });
  await page.check("input[name=published]");
  await page.click('button:has-text("Save product")');
  await page.waitForSelector("text=Changes saved");
  await page.goto("/products/" + slug);
  await page.waitForSelector("text=Temporary QA product");
  await page.goto("/admin?edit=" + slug);
  await page.uncheck("input[name=published]");
  await page.click('button:has-text("Save product")');
  await page.waitForSelector("text=Changes saved");
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 860 });
    await page.goto("/");
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Accounts, dashboard, upload, publish, unpublish and responsive pages passed",
  );
} finally {
  await browser.close();
}
