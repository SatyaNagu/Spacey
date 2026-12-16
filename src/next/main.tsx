// The redesigned Spacey, as a page beside the app: same engine, same demo drive, new screen.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/figtree";
import "@fontsource-variable/unbounded";
import "../styles.css";
import "./board.css";
import NextApp from "./NextApp";
import { hideSplash } from "../splash";
import { startLogoPause } from "../logoPause";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <NextApp />
  </StrictMode>,
);

window.setTimeout(hideSplash, 7000);
startLogoPause();
