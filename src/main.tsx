import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/figtree";
import "@fontsource-variable/unbounded";
import "./styles.css";
import App from "./App";
import { hideSplash } from "./splash";
import { startLogoClock } from "./logoClock";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// If the drives never arrive, the opening screen still steps aside so the app can say what went wrong.
window.setTimeout(hideSplash, 7000);

// The logo keeps its own pace: 30 steps a second, and none while the window is minimised.
startLogoClock();
