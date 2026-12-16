import { useId, type ReactNode } from "react";
import { logoSvg } from "../logo";

/** The Spacey logo as the app icon: the night tile with the three chevrons and the amber line. */
export function Logo({ size = 30, animated = false }: { size?: number; animated?: boolean }) {
  const id = useId();
  return <span className="logo" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: logoSvg({ animated, id }) }} />;
}

/**
 * Every moment Spacey makes you wait shows the logo moving: the chevrons drop into the line one by one.
 * A plain sentence beside it says what is happening.
 */
export function Loader({ size = 28, label }: { size?: number; label?: ReactNode }) {
  const id = useId();
  return (
    <span className="loader" role="status">
      <span className="loader-mark" aria-hidden="true" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: logoSvg({ animated: true, tile: false, id }) }} />
      {label !== undefined && <span className="loader-label">{label}</span>}
    </span>
  );
}
