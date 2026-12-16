// Walks the new-look page (next.html) through a whole clean on the demo drive and saves a
// screenshot of each step at a desktop window size, so it can be checked without a big screen.
//   node dev/shots-next.mjs [width] [height]     (the dev server must be running on 5187)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "shots");
fs.mkdirSync(out, { recursive: true });
const width = Number(process.argv[2] ?? 1320);
const height = Number(process.argv[3] ?? 820);

const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const shot = async (name) => {
  await page.screenshot({ path: path.join(out, `${name}.png`) });
  console.log(name);
};

await page.goto("http://localhost:5187/next.html");
await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
await page.waitForTimeout(400);
await shot("1-start");

await page.click(".b-scan");
await page.waitForTimeout(1500);
await shot("2-scanning");
await page.waitForSelector(".b-grid .b-card", { timeout: 20000 });
await page.waitForTimeout(1200);
await shot("3-found");

// Pick two cards by tapping them.
const cards = page.locator(".b-card .b-card-main");
await cards.nth(0).click();
await cards.nth(2).click();
await page.waitForTimeout(700);
await shot("4-picked");

// Pull the marker left: it takes the safest things first.
await page.click(".b-dock-unpick");
await page.waitForTimeout(300);
const mark = await page.locator(".b-mark").boundingBox();
const y = mark.y + mark.height / 2;
await page.mouse.move(mark.x + mark.width / 2, y);
await page.mouse.down();
for (let i = 1; i <= 12; i++) await page.mouse.move(mark.x + mark.width / 2 - i * 22, y);
await page.waitForTimeout(150);
await shot("5-pulling");
await page.mouse.up();
await page.waitForTimeout(700);
await shot("6-pulled");

// Open a card to see inside it, on the second tier.
await page.click('.b-tab[data-tier="2"]');
await page.waitForTimeout(700);
await page.locator(".b-open").first().click();
await page.waitForTimeout(600);
await shot("7-inside");
await page.locator(".b-open").first().click();
await page.click('.b-tab[data-tier="1"]');
await page.waitForTimeout(500);

// Hold to free.
const hold = await page.locator(".b-hold").boundingBox();
await page.mouse.move(hold.x + hold.width / 2, hold.y + hold.height / 2);
await page.mouse.down();
await page.waitForTimeout(600);
await shot("8-holding");
await page.waitForTimeout(700);
await page.mouse.up();
await page.waitForTimeout(1600);
await shot("9-freeing");
await page.waitForSelector(".n-done", { timeout: 30000 });
await page.waitForTimeout(1400);
await shot("10-report");

console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
