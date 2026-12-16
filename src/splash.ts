// The opening screen lives in index.html, so the moving logo shows the instant the window opens,
// before any script has loaded. Once the app is ready it fades out, but never before the three
// chevrons have all landed once, so the animation is seen every time Spacey opens.

const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const SHOW_AT_LEAST_MS = reduced ? 500 : 2300;

export function hideSplash(): void {
  const el = document.getElementById("splash");
  if (!el || el.dataset.leaving) return;
  el.dataset.leaving = "1";
  const wait = Math.max(0, SHOW_AT_LEAST_MS - performance.now());
  window.setTimeout(() => {
    el.classList.add("out");
    window.setTimeout(() => el.remove(), 500);
  }, wait);
}
