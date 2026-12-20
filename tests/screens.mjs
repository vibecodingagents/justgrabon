import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_PATH,
  args: ["--no-sandbox"],
});
for (const [width, height, name] of [
  [1440, 1120, "desktop"],
  [390, 1130, "mobile"],
]) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  page.on("pageerror", (e) => console.log(e.message));
  await page.goto("http://127.0.0.1:4321/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  console.log(
    await page.title(),
    await page
      .locator("img")
      .evaluateAll((imgs) => imgs.map((i) => i.naturalWidth)),
  );
  await page.screenshot({ path: "test-results/" + name + ".png" });
}
await browser.close();
