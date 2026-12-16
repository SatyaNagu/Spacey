// Walks choosing what to delete on the Orbit page: tiers, findings, single items, then hold to delete.
//   node dev/shots-orbit-choose.mjs   (dev server on 5187)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "shots");
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const shot = async (name) => {
  await page.screenshot({ path: path.join(out, `choose-${name}.png`) });
  console.log(name);
};

await page.goto("http://localhost:5187/orbit.html");
await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
await page.click(".o-scan");
await page.waitForSelector('.o-seg[data-kind="group"]', { timeout: 20000 });
await page.waitForTimeout(2600);
await shot("1-tiers");

// Open "Safe to delete": the ring zooms in and the list shows every finding with a tick box.
await page.locator(".o-tier").first().click();
await page.waitForTimeout(800);
await shot("2-tier-open");

// Tick two findings, open a third and tick single things inside it.
const rows = page.locator(".o-row");
await rows.nth(0).locator(".o-row-main").click();
await rows.nth(2).locator(".o-row-main").click();
await rows.nth(1).locator(".o-more").click();
await page.waitForTimeout(300);
const items = rows.nth(1).locator(".o-item");
await items.nth(0).click();
await items.nth(1).click();
await items.nth(3).hover();
await page.waitForTimeout(600);
await shot("3-ticked");

// Back to all tiers: the ticked list shows everything chosen.
await page.click(".o-back");
await page.waitForTimeout(800);
await shot("4-summary");

// Hold to delete.
const hold = await page.locator(".o-hold").boundingBox();
await page.mouse.move(hold.x + hold.width / 2, hold.y + hold.height / 2);
await page.mouse.down();
await page.waitForTimeout(1300);
await page.mouse.up();
await page.waitForSelector(".n-done", { timeout: 30000 });
await page.waitForTimeout(1400);
await shot("5-report");

console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
