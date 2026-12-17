// What keeps the graphics process busy while Spacey sits still on its results. Opens the shipped page in
// a real (visible) Edge window, scans, then measures the graphics process for 5 s at a time: as it is
// (twice), with the header logo paused, and with every animation paused. Keep the window in front:
// a covered window stops drawing and reads as zero.
//   node dev/gpu-idle.mjs      (production build served on 5191)
import { execSync } from "node:child_process";
import { chromium } from "playwright-core";

const tag = `--spacey-probe-${Date.now()}`;
const browser = await chromium.launch({ channel: "msedge", headless: false, args: [tag] });
const page = await browser.newPage({ viewport: { width: 1320, height: 820 } });
await page.goto(process.env.PAGE ?? "http://localhost:5191/?free=202");
await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
await page.click(".o-scan");
await page.waitForSelector('.o-seg[data-kind="group"]', { timeout: 20000 });
await page.waitForTimeout(5000);
await page.mouse.move(5, 300);

const probe = new URL("./proc-cpu.ps1", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const measure = (label) => {
  const out = execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${probe}" -Tag "${tag}"`, { encoding: "utf8" }).trim();
  console.log(`${label.padEnd(26)} graphics / page, % of one core: ${out}`);
};
measure("as it ships");
measure("as it ships, again");
await page.evaluate(() => document.documentElement.classList.add("sl-hold"));
await page.waitForTimeout(500);
measure("header logo paused");
await page.addStyleTag({ content: "*,*::before,*::after{animation-play-state:paused!important}" });
await page.waitForTimeout(500);
measure("every animation paused");
await browser.close();
