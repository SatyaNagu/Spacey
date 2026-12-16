// The logo's own clock.
//
// Left to itself, a looping animation makes the web view draw a new frame at the screen's refresh
// rate: 165 times a second on a fast laptop screen, all day, for a 30-pixel logo. So the logo keeps
// its own time instead: its moving layers are paused, and 30 times a second they are moved on to
// where they should be. Each step only shifts layers that were painted once. While the window is
// minimised or hidden, the clock simply stops, and the logo costs nothing at all.
//
// The opening screen is left alone: it plays at full speed for its few seconds.

const FPS = 30;
const starts = new WeakMap<Animation, number>();
let away = false;

function tick(): void {
  if (away || document.hidden) return;
  const now = performance.now();
  for (const a of document.getAnimations()) {
    if (!(a instanceof CSSAnimation) || !a.animationName.startsWith("sl-")) continue;
    const target = (a.effect as KeyframeEffect | null)?.target;
    if (!target || target.closest("#splash")) continue;
    let start = starts.get(a);
    if (start === undefined) {
      // A logo that just appeared: carry on from wherever it got to, on this clock.
      start = now - Number(a.currentTime ?? 0);
      starts.set(a, start);
      a.pause();
    }
    a.currentTime = now - start;
  }
}

export function startLogoClock(): void {
  window.setInterval(tick, 1000 / FPS);
  // The desktop window does not tell the page when it is minimised, so ask it, once a second.
  if ("__TAURI_INTERNALS__" in window) {
    void import("@tauri-apps/api/window").then(({ getCurrentWindow }) => {
      const win = getCurrentWindow();
      window.setInterval(() => {
        win.isMinimized().then(
          (minimised) => (away = minimised),
          () => (away = false),
        );
      }, 1000);
    });
  }
}
