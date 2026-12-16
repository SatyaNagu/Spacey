import { Fragment, useEffect, useState } from "react";
import { VERSION, acknowledgeUpdate, parts, pendingUpdate } from "../version";
import { SPLASH_GONE, splashShowing } from "../splash";

/**
 * Said once after an update, on the main screen.
 *
 * The version is three numbered tiles, so an update is Spacey doing what it does: the tile for the
 * number that changed turns over to its new number and gets picked, in amber. The note says in plain
 * words what the update brought, and stays until it is acknowledged.
 * It rises out of the version mark in the corner, with a line down to it.
 */
export function UpdateNote() {
  const [update] = useState(pendingUpdate);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);

  // Show it only once someone is looking, and the opening screen has stepped aside.
  useEffect(() => {
    if (!update) return;
    const look = () => {
      if (document.visibilityState === "visible" && !splashShowing()) setOpen(true);
    };
    look();
    document.addEventListener("visibilitychange", look);
    window.addEventListener(SPLASH_GONE, look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener(SPLASH_GONE, look);
    };
  }, [update]);

  const dismiss = () => {
    if (closing) return;
    acknowledgeUpdate();
    setClosing(true);
    window.setTimeout(() => setOpen(false), 260);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, closing]);

  if (!update || !open) return null;

  const now = parts(VERSION);
  const was = parts(update.from);

  return (
    <aside className="unote" data-closing={closing || undefined} role="status" aria-label={`Spacey was updated from ${update.from} to ${VERSION}`}>
      <p className="unote-kicker">
        <span aria-hidden className="unote-pulse" />
        Updated
        <span className="unote-from">from {update.from}</span>
      </p>
      <span className="vtiles unote-tiles" aria-hidden>
        {now.map((n, i) => {
          const moved = was[i] !== n;
          return (
            <Fragment key={i}>
              {i > 0 && <i>.</i>}
              <span className="vtile" data-tier={i + 1} data-moved={moved || undefined}>
                {moved ? (
                  <span className="vflip">
                    <b className="vflip-out">{was[i]}</b>
                    <b className="vflip-in">{n}</b>
                  </span>
                ) : (
                  <b>{n}</b>
                )}
              </span>
            </Fragment>
          );
        })}
      </span>
      <p className="unote-name">Spacey {VERSION}</p>
      {update.lines.length > 0 && (
        <ul className="unote-list">
          {update.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      <button type="button" className="unote-ok" onClick={dismiss}>
        Got it
      </button>
      <span aria-hidden className="unote-stem" />
    </aside>
  );
}
