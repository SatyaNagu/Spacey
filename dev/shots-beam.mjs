// The radar beam mid-scan, close up.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "shots");
const name = process.argv[2] ?? "beam";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1320, height: 820 }, deviceScaleFactor: 1.25 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto("http://localhost:5187/?lite=0&scan=14");
await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
await page.click(".o-scan");
await page.waitForTimeout(2000);
// stop every animation at one moment, so the frame is the same each time
await page.evaluate(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 1700; }));
const stage = await page.locator(".o-stage").boundingBox();
await page.screenshot({ path: path.join(out, `${name}.png`), clip: { x: stage.x + stage.width / 2 - 330, y: stage.y + 40, width: 660, height: 640 } });
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
