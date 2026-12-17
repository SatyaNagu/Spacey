import { memo, useEffect, useId, useRef, type ReactNode } from "react";
import { LOGO_LAYER_CSS, logoHtml } from "../logo";
import { playAtRate } from "../logoRate";

/** The logo's styles. index.html already carries them for the opening screen; this covers anywhere else. */
function useLogoStyles(): void {
  if (typeof document === "undefined" || document.getElementById("spacey-logo-css")) return;
  const style = document.createElement("style");
  style.id = "spacey-logo-css";
  style.textContent = LOGO_LAYER_CSS;
  document.head.append(style);
}

/**
 * The Spacey logo as the app icon: the night tile with the three chevrons dropping into the amber line.
 * Memoised, so the many re-renders during a scan never touch it and its loop never restarts.
 */
export const Logo = memo(function Logo({ size = 30, animated = true, fps }: { size?: number; animated?: boolean; fps?: number }) {
  useLogoStyles();
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  // With a frame rate, the loop steps at that rate instead of the screen's: far less drawing, all day.
  useEffect(() => (fps && animated && box.current ? playAtRate(box.current, fps) : undefined), [fps, animated]);
  return <span ref={box} className="logo" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: logoHtml({ id, still: !animated }) }} />;
});

/**
 * Every moment Spacey makes you wait shows the logo moving: the chevrons drop into the line one by one.
 * A plain sentence beside it says what is happening.
 */
export function Loader({ size = 28, label }: { size?: number; label?: ReactNode }) {
  useLogoStyles();
  const id = useId();
  return (
    <span className="loader" role="status">
      <span className="loader-mark" aria-hidden="true" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: logoHtml({ tile: false, id }) }} />
      {label !== undefined && <span className="loader-label">{label}</span>}
    </span>
  );
}
