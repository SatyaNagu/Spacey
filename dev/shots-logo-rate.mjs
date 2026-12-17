// The header logo still moving at its set frame rate: a strip of frames 120 ms apart over one loop.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "shots");
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 900, height: 600 }, deviceScaleFactor: 3 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(process.env.PAGE ?? "http://localhost:5191/");
await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
const logo = page.locator(".o-head .logo, header .logo").first();
const box = await logo.boundingBox();
const frames = [];
for (let i = 0; i < 30; i++) {
  frames.push(await page.screenshot({ clip: box }));
  await page.waitForTimeout(120);
}
const distinct = new Set(frames.map((b) => b.toString("base64"))).size;
const paused = await page.evaluate(() => document.querySelector(".logo").getAnimations({ subtree: true }).map((a) => a.playState).join(","));
console.log(`distinct frames: ${distinct} of 30 · animation states: ${paused}`);
// a strip of the first 15 frames side by side
await page.setContent(`<body style="margin:0;background:#120c1a;display:flex;gap:6px;padding:6px">${frames.slice(0, 15).map((b) => `<img src="data:image/png;base64,${b.toString("base64")}" style="width:72px">`).join("")}</body>`);
await page.screenshot({ path: path.join(out, "logo-rate-strip.png"), fullPage: true });
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
