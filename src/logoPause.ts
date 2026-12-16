// The logo rests while nobody can see it.
//
// The logo's moving layers are slid and faded by the graphics card, which is the cheapest way to
// keep it looping (stepping it from a script instead was measured, and cost more). But the desktop
// web view keeps drawing frames even while the window is minimised, so then the logo is paused
// outright, and the app costs next to nothing. It carries on from where it was when the window returns.

export function startLogoPause(): void {
  let minimised = false;
  const apply = () => document.documentElement.classList.toggle("sl-hold", minimised || document.hidden);
  document.addEventListener("visibilitychange", apply);
  // The desktop window does not tell the page when it is minimised, so ask it, once a second.
  if ("__TAURI_INTERNALS__" in window) {
    void import("@tauri-apps/api/window").then(({ getCurrentWindow }) => {
      const win = getCurrentWindow();
      window.setInterval(() => {
        win.isMinimized().then(
          (m) => {
            if (m !== minimised) {
              minimised = m;
              apply();
            }
          },
          () => {},
        );
      }, 1000);
    });
  }
}
