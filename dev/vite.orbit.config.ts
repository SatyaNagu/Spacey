// Builds the app page (Orbit) the way the app ships (production React), for measuring real CPU use.
//   npx vite build --config dev/vite.orbit.config.ts  then  npx vite preview --config dev/vite.orbit.config.ts
import { defineConfig, mergeConfig } from "vite";
import base from "../vite.config";

export default mergeConfig(
  base,
  defineConfig({
    root: ".",
    build: { outDir: "dev/orbit-build", emptyOutDir: true, rollupOptions: { input: { main: "index.html" } } },
    preview: { port: 5191, strictPort: true },
  }),
);
