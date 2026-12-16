// Saves each UI concept in design/concepts.html as its own 1440x900 picture in dev/shots/.
//   node dev/shots-concepts.mjs      (the dev server must be running on 5187)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "shots");
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto("http://localhost:5187/design/concepts.html");
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(600);
for (const id of ["c1", "c2", "c3", "c4", "c5"]) {
  await page.locator(`#${id}`).screenshot({ path: path.join(out, `concept-${id.slice(1)}.png`) });
  console.log(`concept-${id.slice(1)}`);
}
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
