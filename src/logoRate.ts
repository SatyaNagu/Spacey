// Plays a moving logo at a set frame rate instead of the screen's.
//
// A CSS animation keeps the whole window drawing at the screen's rate (165 times a second on a fast
// laptop screen) for as long as it runs, even through the still parts of the loop. A 32-pixel logo
// needs nothing like that. Here its animations are paused and moved on by a plain timer a set number
// of times a second; between steps, and through the still parts of each loop, nothing is drawn at all.
// It stops while the window is minimised or hidden (see logoPause.ts).

/** Takes over the logo's animations under `root`; returns what puts them back. */
export function playAtRate(root: Element, fps: number): () => void {
  const anims = root.getAnimations({ subtree: true });
  // Reduced motion, or a still logo: nothing moves, so there is nothing to drive.
  if (!anims.length) return () => {};
  for (const a of anims) a.pause();
  const start = performance.now();
  const step = 1000 / fps;
  let timer = 0;
  const tick = () => {
    if (!document.hidden && !document.documentElement.classList.contains("sl-hold")) {
      const t = performance.now() - start;
      for (const a of anims) a.currentTime = t;
    }
    timer = window.setTimeout(tick, step);
  };
  tick();
  return () => {
    window.clearTimeout(timer);
    for (const a of anims) a.play();
  };
}
