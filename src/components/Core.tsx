import { useLayoutEffect, useRef, useState } from "react";
import type { Phase } from "../App";
import type { Progress, Report } from "../types";
import { size, sizeParts, TIER_SHORT } from "../format";
import { HoldButton } from "./HoldButton";
import { Loader } from "./Logo";

export interface Slice {
  key: string;
  label: string;
  title: string;
  size: number;
  /** 0 none, 0.5 some of it, 1 all of it. */
  picked: number;
  pickedSize: number;
}

export interface Layer {
  kind: 1 | 2 | 3 | "copies";
  size: number;
  slices: Slice[];
}

interface Props {
  root: string;
  total: number;
  free: number;
  kept: number;
  layers: Layer[];
  phase: Phase;
  progress: Progress | null;
  copyProgress: Progress | null;
  pickedBytes: number;
  afterFree: number;
  report: Report | null;
  hover: string | null;
  onHover: (key: string | null) => void;
  onSlice: (key: string) => void;
  onScan: () => void;
  onClean: () => void;
}

interface Placed extends Slice {
  kind: Layer["kind"];
  bottom: number;
  height: number;
}

const LAYER_NAME = { 1: TIER_SHORT[1], 2: TIER_SHORT[2], 3: TIER_SHORT[3], copies: "Duplicates" } as const;

/** Spreads labels so none overlap, keeping each as close to its own height as it can. */
function spread(wanted: number[], gap: number, height: number): number[] {
  const order = wanted.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(wanted.length);
  let last = -Infinity;
  for (const [y, i] of order) {
    const v = Math.max(y, last + gap);
    out[i] = v;
    last = v;
  }
  const overflow = last - (height - gap / 2);
  if (overflow > 0) for (let i = 0; i < out.length; i++) out[i] -= overflow;
  return out;
}

