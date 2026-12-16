import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import pkg from "./package.json" with { type: "json" };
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
  // package.json holds the one version number: the app shows it and the installer is stamped with it.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { port: 5187, strictPort: true },
});
