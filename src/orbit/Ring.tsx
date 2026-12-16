import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { sizeParts, size, TIER_NAME, TIER_DESC, plural } from "../format";
import { Loader } from "../components/Logo";
import type { Spacey } from "../next/useSpacey";
import { useCount } from "../next/useCount";

export type Focus = 1 | 2 | 3 | "c" | null;
type Kind = 1 | 2 | 3 | "c";
export type Hover = { kind: "group" | "item" | "copy" | "tier" | "free" | "kept"; id: string } | null;

const COL: Record<Kind, string> = { 1: "#b4a5ff", 2: "#ff4f7b", 3: "#7aa2ff", c: "#d8d0ea" };
const NAME: Record<Kind, string> = { 1: TIER_NAME[1], 2: TIER_NAME[2], 3: TIER_NAME[3], c: "Duplicate files" };
const SHORT: Record<Kind, string> = { 1: "SAFE", 2: "SMALL COST", 3: "YOU DECIDE", c: "COPIES" };
const TAU = Math.PI * 2;
const START = -0.32;

interface Block {
  key: Kind | "free" | "kept" | "used";
  bytes: number;
  a0: number;
  a1: number;
}
interface Seg {
  id: string;
  kind: "group" | "item" | "copy";
  tier: Kind;
  a0: number;
  a1: number;
  bytes: number;
  share: number;
  gone: boolean;
  shade: number;
  title: string;
  parent?: string;
}

function mix(hex: string, w: number, to = "#ffffff") {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - w) + ((b >> s) & 255) * w);
  return `rgb(${ch(16)} ${ch(8)} ${ch(0)})`;
}

function Big({ bytes }: { bytes: number }) {
  const [n, u] = sizeParts(bytes);
  return (
    <span className="o-big">
      {n}
      <small>{u}</small>
    </span>
  );
}

interface Props {
  s: Spacey;
  focus: Focus;
  hover: Hover;
  onFocus: (f: Focus) => void;
  onHover: (h: Hover) => void;
}

/**
 * The drive as an orbit. The inner ring is what the drive holds (free space, the three tiers,
 * copies, what Spacey keeps); the middle ring is each finding; the thin outer ring is every thing
 * inside a finding. Picked findings are pulled out of orbit. The amber hand sweeps clockwise from
 * the free space and picks the safest things first, because the ring runs safe, then small cost,
 * then "you decide", then copies.
 */
