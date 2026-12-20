import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_PATH,
});
const site = "http://127.0.0.1:4321";
try {
  const page = await browser.newPage({
    baseURL: site,
    viewport: { width: 1320, height: 880 },
    deviceScaleFactor: 1,
  });
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => console.log(e.message));
  const email = "sample-" + Date.now() + "@example.test";
  for (const route of ["signup", "login"]) {
    await page.goto("/" + route);
    await page.waitForSelector("input[name=email]");
    for (const [width, height] of [
      [1320, 880],
      [390, 850],
      [320, 800],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images).map((i) => i.decode()));
      });
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (route === "signup") {
        const field = page.getByLabel("Full name");
        for (const value of [
          "Aarav Kumar",
          "maya",
          "Zoë O’Neill",
          "Xiao-Li",
          "ಅನಿತಾ",
          "आरव",
          "김민지",
          "  Lee  ",
        ]) {
          await field.fill(value);
          assert.equal(
            await field.evaluate((input) => input.checkValidity()),
            true,
            "Rejected a valid name at width " + width,
          );
        }
        for (const value of ["   ", "", "\u00a0"]) {
          await field.fill(value);
          assert.equal(
            await field.evaluate((input) => input.checkValidity()),
            false,
          );
        }
        await field.fill("");
      }
      if (width !== 320)
        await page.screenshot({
          path:
            "test-results/justgrabon-" +
            route +
            (width === 390 ? "-mobile" : "") +
            ".png",
          fullPage: true,
        });
    }
  }
  await page.locator(".switch a").click();
  await page.waitForURL("**/signup");
  await page.fill("input[name=name]", "Aarav Kumar");
  await page.fill("input[name=email]", email);
  await page.locator('button:has-text("Create account")').click();
  await page.waitForSelector('button:has-text("Confirm account")');
  const code = await page.locator("#token").inputValue();
  await page.click('button:has-text("Confirm account")');
  await page.waitForURL("**/account");
  await page.waitForSelector('h3:text("Aarav Kumar")');
  const replay = await page.request.post("/api/auth", {
    form: { action: "verify", token: code },
    headers: { origin: site },
    maxRedirects: 0,
  });
  assert.match(replay.headers().location, /expired/);
  await page.click('button:has-text("Sign out")');
  await page.waitForURL(site + "/");
  await page.goto("/account");
  await page.waitForURL("**/login");
  await page.fill("input[name=email]", email);
  await page.click("form button");
  await page.click('button:has-text("Confirm sign-in")');
  await page.waitForURL("**/account");
  await page.waitForSelector('h3:text("Aarav Kumar")');
  console.log(
    "Sign up, single-use verification, sign out, library redirect, sign in and profile retention passed",
  );
} finally {
  await browser.close();
}
