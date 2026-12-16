// Freezes the Orbit page part-way through its moves (results arriving, zooming into a tier, the list
// sliding) and saves each moment, plus the lighter look slow PCs get.   node dev/shots-orbit-motion.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "shots");
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", headless: true });
const errors = [];
const open = async (query = "") => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`http://localhost:5187/orbit.html${query}`);
  await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
  return page;
};
// Pause every animation on the page at a moment in its run, and photograph it.
const freezeAt = async (page, ms, name) => {
  await page.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), ms);
  await page.waitForTimeout(80);
  await page.screenshot({ path: path.join(out, `motion-${name}.png`) });
  console.log(name);
  await page.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch { a.play(); } }));
};

const page = await open();
await page.click(".o-scan");
await page.waitForFunction(() => document.querySelector('.o-seg[data-kind="group"]'), null, { timeout: 20000, polling: 20 });
await freezeAt(page, 260, "1-results-arriving");
await page.waitForTimeout(800);
await page.locator(".o-tier").first().click();
await page.waitForTimeout(30);
await freezeAt(page, 200, "2-zooming-in");
await page.waitForTimeout(700);
await page.locator(".o-back").click();
await page.waitForTimeout(30);
await freezeAt(page, 200, "3-zooming-out");

const lite = await open("?lite=1");
await lite.click(".o-scan");
await lite.waitForSelector('.o-seg[data-kind="group"]', { timeout: 20000 });
await lite.waitForTimeout(1500);
await lite.locator(".o-tier").first().click();
await lite.waitForTimeout(900);
await lite.screenshot({ path: path.join(out, "motion-4-lite.png") });
console.log("4-lite");
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
