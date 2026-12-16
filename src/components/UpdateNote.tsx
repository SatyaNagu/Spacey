import { Fragment, useEffect, useState } from "react";
import { VERSION, acknowledgeUpdate, parts, pendingUpdate } from "../version";
import { SPLASH_GONE, splashShowing } from "../splash";
import { Chevron } from "./VersionMark";

/**
 * Said once after an update, on the main screen.
 *
 * The version is three numbers on three chevrons, so an update is Spacey doing what it does: the
 * chevron carrying the old number drops into the free-space line, and the new one drops in from
 * above. The note says in plain words what the update brought, and stays until it is acknowledged.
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
      <div className="unote-ver" aria-hidden>
        <span className="unote-row">
          {now.map((n, i) => {
            const moved = was[i] !== n;
            return (
              <Fragment key={i}>
                {i > 0 && <span className="unote-dot">.</span>}
                <span className="unote-cell" data-tier={i + 1} data-moved={moved || undefined} style={{ ["--i" as string]: i }}>
                  {moved && (
                    <span className="unote-n unote-old">
                      <Chevron className="unote-chev" />
                      <b>{was[i]}</b>
                    </span>
                  )}
                  <span className="unote-n unote-new">
                    <Chevron className="unote-chev" />
                    <b>{n}</b>
                  </span>
                </span>
              </Fragment>
            );
          })}
        </span>
        <span className="unote-line" />
      </div>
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
