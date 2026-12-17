// The panel in short and small windows: before a scan, after it, with things ticked, and in a tier.
//   node dev/shots-orbit-short.mjs     (dev server on 5187)
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "shots");
const browser = await chromium.launch({ channel: "msedge", headless: true });
const errors = [];
const overlap = (page) =>
  page.evaluate(() => {
    const hold = document.querySelector(".o-hold")?.getBoundingClientRect();
    const type = document.querySelector(".o-type")?.getBoundingClientRect();
    const panel = document.querySelector(".o-panel")?.getBoundingClientRect();
    return { typeUnderHold: !!(hold && type && type.bottom > hold.top + 1), holdOutside: !!(hold && panel && hold.bottom > panel.bottom + 1) };
  });
for (const [vw, vh] of [[1100, 720], [1280, 720], [1024, 640]]) {
  const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => errors.push(`${vw}x${vh}: ${e}`));
  await page.goto("http://localhost:5187/?free=250");
  await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
  const r0 = await overlap(page);
  await page.click(".o-scan");
  await page.waitForSelector('.o-seg[data-kind="group"]', { timeout: 20000 });
  await page.waitForTimeout(2600);
  for (const id of ["1:Graphics card caches", "2:Coding libraries", "3:Docker (a coding tool)"]) await page.locator(`.o-seg[data-id="${id}"] path`).first().dispatchEvent("click").catch(() => {});
  await page.mouse.move(5, 300);
  await page.waitForTimeout(600);
  const r1 = await overlap(page);
  await page.screenshot({ path: path.join(out, `short-${vw}x${vh}-ticked.png`) });
  await page.locator(".o-tier").first().click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(out, `short-${vw}x${vh}-tier.png`) });
  console.log(`${vw}x${vh}`, JSON.stringify({ before: r0, ticked: r1 }));
  await page.close();
}
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