export function Ring({ s, focus, hover, onFocus, onHover }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState({ w: 900, h: 700 });
  const [dragging, setDragging] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setDim({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setDim({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onFocus(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFocus]);

  const { w, h } = dim;
  const cx = w / 2, cy = h / 2;
  // Names beside the ring need room; in a narrow window the ring takes the space and the centre names things instead.
  const roomy = w > 760;
  const R = Math.max(110, Math.min(h / 2 - 30, w / 2 - (roomy ? 215 : 26)));
  const hubR = R * 0.4;
  const r1: [number, number] = [R * 0.45, R * 0.555];
  const r2: [number, number] = [R * 0.575, R * 0.8];
  const r3: [number, number] = [R * 0.815, R * 0.875];
  const pull = R * 0.07;

  const scanned = s.phase === "ready" || s.phase === "cleaning" || s.phase === "report";
  const live = s.liveSize;
  const groupBytes = (t: 1 | 2 | 3) => s.groups[t].reduce((a, g) => a + g.items.reduce((b, i) => b + live(i.id), 0), 0);
  const bytesOf: Record<Kind, number> = { 1: groupBytes(1), 2: groupBytes(2), 3: groupBytes(3), c: s.copies.reduce((a, d) => a + live(d.id), 0) };
  const cand = scanned ? bytesOf[1] + bytesOf[2] + bytesOf[3] + bytesOf.c : 0;
  const used = Math.max(0, s.total - s.free);
  const kept = Math.max(0, used - cand);
  const freeShown = useCount(s.free);
  const afterShown = useCount(s.free + s.pickedBytes);
  const drive = s.root.replace(/\\$/, "");

  // ---- the inner ring: blocks ----
  let parts: { key: Block["key"]; bytes: number; weight: number }[];
  if (focus) parts = [{ key: focus, bytes: bytesOf[focus], weight: 1 }];
  else if (scanned && cand > 0)
    parts = [
      { key: "free" as const, bytes: s.free, weight: s.free },
      ...([1, 2, 3, "c"] as Kind[]).map((k) => ({ key: k, bytes: bytesOf[k], weight: bytesOf[k] })),
      // What Spacey keeps is folded, so the things you can free get the room.
      { key: "kept" as const, bytes: kept, weight: Math.min(kept, (s.free + cand) * 0.6) },
    ].filter((p) => p.weight > 0);
  else parts = [{ key: "free" as const, bytes: s.free, weight: s.free }, { key: "used" as const, bytes: used, weight: used }];
  const gap = focus ? 0 : 0.014;
  const sumW = parts.reduce((a, p) => a + p.weight, 0) || 1;
  const per = (TAU - gap * parts.length) / sumW;
  const blocks: Block[] = [];
  let cur = START;
  for (const p of parts) {
    const a1 = cur + (focus ? TAU - 0.0001 : p.weight * per);
    blocks.push({ key: p.key, bytes: p.bytes, a0: cur, a1 });
    cur = a1 + gap;
  }

  // ---- the middle and outer rings: findings and the things inside them ----
  const segs: Seg[] = [];
  const cleaning = s.phase === "cleaning";
  for (const b of blocks) {
    if (b.key === 1 || b.key === 2 || b.key === 3) {
      const t = b.key;
      let a = b.a0;
      const span = b.a1 - b.a0;
      s.groups[t].forEach((g, gi) => {
        const gb = g.items.reduce((x, i) => x + live(i.id), 0);
        if (gb <= 0) return;
        const gs = (gb / Math.max(1, b.bytes)) * span;
        const pickedLive = g.items.filter((i) => s.picked.has(i.id)).reduce((x, i) => x + live(i.id), 0);
        const gone = cleaning && pickedLive > 0 && g.items.filter((i) => s.picked.has(i.id)).every((i) => s.done.has(i.id));
        segs.push({ id: g.key, kind: "group", tier: t, a0: a, a1: a + gs, bytes: gb, share: pickedLive / gb, gone, shade: gi, title: g.name });
        let ia = a;
        g.items.forEach((it) => {
          const ib = live(it.id);
          const is = (ib / gb) * gs;
          segs.push({ id: it.id, kind: "item", tier: t, a0: ia, a1: ia + is, bytes: ib, share: s.picked.has(it.id) ? 1 : 0, gone: gone || (cleaning && s.done.has(it.id)), shade: gi, title: it.title, parent: g.key });
          ia += is;
        });
        a += gs;
      });
    } else if (b.key === "c") {
      let a = b.a0;
      s.copies.forEach((d, n) => {
        const db = live(d.id);
        if (db <= 0) return;
        const ds = (db / Math.max(1, b.bytes)) * (b.a1 - b.a0);
        const on = s.pickedCopies.has(d.id);
        segs.push({ id: d.id, kind: "copy", tier: "c", a0: a, a1: a + ds, bytes: db, share: on ? 1 : 0, gone: cleaning && on && s.done.has(d.id), shade: n, title: d.name });
        a += ds;
      });
    }
  }
  const groupShare = new Map(segs.filter((x) => x.kind !== "item").map((x) => [x.id, x]));

  // ---- geometry helpers ----
  const P = (r: number, a: number): [number, number] => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const arc = (ra: number, rb: number, a0: number, a1: number) => {
    const [x0, y0] = P(rb, a0), [x1, y1] = P(rb, a1), [x2, y2] = P(ra, a1), [x3, y3] = P(ra, a0);
    const L = a1 - a0 > Math.PI ? 1 : 0;
    return `M${x0} ${y0}A${rb} ${rb} 0 ${L} 1 ${x1} ${y1}L${x2} ${y2}A${ra} ${ra} 0 ${L} 0 ${x3} ${y3}Z`;
  };
  // A short path centred on the arc's middle, so even a label on a very long arc sits where it belongs.
  const textArc = (r: number, a0: number, a1: number) => {
    const mid = (a0 + a1) / 2;
    const half = Math.min((a1 - a0) / 2, 0.9);
    const flip = Math.cos(mid) < -0.2;
    const [x0, y0] = P(r, flip ? mid + half : mid - half), [x1, y1] = P(r, flip ? mid - half : mid + half);
    return `M${x0} ${y0}A${r} ${r} 0 0 ${flip ? 0 : 1} ${x1} ${y1}`;
  };
  const shift = (a0: number, a1: number, d: number) => {
    const m = (a0 + a1) / 2;
    return `translate(${(d * Math.sin(m)).toFixed(1)}px, ${(-d * Math.cos(m)).toFixed(1)}px)`;
  };

  // ---- the amber hand: depth <-> angle, through the tiers in order ----
  const tierBlocks = blocks.filter((b) => b.key === 1 || b.key === 2 || b.key === 3 || b.key === "c");
  const showHand = !focus && scanned && cand > 0 && !cleaning;
  const angleOf = (depth: number) => {
    let d = depth;
    for (const b of tierBlocks) {
      if (d <= b.bytes) return b.a0 + (d / Math.max(1, b.bytes)) * (b.a1 - b.a0);
      d -= b.bytes;
    }
    return tierBlocks.length ? tierBlocks[tierBlocks.length - 1].a1 : START;
  };
  const keptBlock = blocks.find((b) => b.key === "kept");
  const depthOf = (angle: number) => {
    let a = angle;
    while (a < START) a += TAU;
    while (a >= START + TAU) a -= TAU;
    // Past the copies into what is kept: the first half means "everything", the far half means "nothing".
    if (keptBlock && a > keptBlock.a0) return a > (keptBlock.a0 + keptBlock.a1) / 2 ? 0 : cand;
    let sum = 0;
    for (const b of tierBlocks) {
      if (a < b.a0) return sum;
      if (a <= b.a1) {
        let d = sum + ((a - b.a0) / (b.a1 - b.a0)) * b.bytes;
        for (const e of [0, ...s.tierEdges]) if (Math.abs(angleOf(e) - a) < 0.045) d = e;
        return d;
      }
      sum += b.bytes;
    }
    return cand;
  };
  const handA = angleOf(Math.min(s.pickedBytes, cand));
  const toAngle = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return Math.atan2(e.clientX - r.left - cx, -(e.clientY - r.top - cy));
  };
  const down = (e: PointerEvent<SVGElement>) => {
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragging(true);
    s.setDepth(depthOf(toAngle(e)));
  };
  const move = (e: PointerEvent<SVGElement>) => dragging && s.setDepth(depthOf(toAngle(e)));

  // ---- labels for the bigger findings, pushed apart so none overlap ----
  const minSpan = focus ? 0.05 : 0.1;
  const labels = segs
    .filter((x) => roomy && x.kind !== "item" && !x.gone && (x.a1 - x.a0 >= minSpan || x.share > 0))
    .map((x) => {
      const m = (x.a0 + x.a1) / 2;
      const out = x.share > 0 ? pull : 0;
      const [x0, y0] = P(r3[1] + 6 + out, m);
      const [, y1] = P(R * 0.97 + out, m);
      const right = Math.sin(m) >= 0;
      return { x, m, x0, y0, y1, right, out };
    });
  for (const side of [true, false]) {
    const list = labels.filter((l) => l.right === side).sort((a, b) => a.y1 - b.y1);
    for (let i = 1; i < list.length; i++) if (list[i].y1 < list[i - 1].y1 + 36) list[i].y1 = list[i - 1].y1 + 36;
  }

  // ---- the centre: what you point at, or the drive ----
  const hoverSeg = hover && (hover.kind === "group" || hover.kind === "item" || hover.kind === "copy") ? segs.find((x) => x.id === hover.id) : null;
  let hub: ReactNode;
  if (s.phase === "idle") {
    hub = (
      <>
        <span className="o-kicker">FREE ON {drive}</span>
        <Big bytes={freeShown} />
        <button type="button" className="o-scan" onClick={() => s.startScan(s.root)}>
          Scan {drive}
        </button>
      </>
    );
  } else if (s.phase === "scanning" || s.phase === "sorting") {
    hub = (
      <>
        <Loader size={hubR * 0.32} />
        <span className="o-hub-title">{s.phase === "sorting" ? "Sorting into three tiers" : `Looking through ${drive}`}</span>
        {s.phase === "scanning" && s.progress && (
          <span className="o-hub-note">
            {size(s.progress.done)} of {size(s.progress.total)}
            {s.progress.label ? ` · ${Number(s.progress.label).toLocaleString()} files` : ""}
          </span>
        )}
      </>
    );
  } else if (cleaning) {
    hub = (
      <>
        <span className="o-kicker o-amber">FREEING UP</span>
        <Big bytes={freeShown} />
        <span className="o-hub-note">
          free on {drive} · {s.progress ? `${s.progress.done} of ${s.progress.total}` : "starting"}
        </span>
      </>
    );
  } else if (hoverSeg) {
    const tier = hoverSeg.tier;
    const g = hoverSeg.kind === "group" ? s.groups[tier as 1 | 2 | 3].find((x) => x.key === hoverSeg.id) : null;
    const it = hoverSeg.kind === "item" ? s.items.find((x) => x.id === hoverSeg.id) : null;
    const d = hoverSeg.kind === "copy" ? s.copies.find((x) => x.id === hoverSeg.id) : null;
    const on = hoverSeg.share > 0;
    hub = (
      <>
        <span className="o-kicker" style={{ color: COL[tier] }}>
          {SHORT[tier]}
          {hoverSeg.kind === "item" ? " · ONE THING" : ""}
        </span>
        <span className="o-hub-name">{hoverSeg.title}</span>
        <Big bytes={hoverSeg.bytes} />
        <span className="o-hub-note">{it ? it.note : g ? (g.items.length > 1 ? plural(g.items.length, "thing") + " inside" : g.items[0].note) : d ? `${d.copies.length} copies, ${size(d.each)} each` : ""}</span>
        <span className={`o-hub-act${on ? " o-amber" : ""}`}>{on ? "Ticked · click to untick it" : "Click to tick it for deleting"}</span>
      </>
    );
  } else if (focus) {
    const ids = focus === "c" ? s.copies.map((d) => d.id) : s.groups[focus].flatMap((g) => g.items.map((i) => i.id));
    const allOn = ids.length > 0 && ids.every((id) => (focus === "c" ? s.pickedCopies.has(id) : s.picked.has(id)));
    const got = focus === "c" ? s.copies.filter((d) => s.pickedCopies.has(d.id)).reduce((a, d) => a + live(d.id), 0) : s.groups[focus].reduce((a, g) => a + g.items.filter((i) => s.picked.has(i.id)).reduce((b, i) => b + live(i.id), 0), 0);
    hub = (
      <>
        <span className="o-kicker" style={{ color: COL[focus] }}>
          {focus === "c" ? "DUPLICATES" : `TIER ${focus}`}
        </span>
        <span className="o-hub-name">{NAME[focus]}</span>
        <Big bytes={bytesOf[focus]} />
        <span className="o-hub-note">{focus === "c" ? "One copy stays. The rest go to the Recycle Bin." : TIER_DESC[focus]}</span>
        {got > 0 && <span className="o-hub-act o-amber">{size(got)} ticked here</span>}
        <span className="o-hub-buttons">
          <button type="button" className="o-pill" data-on={allOn || undefined} onClick={() => (focus === "c" ? s.copies.forEach((d) => s.toggleCopy(d.id, !allOn)) : s.toggleItems(ids, !allOn))}>
            {allOn ? "All ticked" : `Tick all ${focus === "c" ? s.copies.length : s.groups[focus].length}`}
          </button>
          <button type="button" className="o-pill o-ghost" onClick={() => onFocus(null)}>
            ← All of {drive}
          </button>
        </span>
      </>
    );
  } else {
    hub = (
      <>
        <span className="o-kicker">FREE ON {drive}</span>
        <Big bytes={freeShown} />
        {s.pickedBytes > 0 ? (
          <span className="o-hub-after">
            → <b>{sizeParts(afterShown).join(" ")}</b> after freeing
          </span>
        ) : (
          <span className="o-hub-note">Choose what to delete in the list, or click a slice of the ring.</span>
        )}
        <span className="o-hub-small">
          kept {size(kept)} · {size(s.total)} drive
        </span>
      </>
    );
  }

  const scanShare = s.phase === "sorting" ? 1 : s.progress && s.progress.total && s.phase === "scanning" ? s.progress.done / s.progress.total : 0;
  const usedBlock = blocks.find((b) => b.key === "used");

  return (
    <div className="o-stage" ref={box} data-dragging={dragging || undefined} data-focus={focus ?? undefined}>
      <svg className="o-svg" width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <defs>
          <pattern id="o-amb" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="9" height="9" fill="#ffad5c" />
            <rect width="4" height="9" fill="#e07a2c" />
          </pattern>
          <pattern id="o-kept" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#231b35" />
            <rect width="3" height="8" fill="#2e2445" />
          </pattern>
          <radialGradient id="o-hubfill" cx="50%" cy="38%" r="65%">
            <stop offset="0" stopColor="#2b2142" />
            <stop offset="1" stopColor="#100c18" />
          </radialGradient>
          <filter id="o-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
        </defs>

        {/* faint orbits */}
        {[R * 0.93, R * 1.02, R * 1.12].map((r) => (
          <circle key={r} cx={cx} cy={cy} r={r} fill="none" stroke="#fff" strokeOpacity={0.05} strokeDasharray="2 7" />
        ))}
        {!scanned && (
          <>
            <circle cx={cx} cy={cy} r={(r2[0] + r2[1]) / 2} fill="none" stroke="#fff" strokeOpacity={0.06} strokeWidth={r2[1] - r2[0]} />
            <circle cx={cx} cy={cy} r={(r3[0] + r3[1]) / 2} fill="none" stroke="#fff" strokeOpacity={0.04} strokeWidth={r3[1] - r3[0]} />
          </>
        )}

        {/* inner ring: what the drive holds */}
        {blocks.map((b) => {
          const isTier = b.key === 1 || b.key === 2 || b.key === 3 || b.key === "c";
          const fill = b.key === "free" ? "#5ee0c1" : b.key === "kept" || b.key === "used" ? "url(#o-kept)" : COL[b.key as Kind];
          const got = isTier ? segs.filter((x) => x.kind !== "item" && x.tier === b.key).reduce((a, x) => a + x.bytes * x.share, 0) : 0;
          const share = isTier && b.bytes ? got / b.bytes : 0;
          const label = b.key === "free" ? "FREE" : b.key === "kept" ? "KEPT" : b.key === "used" ? "USED" : SHORT[b.key as Kind];
          const len = (b.a1 - b.a0) * ((r1[0] + r1[1]) / 2);
          return (
            <g
              key={String(b.key)}
              className="o-block"
              data-tier={isTier || undefined}
              data-key={String(b.key)}
              onClick={() => isTier && s.ready && onFocus(focus ? null : (b.key as Kind))}
              onMouseEnter={() => onHover({ kind: isTier ? "tier" : b.key === "free" ? "free" : "kept", id: String(b.key) })}
              onMouseLeave={() => onHover(null)}
            >
              <path d={arc(r1[0], r1[1], b.a0, b.a1)} fill={fill} opacity={b.key === "free" ? 0.9 : 1} />
              {b.key === "free" && <path d={arc(r1[0], r1[1], b.a0, b.a1)} fill="#5ee0c1" filter="url(#o-glow)" opacity={0.5} />}
              {share > 0 && <path d={arc(r1[0], r1[1], b.a0, b.a0 + (b.a1 - b.a0) * share)} fill="url(#o-amb)" />}
              {!focus && len > label.length * 8 + 16 && (
                <>
                  <path id={`o-t-${String(b.key)}`} d={textArc((r1[0] + r1[1]) / 2 - 3.5, b.a0 + 0.02, b.a1 - 0.02)} fill="none" />
                  <text className="o-ringtext" fill={b.key === "kept" || b.key === "used" ? "#a39ab8" : "#140d1e"}>
                    <textPath href={`#o-t-${String(b.key)}`} startOffset="50%" textAnchor="middle">
                      {label}
                    </textPath>
                  </text>
                </>
              )}
            </g>
          );
        })}

        {/* the scan sweeping round what is used */}
        {usedBlock && scanShare > 0 && (
          <>
            <path d={arc(r1[0], r1[1], usedBlock.a0, usedBlock.a0 + (usedBlock.a1 - usedBlock.a0) * scanShare)} fill="#b4a5ff" opacity={0.55} />
            {(() => {
              const a = usedBlock.a0 + (usedBlock.a1 - usedBlock.a0) * scanShare;
              const [x0, y0] = P(hubR + 6, a), [x1, y1] = P(r3[1] + 10, a);
              return <line x1={x0} y1={y0} x2={x1} y2={y1} className="o-sweep" />;
            })()}
          </>
        )}

        {/* middle and outer rings: findings, and the things inside them */}
        {segs.map((x) => {
          const g = x.kind === "item" ? groupShare.get(x.parent!) : x;
          const out = g && g.share > 0 ? pull : 0;
          const ring = x.kind === "item" ? r3 : r2;
          const pad = x.kind === "item" ? 0.0025 : 0.004;
          if (x.a1 - x.a0 <= pad * 2) return null;
          const a0 = x.a0 + pad, a1 = x.a1 - pad;
          const base = mix(COL[x.tier], 0.06 + (x.shade % 3) * 0.09, x.shade % 2 ? "#ffffff" : "#120c1a");
          const hov = hover && (hover.id === x.id || (x.kind === "item" && hover.id === x.parent));
          const transform = x.gone ? shift(a0, a1, out + pull * 3) : shift(a0, a1, out);
          return (
            <g
              key={x.id}
              className="o-seg"
              data-kind={x.kind}
              data-id={x.id}
              data-hover={hov || undefined}
              data-gone={x.gone || undefined}
              style={{ transform }}
              onMouseEnter={() => onHover({ kind: x.kind, id: x.id })}
              onMouseLeave={() => onHover(null)}
              onClick={() => {
                if (x.kind === "item") s.toggleItems([x.id]);
                else if (x.kind === "copy") s.toggleCopy(x.id);
                else {
                  const grp = s.groups[x.tier as 1 | 2 | 3].find((q) => q.key === x.id);
                  if (grp) s.toggleGroup(grp);
                }
              }}
            >
              {x.kind !== "item" && x.share > 0 && <path d={arc(ring[0], ring[1], a0, a1)} fill="#ffa24a" filter="url(#o-glow)" opacity={0.5} />}
              <path
                d={arc(ring[0], ring[1], a0, a1)}
                fill={x.kind === "item" ? (x.share > 0 ? "#ffc27d" : mix(COL[x.tier], 0.3)) : x.share >= 0.999 ? "url(#o-amb)" : base}
                opacity={x.kind === "item" && x.share === 0 ? 0.6 : 1}
                stroke={x.kind !== "item" && x.share >= 0.999 ? "#ffd7a6" : "none"}
                strokeWidth={1}
              />
              {x.kind !== "item" && x.share > 0 && x.share < 0.999 && <path d={arc(ring[0], ring[1], a0, a0 + (a1 - a0) * x.share)} fill="url(#o-amb)" />}
            </g>
          );
        })}

        {/* labels */}
        {labels.map((l) => {
          const [x1] = P(R * 0.97 + l.out, l.m);
          const x2 = x1 + (l.right ? 24 : -24);
          const col = l.x.share > 0 ? "#ffa24a" : mix(COL[l.x.tier], 0.3);
          const tx = x2 + (l.right ? 8 : -8);
          return (
            <g key={`l-${l.x.id}`} className="o-label" data-gone={l.x.gone || undefined}>
              <path d={`M${l.x0} ${l.y0}L${x1} ${l.y1}L${x2} ${l.y1}`} fill="none" stroke={col} strokeOpacity={0.7} strokeWidth={1.3} />
              <circle cx={l.x0} cy={l.y0} r={2.6} fill={col} />
              <text x={tx} y={l.y1 - 3} textAnchor={l.right ? "start" : "end"} className="o-lname" fill={l.x.share > 0 ? "#ffd6a8" : "#e9e3f6"}>
                {l.x.title.length > 30 ? `${l.x.title.slice(0, 29).trimEnd()}…` : l.x.title}
              </text>
              <text x={tx} y={l.y1 + 14} textAnchor={l.right ? "start" : "end"} className="o-lsize" fill={col}>
                {size(l.x.bytes)}
              </text>
            </g>
          );
        })}

        {/* the hub */}
        <circle cx={cx} cy={cy} r={hubR} fill="url(#o-hubfill)" stroke="#fff" strokeOpacity={0.09} />
        <circle cx={cx} cy={cy} r={hubR - 8} fill="none" stroke="#5ee0c1" strokeOpacity={0.16} strokeWidth={2} strokeDasharray="3 6" />

        {/* the amber hand: drawn pointing up, then turned, so it glides from one pick to the next */}
        {showHand && (
          <g className="o-hand-rot" style={{ transform: `rotate(${(handA * 180) / Math.PI}deg)`, transformOrigin: `${cx}px ${cy}px` }}>
            <g className="o-hand" onPointerDown={down} onPointerMove={move} onPointerUp={() => setDragging(false)} onPointerCancel={() => setDragging(false)}>
              <line x1={cx} y1={cy - hubR - 2} x2={cx} y2={cy - r3[1] - 14} stroke="transparent" strokeWidth={24} />
              <line x1={cx} y1={cy - hubR - 2} x2={cx} y2={cy - r3[1] - 14} className="o-hand-line" />
              <circle cx={cx} cy={cy - r3[1] - 30} r={15} className="o-knob" />
              <path d={`M${cx - 3} ${cy - r3[1] - 35}l-4 5 4 5M${cx + 3} ${cy - r3[1] - 35}l4 5 -4 5`} className="o-knob-mark" />
            </g>
          </g>
        )}
      </svg>

      <div className="o-hub" style={{ left: cx - hubR * 0.86, top: cy - hubR * 0.86, width: hubR * 1.72, height: hubR * 1.72, fontSize: hubR / 9 }}>
        {hub}
      </div>
    </div>
  );
}
