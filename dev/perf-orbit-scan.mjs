// How hard the Orbit page works while it scans, as a low-end PC (processor slowed 4 times).
//   node dev/perf-orbit-scan.mjs     (dev server on 5187)
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const cdp = await page.context().newCDPSession(page);
await cdp.send("Performance.enable");
const m = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
await page.goto(process.env.PAGE ?? "http://localhost:5187/orbit.html");
await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.click(".o-scan");
if (process.env.HIDE) await page.addStyleTag({ content: `${process.env.HIDE} { display: none !important; }` });
const a = await m();
const t0 = Date.now();
await page.waitForSelector(".o-sortarc", { state: "attached", timeout: 60000 });
const b = await m();
const t1 = Date.now();
console.log(`scanning: ${(((b.TaskDuration - a.TaskDuration) / ((t1 - t0) / 1000)) * 100).toFixed(0)}% of the main thread busy over ${((t1 - t0) / 1000).toFixed(1)} s (script ${(b.ScriptDuration - a.ScriptDuration).toFixed(2)} s, style ${(b.RecalcStyleDuration - a.RecalcStyleDuration).toFixed(2)} s, layout ${(b.LayoutDuration - a.LayoutDuration).toFixed(2)} s)`);
await browser.close();
