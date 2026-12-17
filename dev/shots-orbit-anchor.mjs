// The ring before and after a scan, with the demo drive and a roomier one: findings should start at the top right.
//   node dev/shots-orbit-anchor.mjs     (dev server on 5187)
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "shots");
const browser = await chromium.launch({ channel: "msedge", headless: true });
const errors = [];
for (const [name, q, vw, vh] of [["demo", "", 1440, 900], ["roomy", "?free=250", 1440, 900], ["small", "?free=250", 1100, 720]]) {
  const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => errors.push(`${name}: ${e}`));
  await page.goto(`http://localhost:5187/${q}`);
  await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(out, `anchor-${name}-0-before.png`) });
  await page.click(".o-scan");
  await page.waitForSelector('.o-seg[data-kind="group"]', { timeout: 20000 });
  await page.waitForTimeout(2800);
  await page.mouse.move(5, 300);
  await page.screenshot({ path: path.join(out, `anchor-${name}-1-results.png`) });
  // drag the hand a little way round, to check it still follows the pointer
  const knob = await page.locator(".o-knob").boundingBox();
  if (knob) {
    const sx = knob.x + knob.width / 2, sy = knob.y + knob.height / 2;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(sx + 220, sy + 160, { steps: 8 });
    await page.mouse.up();
    await page.mouse.move(5, 300);
    await page.waitForTimeout(700);
    const ticked = await page.locator(".o-hold, .o-panel").first().textContent();
    console.log(name, "after drag:", (ticked.match(/Hold to delete [\d.]+ \w+/) || ["no hold label"])[0]);
    await page.screenshot({ path: path.join(out, `anchor-${name}-2-dragged.png`) });
  }
  await page.close();
}
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
