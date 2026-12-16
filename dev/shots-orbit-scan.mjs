// Pauses the Orbit page mid-scan and mid-sort and saves both moments.   node dev/shots-orbit-scan.mjs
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
await page.goto("http://localhost:5187/orbit.html");
await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
const hold = async (name) => {
  await page.evaluate(() => document.getAnimations().forEach((a) => a.pause()));
  await page.waitForTimeout(60);
  await page.screenshot({ path: path.join(out, `scan-${name}.png`) });
  console.log(name);
  await page.evaluate(() => document.getAnimations().forEach((a) => a.play()));
};
await page.click(".o-scan");
await page.waitForTimeout(1500);
await hold("1-scanning");
await page.waitForFunction(() => document.querySelector(".o-sortarc"), null, { timeout: 20000, polling: 30 });
await page.waitForTimeout(250);
await hold("2-sorting");
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
