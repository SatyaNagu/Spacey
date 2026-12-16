import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { LOGO_LAYER_CSS, logoHtml } from "./src/logo";

/** Puts the moving logo and its styles into index.html itself, so the opening screen shows before any script runs. */
function splash(): Plugin {
  return {
    name: "spacey-splash",
    transformIndexHtml: (html) =>
      html
        .replace("<!--logo-css-->", `<style id="spacey-logo-css">${LOGO_LAYER_CSS}</style>`)
        .replace("<!--splash-logo-->", logoHtml({ id: "splash" })),
  };
}

export default defineConfig({
  plugins: [react(), splash()],
  server: { port: 5187, strictPort: true },
});
