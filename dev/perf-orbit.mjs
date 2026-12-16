// Measures how hard the Orbit page works, the way a low-end PC would feel it: the processor is
// slowed down 4 times, then the page is used the way a person would (scan, point around the ring,
// zoom into tiers and back, tick things), then left alone. Prints main-thread CPU time and how
// smooth the frames were.
//   node dev/perf-orbit.mjs [label]      (dev server on 5187)
import { chromium } from "playwright-core";

const label = process.argv[2] ?? "run";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const cdp = await page.context().newCDPSession(page);
await cdp.send("Performance.enable");
const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));

await page.goto(process.env.PAGE ?? "http://localhost:5187/orbit.html");
await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
await page.click(".o-scan");
await page.waitForSelector('.o-seg[data-kind="group"]', { timeout: 20000 });
await page.waitForTimeout(3000);

await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.evaluate(() => {
  window.__frames = [];
  let last = performance.now();
  const loop = (t) => {
    if (window.__rec) window.__frames.push([t - last, window.__phase]);
    last = t;
    if (!window.__stop) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
});

const stage = await page.locator(".o-stage").boundingBox();
const cx = stage.x + stage.width / 2, cy = stage.y + stage.height / 2;
const R = Math.max(110, Math.min(stage.height / 2 - 30, stage.width / 2 - 215));
const sweep = async (r, steps) => {
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    await page.mouse.move(cx + r * Math.sin(a), cy - r * Math.cos(a));
    await page.waitForTimeout(16);
  }
};

const before = await metrics();
const phase = (n) => page.evaluate((x) => (window.__phase = x), n);
await page.evaluate(() => (window.__rec = true));
// Point around the ring, over every finding.
await phase("point");
await sweep(R * 0.69, 90);
// Zoom into two tiers and back, from the list.
for (const n of [0, 1]) {
  await page.mouse.move(10, 10);
  await phase("zoom");
  await page.locator(".o-tier").nth(n).click();
  await page.waitForTimeout(700);
  await phase("point");
  await sweep(R * 0.69, 40);
  await phase("zoom");
  await page.locator(".o-back").click();
  await page.waitForTimeout(700);
}
// Tick a few things.
await phase("zoom");
await page.locator(".o-tier").first().click();
await page.waitForTimeout(500);
await phase("tick");
await page.waitForTimeout(500);
for (const n of [0, 2, 4]) {
  await page.locator(".o-row .o-row-main").nth(n).click();
  await page.waitForTimeout(250);
}
await page.locator(".o-back").click();
await page.waitForTimeout(800);
await page.evaluate(() => {
  window.__rec = false;
  window.__stop = true;
});
const used = await metrics();
const frames = await page.evaluate(() => window.__frames);

// Then leave it alone for 6 seconds.
await page.mouse.move(5, 5);
await page.waitForTimeout(500);
const idle0 = await metrics();
await page.waitForTimeout(6000);
const idle1 = await metrics();

const byPhase = {};
for (const [f, ph] of frames) {
  byPhase[ph] ??= { n: 0, slow: 0 };
  byPhase[ph].n++;
  if (f > 50) byPhase[ph].slow++;
}
const flat = frames.map(([f]) => f);
const sorted = [...flat].sort((a, b) => a - b);
const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
const janky = flat.filter((f) => f > 50).length;
const busy = used.TaskDuration - before.TaskDuration;
const wall = flat.reduce((a, b) => a + b, 0) / 1000;
console.log(`[${label}] using it: ${busy.toFixed(2)} s of main-thread work in ${wall.toFixed(1)} s (${((busy / wall) * 100).toFixed(0)}% busy)`);
console.log(`[${label}]   script ${(used.ScriptDuration - before.ScriptDuration).toFixed(2)} s · style ${(used.RecalcStyleDuration - before.RecalcStyleDuration).toFixed(2)} s · layout ${(used.LayoutDuration - before.LayoutDuration).toFixed(2)} s`);
console.log(`[${label}]   frames: median ${pct(0.5).toFixed(0)} ms · 95% under ${pct(0.95).toFixed(0)} ms · ${janky} of ${frames.length} over 50 ms`);
console.log(`[${label}]   over 50 ms by action: ${Object.entries(byPhase).map(([k, v]) => `${k} ${v.slow}/${v.n}`).join(" · ")}`);
console.log(`[${label}] idle: ${(((idle1.TaskDuration - idle0.TaskDuration) / 6) * 100).toFixed(1)}% busy`);
await browser.close();
