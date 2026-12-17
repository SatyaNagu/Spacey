// Spacey: the drive as an orbit. The app's page, and the browser demo of it.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/figtree";
import "@fontsource-variable/unbounded";
import "../styles.css";
import "../next/board.css";
import "./orbit.css";
import OrbitApp from "./OrbitApp";
import { hideSplash } from "../splash";
import { startLogoPause } from "../logoPause";
import { applyPalette } from "./palette";
import { checkGraphicsSoon } from "./graphics";

applyPalette();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <OrbitApp />
  </StrictMode>,
);

window.setTimeout(hideSplash, 7000);
startLogoPause();
checkGraphicsSoon();