export function Core(p: Props) {
  const colRef = useRef<HTMLDivElement>(null);
  const [H, setH] = useState(0);
  // Nothing glides on the first paint: motion is for things that happen, not for the window opening.
  const [settled, setSettled] = useState(false);
  useLayoutEffect(() => {
    const el = colRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.clientHeight));
    ro.observe(el);
    setH(el.clientHeight);
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setSettled(true)));
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  const layered = p.phase === "ready" || p.phase === "cleaning" || p.phase === "report";
  const scale = p.total > 0 ? H / p.total : 0;

  // Lay out from the bottom: the rock that stays, then copies, tier 3, tier 2, tier 1.
  const placed: Placed[] = [];
  let rockPx = p.kept * scale;
  const raw = layered
    ? p.layers.flatMap((l) => l.slices.map((s) => ({ ...s, kind: l.kind, height: s.size > 0 ? Math.max(s.size * scale, 2) : 0 })))
    : [];
  const material = rockPx + raw.reduce((t, s) => t + s.height, 0);
  if (material > H - 6) rockPx = Math.max(0, rockPx - (material - (H - 6)));
  let y = rockPx;
  for (const s of raw) {
    placed.push({ ...s, bottom: y, height: s.height });
    y += s.height;
  }
  const surface = y;
  const pickedPx = placed.reduce((t, s) => t + (s.size > 0 ? (s.pickedSize / s.size) * s.height : 0), 0);
  const afterY = surface - pickedPx;

  // Band labels on the left, one per layer that has anything in it.
  const bands = layered
    ? (["copies", 3, 2, 1] as const)
        .map((kind) => {
          const mine = placed.filter((s) => s.kind === kind && s.height > 0);
          if (!mine.length) return null;
          const bottom = mine[0].bottom;
          const top = mine[mine.length - 1].bottom + mine[mine.length - 1].height;
          const layer = p.layers.find((l) => l.kind === kind)!;
          return { kind, center: H - (bottom + top) / 2, size: layer.size };
        })
        .filter((b): b is NonNullable<typeof b> => b !== null)
    : [];
  const rockLabel = { center: H - rockPx / 2 };
  const labelYs = spread([...bands.map((b) => b.center), rockLabel.center], 46, H);

  // The tag only follows the pointer on the core itself; a row hovered in the list just lights its slice.
  const [pointerKey, setPointerKey] = useState<string | null>(null);
  const hovered = placed.find((s) => s.key === pointerKey);
  const scanning = p.phase === "scanning" || p.phase === "sorting";
  const scanFrac = p.progress && p.progress.phase === "scan" && p.progress.total ? Math.min(1, p.progress.done / p.progress.total) : p.phase === "sorting" ? 1 : 0;
  const used = Math.max(0, p.total - p.free);
  const usedPx = used * scale;
  const [freeNum, freeUnit] = sizeParts(p.free);
  const drive = p.root.replace("\\", "");

  // Right-hand marks: where the surface is now, and where it will settle.
  const nowTop = H - (layered ? surface : usedPx);
  // After a clean the report stays up, but picking more brings the button back for another round.
  const showAfter = (p.phase === "ready" || p.phase === "report") && p.pickedBytes > 0;
  const cleaning = p.phase === "cleaning";
  const afterTop = Math.max(H - afterY, nowTop + 74);
  const expectedLeft = p.report ? p.report.left : 0;
  // The hover tag sits beside its slice, but steps clear of the free-space marks so neither hides the other.
  let tagTop = hovered ? H - hovered.bottom - hovered.height / 2 : 0;
  for (const mark of showAfter || cleaning ? [nowTop, afterTop] : [nowTop]) {
    if (Math.abs(tagTop - mark) < 46) tagTop = mark + 46;
  }

  return (
    <div className="core" data-phase={p.phase} data-settled={settled || undefined}>
      <div className="core-labels" aria-hidden={!layered}>
        {bands.map((b, i) => (
          <div key={b.kind} className={`band-label k-${b.kind}`} style={{ top: labelYs[i] }}>
            <span className="band-mark">{b.kind === "copies" ? "C" : b.kind}</span>
            <span className="band-text">
              <span className="band-name">{LAYER_NAME[b.kind]}</span>
              <span className="band-size">{size(b.size)}</span>
            </span>
          </div>
        ))}
        {(layered || scanning) && rockPx > 18 && (
          <div className="band-label k-rock" style={{ top: labelYs[labelYs.length - 1] }}>
            <span className="band-text">
              <span className="band-name">Kept</span>
              <span className="band-size">{layered ? size(p.kept) : "checking…"}</span>
            </span>
          </div>
        )}
      </div>

      <div className="column-wrap">
        <div className="column" ref={colRef}>
          <div className="clip">
          <div className="air" style={{ height: Math.max(0, H - (layered ? surface : usedPx)) }}>
            <span className="air-letter">{drive}</span>
          </div>
          <div className="rock" style={{ height: layered ? rockPx : usedPx }}>
            {scanning && <div className="rock-read" style={{ height: `${scanFrac * 100}%` }} />}
          </div>
          {placed.map((s) => (
            <button
              key={s.key}
              className={`slice k-${s.kind}`}
              style={{ bottom: s.bottom, height: s.height }}
              data-picked={s.picked}
              data-hover={p.hover === s.key || undefined}
              tabIndex={-1}
              aria-label={`${s.label} ${s.title} ${size(s.size)}`}
              onClick={() => p.onSlice(s.key)}
              onMouseEnter={() => {
                p.onHover(s.key);
                setPointerKey(s.key);
              }}
              onMouseLeave={() => {
                p.onHover(null);
                setPointerKey(null);
              }}
            >
              {s.height >= 17 && <span className="slice-num">{s.label}</span>}
            </button>
          ))}
          </div>
          {p.phase === "idle" && p.total > 0 && (
            <button className="scan-btn press" style={{ top: nowTop }} onClick={p.onScan}>
              <span>Scan {drive}</span>
            </button>
          )}
          {p.report && expectedLeft > 0 && <div className="ghost-line" style={{ top: H - (surface - expectedLeft * scale) }} />}
          <div className="surface-line" style={{ top: nowTop }} />
          {(showAfter || cleaning) && <div className="after-line" style={{ top: H - afterY }} />}
          {scanning && <div className="scan-line" style={{ top: H - usedPx * scanFrac }} />}
        </div>
      </div>

      <div className="core-marks">
        {p.total > 0 && (
          <div className="mark mark-now" style={{ top: nowTop }}>
            <span className="mark-num">
              {freeNum}
              <small>{freeUnit}</small>
            </span>
            <span className="mark-sub">
              {p.report ? (
                <>
                  free now, <b>+{size(Math.max(0, p.report.freeAfter - p.report.freeBefore))}</b>
                </>
              ) : (
                <>free on {drive}</>
              )}
            </span>
          </div>
        )}
        {(showAfter || cleaning) && (
          <div className="mark mark-after" style={{ top: afterTop }}>
            <span className="mark-sub">After freeing</span>
            <span className="mark-num after-num">
              {sizeParts(p.afterFree)[0]}
              <small>{sizeParts(p.afterFree)[1]}</small>
            </span>
            <HoldButton
              label={`Hold to free up ${size(p.pickedBytes)}`}
              busyLabel={p.progress && p.progress.phase === "clean" ? `Freeing up ${p.progress.done} of ${p.progress.total}` : "Freeing up…"}
              busy={cleaning}
              progress={cleaning && p.progress?.total ? p.progress.done / p.progress.total : 0}
              onDone={p.onClean}
            />
          </div>
        )}
        {p.report && expectedLeft > 0 && (
          <div className="mark mark-ghost" style={{ top: Math.max(H - (surface - expectedLeft * scale), nowTop + 58) }}>
            <span className="mark-sub">
              {size(expectedLeft)} couldn't be freed
            </span>
          </div>
        )}
        {scanning && (
          <div className="mark mark-scan" style={{ top: Math.min(H - usedPx * scanFrac, H - 20) }}>
            {p.phase === "sorting" ? (
              <Loader size={30} label={<span className="mark-sub">Sorting what it found…</span>} />
            ) : (
              <Loader
                size={30}
                label={
                  <span className="mark-stack">
                    <span className="mark-sub">Looking through {drive}</span>
                    <span className="mark-detail">
                      {size(p.progress?.done ?? 0)} of {size(used)}
                      {p.progress?.label ? ` · ${Number(p.progress.label).toLocaleString()} files` : ""}
                    </span>
                  </span>
                }
              />
            )}
          </div>
        )}
        {p.copyProgress && p.phase === "ready" && (
          <div className="mark mark-copies" style={{ top: H - rockPx }}>
            <Loader size={20} label={<span className="mark-detail">Looking for duplicates {Math.round((p.copyProgress.done / Math.max(1, p.copyProgress.total)) * 100)}%</span>} />
          </div>
        )}
        {hovered && (
          <div className={`mark mark-hover k-${hovered.kind}`} style={{ top: tagTop }}>
            <span className="hover-num">{hovered.label}</span>
            <span className="hover-title">{hovered.title}</span>
            <span className="hover-size">{size(hovered.size)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
