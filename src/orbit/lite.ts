// Spacey asks less of a slower PC, by itself.
//
// A PC with few processor threads or little memory gets the lighter look at once. Any other PC is
// watched for about a second after the opening screen goes: if frames come unevenly, it switches
// too. The lighter look drops the star field and soft glows, and turns the zooms between views
// into short fades. ?lite=1 or ?lite=0 in the address forces it either way.

import { SPLASH_GONE } from "../splash";

export function startLite(): void {
  const html = document.documentElement;
  const force = new URLSearchParams(location.search).get("lite");
  if (force === "1") {
    html.dataset.lite = "1";
    return;
  }
  if (force === "0") return;
  const nav = navigator as Navigator & { deviceMemory?: number };
  if ((nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4) {
    html.dataset.lite = "1";
    return;
  }
  window.addEventListener(
    SPLASH_GONE,
    () => {
      if (document.hidden) return;
      const gaps: number[] = [];
      let last = 0;
      const step = (t: number) => {
        if (last) gaps.push(t - last);
        last = t;
        if (gaps.length < 60) requestAnimationFrame(step);
        else if (gaps.filter((g) => g > 34).length > 12) html.dataset.lite = "1";
      };
      requestAnimationFrame(step);
    },
    { once: true },
  );
}
