import { memo, useId, type ReactNode } from "react";
import { LOGO_LAYER_CSS, logoHtml } from "../logo";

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
export const Logo = memo(function Logo({ size = 30, animated = true }: { size?: number; animated?: boolean }) {
  useLogoStyles();
  const id = useId();
  return <span className="logo" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: logoHtml({ id, still: !animated }) }} />;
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
