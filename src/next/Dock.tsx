import { useRef, useState } from "react";
import type { Progress } from "../types";
import { plural, size } from "../format";
import { Loader } from "../components/Logo";
import type { Phase } from "./NextApp";

const HOLD_MS = 1100;

interface Props {
  phase: Phase;
  pickedCount: number;
  pickedBytes: number;
  progress: Progress | null;
  onUnpick: () => void;
  onFree: () => void;
}

/**
 * Floats over the cards once something is picked: how much, and the one button that frees it.
 * Freeing deletes, so it takes a deliberate hold, never a click.
 */
export function Dock({ phase, pickedCount, pickedBytes, progress, onUnpick, onFree }: Props) {
  const [hold, setHold] = useState(0);
  const st = useRef({ on: false, start: 0, frame: 0 });
  const cleaning = phase === "cleaning";
  const shown = cleaning || ((phase === "ready" || phase === "report") && pickedCount > 0);

  const start = () => {
    if (cleaning || pickedCount === 0) return;
    const s = st.current;
    s.on = true;
    s.start = performance.now();
    const step = (now: number) => {
      if (!s.on) return;
      const k = Math.min(1, (now - s.start) / HOLD_MS);
      setHold(k);
      if (k >= 1) {
        s.on = false;
        setHold(0);
        onFree();
      } else s.frame = requestAnimationFrame(step);
    };
    s.frame = requestAnimationFrame(step);
  };
  const stop = () => {
    st.current.on = false;
    cancelAnimationFrame(st.current.frame);
    setHold(0);
  };

  return (
    <div className="b-dock" data-shown={shown || undefined} aria-hidden={!shown}>
      {cleaning ? (
        <div className="b-dock-busy">
          <Loader
            size={26}
            label={
              <span className="b-dock-words">
                <b>
                  Freeing up {progress?.done ?? 0} of {progress?.total ?? pickedCount}
                </b>
                <span>{progress?.label ?? "Starting…"}</span>
              </span>
            }
          />
          <span className="b-dock-progress" style={{ ["--p" as string]: progress ? progress.done / Math.max(1, progress.total) : 0 }} />
        </div>
      ) : (
        <>
          <span className="b-dock-words">
            <b>{size(pickedBytes)}</b>
            <span>{plural(pickedCount, "thing")} picked</span>
          </span>
          <button type="button" className="b-dock-unpick" tabIndex={shown ? 0 : -1} onClick={onUnpick}>
            Unpick all
          </button>
          <button
            type="button"
            className="b-hold"
            tabIndex={shown ? 0 : -1}
            style={{ ["--p" as string]: hold }}
            onPointerDown={start}
            onPointerUp={stop}
            onPointerLeave={stop}
            onKeyDown={(e) => {
              if ((e.key === " " || e.key === "Enter") && !e.repeat) {
                e.preventDefault();
                start();
              }
            }}
            onKeyUp={stop}
          >
            <span className="b-hold-fill" aria-hidden />
            <span className="b-hold-label">{hold > 0 ? "Keep holding…" : <>Hold to free {size(pickedBytes)}</>}</span>
          </button>
        </>
      )}
    </div>
  );
}
