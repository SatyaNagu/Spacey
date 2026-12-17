// Which elements the page repaints during the scan: Paint events from a trace, grouped by element.
import fs from "node:fs";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "msedge", headless: false });
const page = await browser.newPage({ viewport: { width: 1320, height: 820 } });
const cdp = await page.context().newCDPSession(page);
await page.goto("http://localhost:5187/?lite=0&scan=14");
await page.waitForSelector("#splash", { state: "detached", timeout: 20000 });
await page.click(".o-scan");
await page.waitForTimeout(1500);
await browser.startTracing(page, { path: "dev/shots/trace-p.json", categories: ["devtools.timeline", "disabled-by-default-devtools.timeline"] });
await page.waitForTimeout(2000);
await browser.stopTracing();
const ev = JSON.parse(fs.readFileSync("dev/shots/trace-p.json", "utf8")).traceEvents;
fs.unlinkSync("dev/shots/trace-p.json");
const by = new Map();
for (const e of ev) {
  if (e.name !== "Paint") continue;
  const d = e.args?.data ?? {};
  const k = `${d.nodeId ?? "?"}|${(d.clip ?? []).map((n) => Math.round(n)).join(",")}`;
  by.set(k, (by.get(k) ?? 0) + 1);
}
await cdp.send("DOM.getDocument", { depth: -1 });
const rows = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
for (const [k, n] of rows) {
  const [id, clip] = k.split("|");
  let desc = "?";
  if (id !== "?") {
    try {
      const { nodeIds } = await cdp.send("DOM.pushNodesByBackendIdsToFrontend", { backendNodeIds: [Number(id)] });
      const { outerHTML } = await cdp.send("DOM.getOuterHTML", { nodeId: nodeIds[0] });
      desc = outerHTML.slice(0, 110).replace(/\s+/g, " ");
    } catch (err) {
      desc = `(node ${id})`;
    }
  }
  console.log(`${String(n).padStart(4)} paints in 2 s · clip ${clip} · ${desc}`);
}
await browser.close();
