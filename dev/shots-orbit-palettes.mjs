// Renders the same Orbit moment (results in, two findings ticked) in every palette.
//   node dev/shots-orbit-palettes.mjs     (dev server on 5187)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "shots");
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", headless: true });
const errors = [];
for (const key of ["current", "deep", "ocean", "signal", "rose", "aurora"]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => errors.push(`${key}: ${e}`));
  await page.goto(`http://localhost:5187/orbit.html?palette=${key}`);
  await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
  await page.click(".o-scan");
  await page.waitForSelector('.o-seg[data-kind="group"]', { timeout: 20000 });
  await page.waitForTimeout(2600);
  for (const id of ["1:Graphics card caches", "2:Coding libraries"]) await page.locator(`.o-seg[data-id="${id}"] path`).first().dispatchEvent("click");
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(out, `palette-${key}.png`) });
  console.log(key);
  await page.close();
}
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
