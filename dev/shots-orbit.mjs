// Walks the Orbit page (orbit.html) through a whole clean on the demo drive and saves a screenshot
// of each step at a desktop window size.   node dev/shots-orbit.mjs   (dev server on 5187)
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
  await page.screenshot({ path: path.join(out, `orbit-${name}.png`) });
  console.log(name);
};
const seg = (id) => page.locator(`.o-seg[data-id="${id}"] path`).first();

await page.goto("http://localhost:5187/orbit.html");
await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
await page.waitForTimeout(400);
await shot("1-start");

await page.click(".o-scan");
await page.waitForTimeout(1600);
await shot("2-scanning");
await page.waitForSelector('.o-seg[data-kind="group"]', { timeout: 20000 });
await page.waitForTimeout(2600);
await shot("3-found");

// Point at the biggest finding: the centre tells what it is.
await seg("1:Graphics card caches").dispatchEvent("mouseover");
await page.waitForTimeout(400);
await shot("4-pointing");
await seg("1:Graphics card caches").dispatchEvent("mouseout");

// Pull two findings out of orbit, and one single thing from a third.
await seg("1:Graphics card caches").dispatchEvent("click");
await seg("2:Coding libraries").dispatchEvent("click");
await page.waitForTimeout(700);
await shot("5-pulled");

// Sweep the amber hand round: it takes the safest things first.
await page.click(".o-link");
await page.waitForTimeout(400);
const stage = await page.locator(".o-stage").boundingBox();
const knob = await page.locator(".o-knob").boundingBox();
const cx = stage.x + stage.width / 2, cy = stage.y + stage.height / 2;
const kx = knob.x + knob.width / 2, ky = knob.y + knob.height / 2;
const r = Math.hypot(kx - cx, ky - cy);
let a = Math.atan2(kx - cx, -(ky - cy));
await page.mouse.move(kx, ky);
await page.mouse.down();
for (let i = 0; i < 24; i++) {
  a += 0.05;
  await page.mouse.move(cx + r * Math.sin(a), cy - r * Math.cos(a));
}
await page.waitForTimeout(120);
await shot("6-sweeping");
await page.mouse.up();
await page.waitForTimeout(600);

// Zoom into "small cost": its findings fill the whole ring.
await page.locator('.o-block[data-key="2"] path').first().dispatchEvent("click");
await page.waitForTimeout(800);
await shot("7-zoomed");
await page.keyboard.press("Escape");
await page.waitForTimeout(600);

// Hold to free.
const hold = await page.locator(".o-hold").boundingBox();
await page.mouse.move(hold.x + hold.width / 2, hold.y + hold.height / 2);
await page.mouse.down();
await page.waitForTimeout(1300);
await page.mouse.up();
await page.waitForTimeout(1500);
await shot("8-freeing");
await page.waitForSelector(".n-done", { timeout: 30000 });
await page.waitForTimeout(1500);
await shot("9-report");

console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
