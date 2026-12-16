import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { DupSet, Group, Progress } from "../types";
import { sizeParts } from "../format";
import { Big } from "./Big";
import type { Phase } from "./NextApp";
import { useCount } from "./useCount";

interface Props {
  phase: Phase;
  root: string;
  total: number;
  free: number;
  groups: Record<1 | 2 | 3, Group[]>;
  copies: DupSet[];
  liveSize: (id: string) => number;
  picked: Set<string>;
  pickedCopies: Set<string>;
  pickedBytes: number;
  edges: number[];
  tierEdges: number[];
  progress: Progress | null;
  hover: string | null;
  tab: 1 | 2 | 3 | "c";
  onHover: (key: string | null) => void;
  onTab: (tab: 1 | 2 | 3 | "c") => void;
  onDepth: (bytes: number) => void;
}

interface Seg {
  key: string;
  kind: 1 | 2 | 3 | "copies";
  x: number;
  w: number;
  slices: { key: string; x: number; w: number; share: number }[];
}

/**
 * The whole drive as one wide bar. Left to right: what Spacey keeps (folded short), duplicate copies,
 * then the tiers from "you decide" to "safe", and the free space at the right end. The safest things
 * sit next to the free space, so the amber marker, pulled left, takes them first.
 */
export function Bar(p: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  const [dragging, setDragging] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const scanned = p.phase === "ready" || p.phase === "cleaning" || p.phase === "report";
  const sizeOf = (g: Group) => g.items.reduce((s, i) => s + p.liveSize(i.id), 0);
  const tiers = ([1, 2, 3] as const).map((t) => p.groups[t].reduce((s, g) => s + sizeOf(g), 0));
  const copyBytes = p.copies.reduce((s, d) => s + p.liveSize(d.id), 0);
  const candidates = scanned ? tiers[0] + tiers[1] + tiers[2] + copyBytes : 0;
  const used = Math.max(0, p.total - p.free);
  const kept = Math.max(0, used - candidates);

  const inner = Math.max(200, w - 12);
  const keptW = candidates > 0 ? Math.max(84, Math.min(150, inner * 0.13)) : 0;
  const fold = candidates > 0 ? 12 : 0;
  const room = inner - keptW - fold;
  const cap = Math.max(candidates * 1.4, 1);
  const freeShown = candidates > 0 ? (p.free > cap ? cap + (p.free - cap) * 0.2 : p.free) : p.free;
  const scale = room / Math.max(1, freeShown + (candidates > 0 ? candidates : kept));
  const usedW = candidates > 0 ? keptW : kept * scale;
  const freeX = 6 + inner - freeShown * scale;

  // Tier segments, from the free end leftwards: tier 1, 2, 3, then copies.
  const segs: Seg[] = [];
  if (candidates > 0) {
    let right = freeX;
    const pushSeg = (key: string, kind: Seg["kind"], parts: { key: string; bytes: number; pickedBytes: number }[]) => {
      const bytes = parts.reduce((s, x) => s + x.bytes, 0);
      const segW = bytes * scale;
      const seg: Seg = { key, kind, x: right - segW, w: segW, slices: [] };
      // Inside a segment the biggest row sits nearest the free end, as the line takes it first.
      let r = right;
      for (const part of parts) {
        const sw = part.bytes * scale;
        seg.slices.push({ key: part.key, x: r - sw - seg.x, w: sw, share: part.bytes ? part.pickedBytes / part.bytes : 0 });
        r -= sw;
      }
      segs.push(seg);
      right -= segW;
    };
    for (const t of [1, 2, 3] as const) {
      pushSeg(
        `t${t}`,
        t,
        p.groups[t].map((g) => ({ key: g.key, bytes: sizeOf(g), pickedBytes: g.items.filter((i) => p.picked.has(i.id)).reduce((s, i) => s + p.liveSize(i.id), 0) })),
      );
    }
    pushSeg(
      "copies",
      "copies",
      p.copies.map((d) => ({ key: d.id, bytes: p.liveSize(d.id), pickedBytes: p.pickedCopies.has(d.id) ? p.liveSize(d.id) : 0 })),
    );
  }

  const markX = freeX - Math.min(p.pickedBytes, candidates) * scale;
  const freeNow = useCount(p.free);
  const freeAfter = useCount(p.free + p.pickedBytes);
  const drive = p.root.replace(/\\$/, "");
  const scanShare = p.phase === "sorting" ? 1 : p.progress && p.progress.total && p.phase === "scanning" ? p.progress.done / p.progress.total : 0;
  const canPull = scanned && candidates > 0 && p.phase !== "cleaning";

  const depthAt = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    let d = (freeX - (clientX - r.left)) / scale;
    d = Math.max(0, Math.min(candidates, d));
    for (const e of [0, ...p.tierEdges]) if (Math.abs(d - e) * scale < 12) d = e;
    return d;
  };
  const down = (e: PointerEvent<HTMLElement>) => {
    if (!canPull) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    p.onDepth(depthAt(e.clientX));
  };
  const move = (e: PointerEvent<HTMLElement>) => dragging && p.onDepth(depthAt(e.clientX));
  const keys = (e: KeyboardEvent) => {
    const now = p.pickedBytes;
    let to: number | undefined;
    if (e.key === "ArrowLeft") to = p.edges.find((x) => x > now + 1);
    else if (e.key === "ArrowRight") to = [0, ...p.edges].reverse().find((x) => x < now - 1) ?? 0;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = candidates;
    if (to === undefined) return;
    e.preventDefault();
    p.onDepth(to);
  };

  return (
    <section className="b-drive" data-dragging={dragging || undefined}>
      <div className="b-reads">
        <div className="b-read">
          <Big bytes={freeNow} />
          <span>free on {drive}</span>
        </div>
        {p.pickedBytes > 0 && p.phase !== "cleaning" && (
          <div className="b-read b-read-after">
            <span className="b-arrow" aria-hidden>
              <svg viewBox="0 0 22 12">
                <path d="M1 6 H19 M14 1.5 L19.5 6 L14 10.5" />
              </svg>
            </span>
            <Big bytes={freeAfter} />
            <span>free after</span>
          </div>
        )}
        {scanned && candidates > 0 && p.pickedBytes === 0 && p.phase !== "cleaning" && (
          <p className="b-tip">
            <b>Tap cards</b> to pick them, or <b>pull the amber marker</b> left to take the safest things first.
          </p>
        )}
      </div>

      <div className="b-bar" ref={box} data-phase={p.phase}>
        <div className="b-used" data-folded={candidates > 0 || undefined} style={{ width: usedW }}>
          {candidates > 0 ? (
            <span className="b-used-label">
              Kept <b>{sizeParts(kept).join(" ")}</b>
            </span>
          ) : (
            <span className="b-used-label">
              Used <b>{sizeParts(used).join(" ")}</b>
            </span>
          )}
          {(p.phase === "scanning" || p.phase === "sorting") && (
            <span className="b-scanfill" style={{ width: `${scanShare * 100}%` }}>
              <i />
            </span>
          )}
        </div>
        {candidates > 0 && <span className="b-fold" style={{ left: 6 + keptW }} aria-hidden />}
        {segs.map((s) => (
          <button
            key={s.key}
            type="button"
            className="b-seg"
            data-kind={s.kind}
            data-on={p.tab === (s.kind === "copies" ? "c" : s.kind) || undefined}
            style={{ left: s.x, width: s.w }}
            tabIndex={-1}
            aria-label={s.kind === "copies" ? "Show duplicate copies" : `Show tier ${s.kind}`}
            onClick={() => p.onTab(s.kind === "copies" ? "c" : s.kind)}
          >
            {s.slices.map((sl) => (
              <span key={sl.key} className="b-slice" data-hover={p.hover === sl.key || undefined} style={{ left: sl.x, width: sl.w }} onMouseEnter={() => p.onHover(sl.key)} onMouseLeave={() => p.onHover(null)}>
                <span className="b-slice-pick" style={{ width: `${sl.share * 100}%` }} />
              </span>
            ))}
          </button>
        ))}
        <div className="b-free" style={{ left: freeX, width: 6 + inner - freeX }}>
          <span className="b-free-label">free</span>
        </div>
        {canPull && (
          <div
            className="b-mark"
            style={{ left: markX }}
            role="slider"
            tabIndex={0}
            aria-label="How much to free. Pull left to take more, safest things first."
            aria-valuemin={0}
            aria-valuemax={Math.round(candidates)}
            aria-valuenow={Math.round(p.pickedBytes)}
            aria-valuetext={`${sizeParts(p.pickedBytes).join(" ")} picked`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={() => setDragging(false)}
            onPointerCancel={() => setDragging(false)}
            onKeyDown={keys}
          >
            <span className="b-mark-rule" />
            <span className="b-mark-grip" aria-hidden>
              <svg viewBox="0 0 20 14">
                <path d="M7 3 L3 7 L7 11 M13 3 L17 7 L13 11" />
              </svg>
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
