// How smoothly the radar plays: frames shown and dropped, tiles re-rasterized and main-thread paints,
// while Spacey scans and while the results are revealed. A real (visible) Edge window, so the counts
// come from the real graphics path.
//   node dev/perf-scan-frames.mjs [label]        (dev server on 5187, or PAGE=...)
//   THROTTLE=4   slow the page's processor 4 times, like a low-end PC
//   GPU=off      no graphics card: everything composited by the processor, like a PC whose GPU is blocked
//   HIDE=".o-beam"   hide something, to see what it costs
//   LITE=1       force the lighter look
import fs from "node:fs";
import { chromium } from "playwright-core";

const label = process.argv[2] ?? "run";
const args = process.env.GPU === "off" ? ["--disable-gpu", "--disable-gpu-compositing"] : [];
const browser = await chromium.launch({ channel: "msedge", headless: false, args });
const page = await browser.newPage({ viewport: { width: 1320, height: 820 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send("Performance.enable");
const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
const base = process.env.PAGE ?? "http://localhost:5187/";
await page.goto(`${base}${base.includes("?") ? "&" : "?"}scan=14`);
await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
if (process.env.THROTTLE) await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.THROTTLE) });
if (process.env.HIDE) await page.addStyleTag({ content: `${process.env.HIDE} { visibility: hidden !important; animation: none !important; }` });
await page.click(".o-scan");
await page.waitForTimeout(1200);

const cats = ["cc", "benchmark", "viz", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.frame", "devtools.timeline"];
const window_ = async (name, run) => {
  const file = `dev/shots/trace-${name}.json`;
  const m0 = await metrics();
  const t0 = Date.now();
  await browser.startTracing(page, { path: file, categories: cats });
  await run();
  await browser.stopTracing();
  const m1 = await metrics();
  const secs = (Date.now() - t0) / 1000;
  const ev = JSON.parse(fs.readFileSync(file, "utf8")).traceEvents;
  fs.unlinkSync(file);
  const states = {};
  for (const e of ev) if (e.name === "PipelineReporter" && e.ph === "b") {
    const st = e.args?.frame_reporter?.state ?? "?";
    states[st] = (states[st] ?? 0) + 1;
  }
  const shown = (states.STATE_PRESENTED_ALL ?? 0) + (states.STATE_PRESENTED_PARTIAL ?? 0);
  const dropped = states.STATE_DROPPED ?? 0;
  const raster = ev.filter((e) => e.name === "RasterTask").length;
  const paints = ev.filter((e) => e.name === "Paint" && e.ph === "X").length;
  const busy = ((m1.TaskDuration - m0.TaskDuration) / secs) * 100;
  console.log(`[${label}] ${name.padEnd(7)} ${(shown / secs).toFixed(0)} frames/s shown, ${dropped} dropped (${((dropped / Math.max(1, shown + dropped)) * 100).toFixed(1)}%) · ${(raster / secs).toFixed(0)} tile rasters/s · ${(paints / secs).toFixed(0)} paints/s · main thread ${busy.toFixed(0)}% busy`);
};
await window_("scan", () => page.waitForTimeout(4000));
await page.waitForFunction(() => /SORTING/i.test(document.querySelector(".o-hub")?.textContent ?? ""), null, { timeout: 90000, polling: 50 });
await window_("reveal", async () => {
  await page.waitForSelector('.o-layer[data-dir="reveal"]', { state: "attached", timeout: 60000 });
  await page.waitForTimeout(1400);
});
await browser.close();
