// The legend: after a scan with two things ticked, then pointing at two of its keys.
//   node dev/shots-orbit-legend.mjs     (dev server on 5187)
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "shots");
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto("http://localhost:5187/");
await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
await page.screenshot({ path: path.join(out, "legend-0-before.png") });
await page.click(".o-scan");
await page.waitForSelector('.o-seg[data-kind="group"]', { timeout: 20000 });
await page.waitForTimeout(2800);
for (const id of ["1:Graphics card caches", "2:Coding libraries"]) await page.locator(`.o-seg[data-id="${id}"] path`).first().dispatchEvent("click");
await page.mouse.move(10, 300);
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(out, "legend-1-ticked.png") });
await page.locator(".o-key", { hasText: "Kept" }).hover();
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(out, "legend-2-kept.png") });
await page.locator(".o-key", { hasText: "Small cost" }).hover();
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(out, "legend-3-small-cost.png") });
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
