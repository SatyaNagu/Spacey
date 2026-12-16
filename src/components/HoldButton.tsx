import { useEffect, useRef, useState } from "react";
import { Loader } from "./Logo";

const HOLD_MS = 900;

interface Props {
  label: string;
  busyLabel: string;
  busy: boolean;
  /** 0 to 1 while busy: the button fills as the work goes. */
  progress: number;
  onDone: () => void;
}

/** Deleting takes a deliberate act: press and hold until the button fills. Space or Enter held works too. */
export function HoldButton({ label, busyLabel, busy, progress, onDone }: Props) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | null>(null);

  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  const start = () => {
    if (busy || timer.current !== null) return;
    setHolding(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setHolding(false);
      onDone();
    }, HOLD_MS);
  };
  useEffect(() => stop, []);

  return (
    <button
      className="hold press"
      data-holding={holding || undefined}
      data-busy={busy || undefined}
      style={{ ["--p" as string]: busy ? progress : 0, ["--hold-ms" as string]: `${HOLD_MS}ms` }}
      onPointerDown={(e) => {
        // Keeps the hold going if the pointer drifts off the button. Pens and some touch screens refuse; the hold still works.
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* no capture */
        }
        start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e) => (e.key === " " || e.key === "Enter") && stop()}
      onBlur={stop}
    >
      <span className="hold-fill" />
      <span className="hold-label">{busy ? <Loader size={20} label={busyLabel} /> : holding ? "Keep holding…" : label}</span>
    </button>
  );
}
