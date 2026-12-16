import { Fragment } from "react";
import { VERSION, parts } from "../version";

/** A tier chevron, the logo's own shape. Its colour comes from the tier it stands for. */
export function Chevron({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 12 8" aria-hidden focusable="false">
      <path d="M1.8 1.8 L6 5.6 L10.2 1.8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The version, in the bottom-left corner, made from what Spacey does.
 *
 * It reads plainly: 0.1.0. Each number carries one of the three tier chevrons from the logo, and
 * they all stand on the amber free-space line. Point at it and the chevrons drop into the line one by
 * one, the way Spacey frees space: the line flashes as each lands and stretches as the name arrives,
 * so it reads "Spacey 0.1.0". An update is announced by its own note, once.
 */
export function VersionMark() {
  const nums = parts(VERSION);
  return (
    <div className="vmark" role="note" aria-label={`Spacey version ${VERSION}`}>
      <span className="vmark-row" aria-hidden>
        <span className="vmark-name">
          <span>Spacey&nbsp;</span>
        </span>
        {nums.map((n, i) => (
          <Fragment key={i}>
            {i > 0 && <span className="vmark-dot">.</span>}
            <span className="vmark-n" data-tier={i + 1} style={{ ["--i" as string]: i }}>
              <Chevron className="vmark-chev" />
              <b>{n}</b>
            </span>
          </Fragment>
        ))}
      </span>
      <span className="vmark-line" aria-hidden />
    </div>
  );
}
