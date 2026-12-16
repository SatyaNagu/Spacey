// The opening screen lives in index.html, so the moving logo shows the instant the window opens,
// before any script has loaded. Once the app is ready it fades out, but only after the chevrons have
// dropped into the line and come back at least twice, and always at the end of a whole loop, with all
// three back in place. So every time Spacey opens, the animation is seen in full, two times or more.

import { CHEVRON_DELAY_MS, LOOP_MS } from "./logo";

const LOOPS = 2;
/** The last chevron starts this much later, so a loop is only whole once it is back in place too. */
const LAST = CHEVRON_DELAY_MS[CHEVRON_DELAY_MS.length - 1];

/** Sent on the window once the opening screen has gone, so nothing plays unseen beneath it. */
export const SPLASH_GONE = "spacey:splash-gone";
export const splashShowing = () => document.getElementById("splash") !== null;

export function hideSplash(): void {
  const el = document.getElementById("splash");
  if (!el || el.dataset.leaving) return;
  el.dataset.leaving = "1";

  const leave = () => {
    el.classList.add("out");
    window.setTimeout(() => {
      el.remove();
      window.dispatchEvent(new Event(SPLASH_GONE));
    }, 500);
  };
  const anims = el.getAnimations({ subtree: true });
  // The top chevron's own clock: how long the animation has played on screen.
  const clock = el.querySelector(".sl-c1")?.getAnimations()[0]?.currentTime;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof clock !== "number") {
    window.setTimeout(leave, Math.max(0, (anims.length ? LOOPS * LOOP_MS + LAST : 500) - performance.now()));
    return;
  }
  // The next moment all three chevrons are back in place, after at least LOOPS loops.
  const whole = Math.max(LOOPS, Math.ceil((clock - LAST) / LOOP_MS)) * LOOP_MS + LAST;
  window.setTimeout(() => {
    // Stop every piece on exactly that moment, so the logo stays whole while it fades.
    for (const a of anims) {
      a.pause();
      a.currentTime = whole;
    }
    leave();
  }, whole - clock);
}
