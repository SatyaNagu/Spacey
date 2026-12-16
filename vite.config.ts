import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { logoSvg } from "./src/logo";

/** Puts the moving logo into index.html itself, so the opening screen shows before any script runs. */
function splash(): Plugin {
  return {
    name: "spacey-splash",
    transformIndexHtml: (html) => html.replace("<!--splash-logo-->", logoSvg({ animated: true, id: "splash" })),
  };
}

export default defineConfig({
  plugins: [react(), splash()],
  server: { port: 5187, strictPort: true },
});
