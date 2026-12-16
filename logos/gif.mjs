// Turns every moving logo into a looping GIF: plays it in Edge, steps through each frame, and
// stitches the frames with ffmpeg. Edge is already installed, so nothing else is downloaded.
//
//   node logos/gif.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));
const folders = [path.join(here, "animated"), path.join(here, "earlier", "animated")];
const FPS = 25;
const SECONDS = 4; // every logo loops in this time, so each GIF is exactly one loop

const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });

for (const dir of folders.filter((d) => fs.existsSync(d))) {
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".svg"))) {
    const name = file.replace(".svg", "");
    const svg = fs.readFileSync(path.join(dir, file), "utf8");
    await page.setContent(`<html><body style="margin:0;background:#0d0b12">${svg}</body></html>`);
    // Stop the clock, then set it frame by frame, so every GIF is exact and loops without a jump.
    await page.evaluate(() => document.getAnimations().forEach((a) => a.pause()));
    const frames = fs.mkdtempSync(path.join(os.tmpdir(), `spacey-${name}-`));
    for (let i = 0; i < FPS * SECONDS; i++) {
      await page.evaluate((t) => document.getAnimations().forEach((a) => (a.currentTime = t)), (i * 1000) / FPS);
      await page.screenshot({ path: path.join(frames, `f${String(i).padStart(3, "0")}.png`), clip: { x: 0, y: 0, width: 512, height: 512 } });
    }
    const gif = path.join(dir, `${name}.gif`);
    const r = spawnSync(
      "ffmpeg",
      ["-v", "error", "-y", "-framerate", String(FPS), "-i", path.join(frames, "f%03d.png"),
        "-vf", "scale=400:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle",
        "-loop", "0", gif],
      { stdio: "inherit" },
    );
    fs.rmSync(frames, { recursive: true, force: true });
    console.log(path.relative(here, gif), r.status === 0 ? `${(fs.statSync(gif).size / 1024).toFixed(0)} KB` : "ffmpeg failed");
  }
}
await browser.close();
