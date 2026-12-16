import { Fragment } from "react";
import { VERSION, parts } from "../version";

/**
 * The version, in the bottom-left corner, made from picking tiers.
 *
 * Just the three numbers, each on a small tile in its tier's colour, like the numbered tiers in the
 * list. Point at it and "Spacey version" appears above them while the tiles get picked one by one,
 * turning the amber that picked things turn in Spacey. An update is announced by its own note, once.
 */
export function VersionMark() {
  const nums = parts(VERSION);
  return (
    <div className="vmark" role="note" tabIndex={0} aria-label={`Spacey version ${VERSION}`}>
      <span className="vmark-cap" aria-hidden>
        Spacey version
      </span>
      <span className="vtiles" aria-hidden>
        {nums.map((n, i) => (
          <Fragment key={i}>
            {i > 0 && <i>.</i>}
            <span className="vtile" data-tier={i + 1} style={{ ["--i" as string]: i }}>
              <b>{n}</b>
            </span>
          </Fragment>
        ))}
      </span>
    </div>
  );
}
