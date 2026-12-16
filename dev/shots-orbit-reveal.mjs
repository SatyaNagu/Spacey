// Freezes the Orbit page while the results are revealed behind the beam's last sweep.
//   node dev/shots-orbit-reveal.mjs     (dev server on 5187)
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
await page.goto(process.env.PAGE ?? "http://localhost:5187/orbit.html");
await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
await page.click(".o-scan");
await page.waitForFunction(() => document.querySelector(".o-beam-once"), null, { timeout: 20000, polling: 10 });
for (const t of [250, 600, 950]) {
  await page.evaluate((ms) => {
    for (const a of document.getAnimations()) {
      a.pause();
      if (["o-reveal", "o-sweep-once", "o-fade-out", "o-hub-in"].includes(a.animationName)) a.currentTime = ms;
    }
  }, t);
  await page.waitForTimeout(80);
  await page.screenshot({ path: path.join(out, `reveal-${t}.png`) });
  console.log(`reveal-${t}`);
}
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
