// Writes the logo files from src/logo.ts, the one place the logo is drawn.
//   node --experimental-strip-types logos/make.mjs      (npm run logos also makes the GIF)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { logoSvg } from "../src/logo.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text + "\n");
  console.log(path.relative(root, file));
};

write(path.join(here, "spacey.svg"), logoSvg({ size: 512 }));
write(path.join(here, "animated", "spacey.svg"), logoSvg({ animated: true, size: 512 }));
// The favicon, and the picture the app icons are made from (npx tauri icon public/spacey.svg).
write(path.join(root, "public", "spacey.svg"), logoSvg({ size: 256 }));
