import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from "react";
import { sizeParts, size, TIER_NAME, TIER_DESC, plural } from "../format";
import { Loader } from "../components/Logo";
import type { Spacey } from "../next/useSpacey";
import { useCount } from "../next/useCount";
import { BIN, SYSTEM, driveName } from "../os";

import { hoverStore, useHover, type Hover } from "./hover";
import { palette, TIER_COL } from "./palette";
import { Legend, Spotlight } from "./Legend";
import { softwareGraphics } from "./graphics";

export type Focus = 1 | 2 | 3 | "c" | null;
type Kind = 1 | 2 | 3 | "c";
export type { Hover };

const COL: Record<Kind, string> = TIER_COL;
const NAME: Record<Kind, string> = { 1: TIER_NAME[1], 2: TIER_NAME[2], 3: TIER_NAME[3], c: "Duplicate files" };
const SHORT: Record<Kind, string> = { 1: "SAFE", 2: "SMALL COST", 3: "YOU DECIDE", c: "COPIES" };
const TAU = Math.PI * 2;
const START = -0.32;
/** How long a change of view takes: the old ring leaves while the new one arrives. */
const SWAP_MS = 520;
/** Room kept under the ring for the legend. */
const LEGEND_H = 62;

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
interface Label {
  seg: Seg;
  m: number;
  x0: number;
  y0: number;
  y1: number;
  right: boolean;
  out: number;
}
interface Geo {
  w: number;
  h: number;
  cx: number;
  cy: number;
  R: number;
  hubR: number;
  r1: [number, number];
  r2: [number, number];
  r3: [number, number];
  pull: number;
  roomy: boolean;
  scanned: boolean;
  cand: number;
  kept: number;
  bytesOf: Record<Kind, number>;
  blocks: Block[];
  segs: Seg[];
  share: Map<string, number>;
  parentOf: Map<string, string>;
  labels: Label[];
}

function mix(hex: string, w: number, to = "#ffffff") {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - w) + ((b >> s) & 255) * w);
  return `rgb(${ch(16)} ${ch(8)} ${ch(0)})`;
}

const point = (cx: number, cy: number, r: number, a: number): [number, number] => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
function arc(cx: number, cy: number, ra: number, rb: number, a0: number, a1: number) {
  const [x0, y0] = point(cx, cy, rb, a0), [x1, y1] = point(cx, cy, rb, a1), [x2, y2] = point(cx, cy, ra, a1), [x3, y3] = point(cx, cy, ra, a0);
  const L = a1 - a0 > Math.PI ? 1 : 0;
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${rb} ${rb} 0 ${L} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}A${ra} ${ra} 0 ${L} 0 ${x3.toFixed(1)} ${y3.toFixed(1)}Z`;
}
/** A short path centred on the arc's middle, so even a label on a very long arc sits where it belongs. */
function textArc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const mid = (a0 + a1) / 2;
  const half = Math.min((a1 - a0) / 2, 0.9);
  const flip = Math.cos(mid) < -0.2;
  const [x0, y0] = point(cx, cy, r, flip ? mid + half : mid - half), [x1, y1] = point(cx, cy, r, flip ? mid - half : mid + half);
  return `M${x0} ${y0}A${r} ${r} 0 0 ${flip ? 0 : 1} ${x1} ${y1}`;
}
const shift = (a0: number, a1: number, d: number) => {
  const m = (a0 + a1) / 2;
  return `translate(${(d * Math.sin(m)).toFixed(1)}px, ${(-d * Math.cos(m)).toFixed(1)}px)`;
};

/** Where everything on the ring goes. Worked out once per change of picks or view, never on a hover. */
function computeGeo(s: Spacey, focus: Focus, w: number, h: number, scanView = false): Geo {
  // The legend sits under the ring, so the ring centres in the space above it.
  const usable = h - LEGEND_H;
  const cx = w / 2, cy = usable / 2;
  // Names beside the ring need room; in a narrow window the ring takes the space and the centre names things instead.
  const roomy = w > 760;
  const R = Math.max(110, Math.min(usable / 2 - 22, w / 2 - (roomy ? 215 : 26)));
  const hubR = R * 0.4;
  const r1: [number, number] = [R * 0.45, R * 0.555];
  const r2: [number, number] = [R * 0.575, R * 0.8];
  const r3: [number, number] = [R * 0.815, R * 0.875];
  const pull = R * 0.07;
  const scanned = !scanView && (s.phase === "ready" || s.phase === "cleaning" || s.phase === "report");
  const live = s.liveSize;
  const groupBytes = (t: 1 | 2 | 3) => s.groups[t].reduce((a, g) => a + g.items.reduce((b, i) => b + live(i.id), 0), 0);
  const bytesOf: Record<Kind, number> = { 1: groupBytes(1), 2: groupBytes(2), 3: groupBytes(3), c: s.copies.reduce((a, d) => a + live(d.id), 0) };
  const cand = scanned ? bytesOf[1] + bytesOf[2] + bytesOf[3] + bytesOf.c : 0;
  const used = Math.max(0, s.total - s.free);
  const kept = Math.max(0, used - cand);

  type Part = { key: Block["key"]; bytes: number; weight: number };
  let parts: Part[];
  if (focus) parts = [{ key: focus, bytes: bytesOf[focus], weight: 1 }];
  else if (scanned && cand > 0) {
    // The ring is for choosing, so what can be freed gets most of it, however roomy the drive is:
    // at least 60%, at most 75%. Free space and what Spacey keeps share the rest by size (kept folded),
    // each big enough to read. Their real sizes are written in the centre.
    const keptW = Math.min(kept, (s.free + cand) * 0.6);
    const share = Math.min(0.75, Math.max(0.6, cand / (s.free + cand + keptW)));
    const rest = 1 - share;
    const side = s.free + keptW;
    let freeW = side > 0 ? (rest * s.free) / side : 0;
    if (s.free > 0 && keptW > 0) freeW = Math.min(rest * 0.75, Math.max(rest * 0.25, freeW));
    else freeW = s.free > 0 ? rest : 0;
    parts = (
      [
        { key: "free", bytes: s.free, weight: freeW },
        ...([1, 2, 3, "c"] as Kind[]).map((k) => ({ key: k, bytes: bytesOf[k], weight: (share * bytesOf[k]) / cand })),
        { key: "kept", bytes: kept, weight: kept > 0 ? rest - freeW : 0 },
      ] as Part[]
    ).filter((p) => p.weight > 0);
  }
  else parts = [{ key: "free", bytes: s.free, weight: s.free }, { key: "used", bytes: used, weight: used }];
  const gap = focus ? 0 : 0.014;
  const sumW = parts.reduce((a, p) => a + p.weight, 0) || 1;
  const per = (TAU - gap * parts.length) / sumW;
  const blocks: Block[] = [];
  // Free space ends at the top and runs to the left; what comes after it starts at the top and runs
  // down the right, so the findings and their names always begin at the top right, however much is free.
  const freeSpan = !focus && parts[0]?.key === "free" ? parts[0].weight * per : 0;
  let cur = focus ? START : -gap / 2 - freeSpan;
  for (const p of parts) {
    const a1 = cur + (focus ? TAU - 0.0001 : p.weight * per);
    blocks.push({ key: p.key, bytes: p.bytes, a0: cur, a1 });
    cur = a1 + gap;
  }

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
        const on = g.items.filter((i) => s.picked.has(i.id));
        const pickedLive = on.reduce((x, i) => x + live(i.id), 0);
        const gone = cleaning && on.length > 0 && on.every((i) => s.done.has(i.id));
        segs.push({ id: g.key, kind: "group", tier: t, a0: a, a1: a + gs, bytes: gb, share: pickedLive / gb, gone, shade: gi, title: g.name });
        let ia = a;
        for (const it of g.items) {
          const ib = live(it.id);
          const is = (ib / gb) * gs;
          segs.push({ id: it.id, kind: "item", tier: t, a0: ia, a1: ia + is, bytes: ib, share: s.picked.has(it.id) ? 1 : 0, gone: gone || (cleaning && s.done.has(it.id)), shade: gi, title: it.title, parent: g.key });
          ia += is;
        }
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
  const share = new Map(segs.filter((x) => x.kind !== "item").map((x) => [x.id, x.share]));
  const parentOf = new Map(segs.filter((x) => x.parent).map((x) => [x.id, x.parent!]));

  const minSpan = focus ? 0.05 : 0.1;
  const labels: Label[] = roomy
    ? segs
        .filter((x) => x.kind !== "item" && !x.gone && (x.a1 - x.a0 >= minSpan || x.share > 0))
        .map((x) => {
          const m = (x.a0 + x.a1) / 2;
          const out = x.share > 0 ? pull : 0;
          const [x0, y0] = point(cx, cy, r3[1] + 6 + out, m);
          const [, y1] = point(cx, cy, R * 0.97 + out, m);
          return { seg: x, m, x0, y0, y1, right: Math.sin(m) >= 0, out };
        })
    : [];
  for (const side of [true, false]) {
    const list = labels.filter((l) => l.right === side).sort((a, b) => a.y1 - b.y1);
    for (let i = 1; i < list.length; i++) if (list[i].y1 < list[i - 1].y1 + 36) list[i].y1 = list[i - 1].y1 + 36;
  }
  return { w, h, cx, cy, R, hubR, r1, r2, r3, pull, roomy, scanned, cand, kept, bytesOf, blocks, segs, share, parentOf, labels };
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
/** A number that runs to its new value. Only this little piece redraws while it counts. */
function Count({ bytes }: { bytes: number }) {
  return <Big bytes={useCount(bytes)} />;
}
function CountText({ bytes }: { bytes: number }) {
  return <>{sizeParts(useCount(bytes)).join(" ")}</>;
}

/** One finding, or one thing inside a finding. Redrawn only when its own state changes. */
const Slice = memo(function Slice({ x, geo, out, onHover, onPick }: { x: Seg; geo: Geo; out: number; onHover: (x: Seg | null) => void; onPick: (x: Seg) => void }) {
  const hot = useHover((h) => !!h && (h.id === x.id || (x.kind === "item" ? h.id === x.parent : geo.parentOf.get(h.id) === x.id)));
  const ring = x.kind === "item" ? geo.r3 : geo.r2;
  const pad = x.kind === "item" ? 0.0025 : 0.004;
  if (x.a1 - x.a0 <= pad * 2) return null;
  const a0 = x.a0 + pad, a1 = x.a1 - pad;
  const d = arc(geo.cx, geo.cy, ring[0], ring[1], a0, a1);
  const base = mix(COL[x.tier], 0.06 + (x.shade % 3) * 0.09, x.shade % 2 ? "#ffffff" : "#120c1a");
  const full = x.kind !== "item" && x.share >= 0.999;
  return (
    <g
      className="o-seg"
      data-kind={x.kind}
      data-id={x.id}
      data-tier={String(x.tier)}
      data-picked={x.share > 0 || undefined}
      data-hover={hot || undefined}
      data-gone={x.gone || undefined}
      style={{ transform: x.gone ? shift(a0, a1, out + geo.pull * 3) : shift(a0, a1, out) }}
      onMouseEnter={() => onHover(x)}
      onMouseLeave={() => onHover(null)}
      onClick={() => onPick(x)}
    >
      {x.kind !== "item" && x.share > 0 && <path className="o-glow" d={d} />}
      <path className="o-main" d={d} fill={x.kind === "item" ? (x.share > 0 ? "#ffc27d" : mix(COL[x.tier], 0.3)) : full ? "url(#o-amb)" : base} opacity={x.kind === "item" && x.share === 0 ? 0.6 : 1} />
      {x.kind !== "item" && x.share > 0 && x.share < 0.999 && <path d={arc(geo.cx, geo.cy, ring[0], ring[1], a0, a0 + (a1 - a0) * x.share)} fill="url(#o-amb)" />}
    </g>
  );
});

/** The drawing of one view of the ring. Hover only changes which slices are lit. */
const RingSvg = memo(function RingSvg({ geo, focus, ready, onHover, onPick, onTier, scanShare }: { geo: Geo; focus: Focus; ready: boolean; onHover: (x: Seg | null) => void; onPick: (x: Seg) => void; onTier: (k: Kind) => void; scanShare: number }) {
  const { cx, cy, R, hubR, r1, r2, r3 } = geo;
  const usedBlock = geo.blocks.find((b) => b.key === "used");
  return (
    <svg className="o-svg" width={geo.w} height={geo.h} viewBox={`0 0 ${geo.w} ${geo.h}`}>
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
      </defs>

      {[R * 0.93, R * 1.02, R * 1.12].map((r) => (
        <circle key={r} className="o-orbit" cx={cx} cy={cy} r={r} />
      ))}
      {!geo.scanned && (
        <>
          <circle cx={cx} cy={cy} r={(r2[0] + r2[1]) / 2} fill="none" stroke="#fff" strokeOpacity={0.06} strokeWidth={r2[1] - r2[0]} />
          <circle cx={cx} cy={cy} r={(r3[0] + r3[1]) / 2} fill="none" stroke="#fff" strokeOpacity={0.04} strokeWidth={r3[1] - r3[0]} />
        </>
      )}

      {/* inner ring: what the drive holds */}
      {geo.blocks.map((b) => {
        const isTier = b.key === 1 || b.key === 2 || b.key === 3 || b.key === "c";
        const fill = b.key === "free" ? palette.free : b.key === "kept" || b.key === "used" ? "url(#o-kept)" : COL[b.key as Kind];
        const got = isTier ? geo.segs.filter((x) => x.kind !== "item" && x.tier === b.key).reduce((a, x) => a + x.bytes * x.share, 0) : 0;
        const share = isTier && b.bytes ? got / b.bytes : 0;
        const label = b.key === "free" ? "FREE" : b.key === "kept" ? "KEPT" : b.key === "used" ? "USED" : SHORT[b.key as Kind];
        const len = (b.a1 - b.a0) * ((r1[0] + r1[1]) / 2);
        return (
          <g key={String(b.key)} className="o-block" data-tier={isTier || undefined} data-key={String(b.key)} onClick={() => isTier && ready && onTier(b.key as Kind)}>
            {b.key === "free" && <path className="o-glow o-glow-free" d={arc(cx, cy, r1[0], r1[1], b.a0, b.a1)} />}
            <path className="o-main" d={arc(cx, cy, r1[0], r1[1], b.a0, b.a1)} fill={fill} />
            {share > 0 && <path d={arc(cx, cy, r1[0], r1[1], b.a0, b.a0 + (b.a1 - b.a0) * share)} fill="url(#o-amb)" />}
            {!focus && len > label.length * 8 + 16 && (
              <>
                <path id={`o-t-${String(b.key)}`} d={textArc(cx, cy, (r1[0] + r1[1]) / 2 - 3.5, b.a0 + 0.02, b.a1 - 0.02)} fill="none" />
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

      {/* what is used fills in as the scan reads through it */}
      {usedBlock && scanShare > 0 && <path d={arc(cx, cy, r1[0], r1[1], usedBlock.a0, usedBlock.a0 + (usedBlock.a1 - usedBlock.a0) * scanShare)} fill={palette.t1} opacity={0.6} />}

      {/* middle and outer rings: findings, and the things inside them */}
      {geo.segs.map((x) => {
        const parentShare = x.kind === "item" ? (geo.share.get(x.parent!) ?? 0) : x.share;
        return <Slice key={x.id} x={x} geo={geo} out={parentShare > 0 ? geo.pull : 0} onHover={onHover} onPick={onPick} />;
      })}

      {/* names of the bigger findings */}
      {geo.labels.map((l) => {
        const [x1] = point(cx, cy, R * 0.97 + l.out, l.m);
        const x2 = x1 + (l.right ? 24 : -24);
        const col = l.seg.share > 0 ? "#ffa24a" : mix(COL[l.seg.tier], 0.3);
        const tx = x2 + (l.right ? 8 : -8);
        const t = l.seg.title;
        return (
          <g key={`l-${l.seg.id}`} className="o-label" data-gone={l.seg.gone || undefined} data-tier={String(l.seg.tier)} data-picked={l.seg.share > 0 || undefined}>
            <path d={`M${l.x0} ${l.y0}L${x1} ${l.y1}L${x2} ${l.y1}`} fill="none" stroke={col} strokeOpacity={0.7} strokeWidth={1.3} />
            <circle cx={l.x0} cy={l.y0} r={2.6} fill={col} />
            <text x={tx} y={l.y1 - 3} textAnchor={l.right ? "start" : "end"} className="o-lname" fill={l.seg.share > 0 ? "#ffd6a8" : "#e9e3f6"}>
              {t.length > 30 ? `${t.slice(0, 29).trimEnd()}…` : t}
            </text>
            <text x={tx} y={l.y1 + 14} textAnchor={l.right ? "start" : "end"} className="o-lsize" fill={col}>
              {size(l.seg.bytes)}
            </text>
          </g>
        );
      })}

      <circle cx={cx} cy={cy} r={hubR} fill="url(#o-hubfill)" stroke="#fff" strokeOpacity={0.09} />
      <circle cx={cx} cy={cy} r={hubR - 8} fill="none" stroke={palette.free} strokeOpacity={0.16} strokeWidth={2} strokeDasharray="3 6" />
    </svg>
  );
});

const BEAM_S = 2.6;

/**
 * The radar beam: a soft wedge trailing a bright edge, drawn once onto a canvas already cut to the
 * ring, then only turned. Only the trailing wedge is drawn (a third of the circle's area) and nothing
 * masks it, so turning it is one plain picture moved by the graphics card, or cheaply by the
 * processor on a PC without one. A masked full-circle gradient made those PCs drop a quarter of
 * their frames.
 */
function Beam({ R, className, style }: { R: number; className: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(R * dpr);
    c.height = Math.round(R * 1.5 * dpr);
    g.scale(dpr, dpr);
    // The ring's centre is at (R, R) here; angles run clockwise from the top, as in CSS.
    const sweep = g.createConicGradient(-Math.PI / 2, R, R);
    for (const [deg, color] of [
      [0, "rgb(180 165 255 / 0)"],
      [240, "rgb(180 165 255 / 0)"],
      [290, "rgb(180 165 255 / 0.12)"],
      [330, "rgb(186 172 255 / 0.22)"],
      [354, "rgb(198 186 255 / 0.36)"],
      [359, "rgb(226 218 255 / 0.55)"],
      [359.8, "rgb(255 255 255 / 0.8)"],
      [360, "rgb(255 255 255 / 0)"],
    ] as const)
      sweep.addColorStop(deg / 360, color);
    g.fillStyle = sweep;
    g.fillRect(0, 0, R, R * 1.5);
    // Cut to the ring, with soft edges.
    const band = g.createRadialGradient(R, R, 0, R, R, R * 0.9);
    band.addColorStop(0.435 / 0.9, "rgb(0 0 0 / 0)");
    band.addColorStop(0.45 / 0.9, "#000");
    band.addColorStop(0.88 / 0.9, "#000");
    band.addColorStop(1, "rgb(0 0 0 / 0)");
    g.globalCompositeOperation = "destination-in";
    g.fillStyle = band;
    g.fillRect(0, 0, R, R * 1.5);
  }, [R]);
  return <canvas ref={ref} className={className} style={{ width: R, height: R * 1.5, transformOrigin: `${R}px ${R}px`, ...style }} />;
}
const TIERS = [palette.t1, palette.t2, palette.t3];

/** A small, steady set of places on the ring where blips light up as the beam passes. */
function blipSpots(): { a: number; r: number; c: string; s: number }[] {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: 18 }, () => ({ a: rnd() * TAU, r: 0.6 + rnd() * 0.27, c: TIERS[Math.floor(rnd() * 3)], s: 5 + rnd() * 5 }));
}
const BLIPS = blipSpots();

/** When the beam started turning, so the reveal at the end can pick up from where it points. */
let beamStart = 0;
/** Where the beam points now, in degrees clockwise from the top. */
function beamAngle(): number {
  if (!beamStart) return 0;
  return (((performance.now() - beamStart) / (BEAM_S * 1000)) * 360) % 360;
}
/** How long the last sweep takes, painting the results in behind the beam. */
const REVEAL_MS = 1150;

/**
 * While Spacey reads the drive: a radar beam sweeps the rings, blips in the tier colours light up as
 * it passes, and two small satellites drift on the outer orbits. Sorting keeps the same sweep, so
 * nothing jumps. Every piece is a layer the graphics card turns or fades on its own, so the scene
 * costs next to nothing, and it all waits while the window is minimised.
 */
const ScanScene = memo(function ScanScene({ geo }: { geo: Geo }) {
  const { cx, cy, R } = geo;
  useLayoutEffect(() => {
    beamStart = performance.now();
  }, []);
  return (
    <div className="o-scanfx" style={{ left: cx - R, top: cy - R, width: R * 2, height: R * 2 }} aria-hidden>
      {[1.02, 1.12].map((k, i) => (
        <div key={k} className="o-sat" style={{ inset: R - R * k, animationDuration: `${i ? 34 : 22}s` }}>
          <i />
        </div>
      ))}
      <Beam R={R} className="o-beam" style={{ animationDuration: `${BEAM_S}s` }} />
      {BLIPS.map((b, i) => (
        <i
          key={i}
          className="o-blip"
          style={{
            left: R + b.r * R * Math.sin(b.a) - b.s / 2,
            top: R - b.r * R * Math.cos(b.a) - b.s / 2,
            width: b.s,
            height: b.s,
            background: b.c,
            boxShadow: `0 0 ${b.s * 1.6}px ${b.c}`,
            animationDuration: `${BEAM_S}s`,
            animationDelay: `${((((b.a % TAU) + TAU) % TAU) / TAU) * BEAM_S}s`,
          }}
        />
      ))}
    </div>
  );
});

/** The beam's last pass: one turn, from where it was, painting the results in behind its edge. */
function RevealBeam({ geo, from }: { geo: Geo; from: number }) {
  const { cx, cy, R } = geo;
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const beam = box.current?.firstElementChild as HTMLElement | null;
    if (!beam || still()) return;
    // The same frames as the sweep (below), so the edge of the results stays exactly under the beam.
    beam.animate(
      sweepFrames((a, t) => ({ transform: `rotate(${from + a}deg)`, opacity: t < 0.88 ? 1 : 1 - (t - 0.88) / 0.12 })),
      { duration: REVEAL_MS, fill: "both" },
    );
  }, [from]);
  return (
    <div ref={box} className="o-scanfx" style={{ left: cx - R, top: cy - R, width: R * 2, height: R * 2 }} aria-hidden>
      <Beam R={R} className="o-beam o-beam-once" />
    </div>
  );
}

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The sweep's easing, cubic-bezier(.45, .05, .4, 1): how far round it is (0 to 1) at a time (0 to 1). */
function sweepEase(t: number): number {
  const [x1, y1, x2, y2] = [0.45, 0.05, 0.4, 1];
  const bx = (u: number) => 3 * x1 * u * (1 - u) ** 2 + 3 * x2 * u * u * (1 - u) + u ** 3;
  const by = (u: number) => 3 * y1 * u * (1 - u) ** 2 + 3 * y2 * u * u * (1 - u) + u ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (bx(mid) < t) lo = mid;
    else hi = mid;
  }
  return by((lo + hi) / 2);
}
/** One turn and a little more (380°), sampled finely enough that straight steps between samples look like the curve. */
function sweepFrames(frame: (angle: number, t: number) => Keyframe): Keyframe[] {
  const n = 48;
  return Array.from({ length: n + 1 }, (_, i) => ({ ...frame(380 * sweepEase(i / n), i / n), offset: i / n }));
}

/**
 * The results arriving, swept in behind the beam's edge (or, for the scan view, swept away in front of
 * it) without redrawing anything: the old way masked the ring with a turning gradient, which repainted
 * the whole ring on every frame. Here the drawing sits in two half-circle windows, the right half and
 * the left half, each inside a half that turns (the classic pie reveal), with the drawing turned back
 * the other way so it holds still. The graphics card only turns pictures painted once, so every PC
 * plays it the same.
 */
function Sweep({ cx, cy, w, from, out, children }: { cx: number; cy: number; w: number; from: number; out: boolean; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || still()) return;
    const spins = el.querySelectorAll<HTMLElement>(".o-sw-spin");
    const keeps = el.querySelectorAll<HTMLElement>(".o-sw-keep");
    [0, 1].forEach((half) => {
      // How far into this half the edge is (0 to 180°). In, a window opens behind the edge; out, it closes in front of it.
      const turn = (a: number) => {
        const into = Math.min(180, Math.max(0, a - half * 180));
        return out ? into : into - 180;
      };
      spins[half].animate(sweepFrames((a) => ({ transform: `rotate(${turn(a)}deg)` })), { duration: REVEAL_MS, fill: "both" });
      keeps[half].animate(sweepFrames((a) => ({ transform: `rotate(${-turn(a)}deg)` })), { duration: REVEAL_MS, fill: "both" });
    });
  }, [from, out]);
  const origin = `${cx}px ${cy}px`;
  // A half-plane through the centre, reaching well past the drawing so no name beside the ring is cut.
  const halfClip = (left: boolean) => (left ? `inset(-4000px ${w - cx}px -4000px -4000px)` : `inset(-4000px -4000px -4000px ${cx}px)`);
  const half = (left: boolean) => (
    <div className="o-sw-box" style={{ clipPath: halfClip(left) }}>
      <div className="o-sw-box o-sw-spin" style={{ transformOrigin: origin }}>
        <div className="o-sw-box" style={{ clipPath: halfClip(left) }}>
          <div className="o-sw-box o-sw-keep" style={{ transformOrigin: origin }}>
            <div className="o-sw-box" style={{ transform: `rotate(${-from}deg)`, transformOrigin: origin }}>
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
  return (
    <div ref={root} className="o-sw-box" style={{ transform: `rotate(${from}deg)`, transformOrigin: origin }}>
      {half(false)}
      {half(true)}
    </div>
  );
}

interface Props {
  s: Spacey;
  focus: Focus;
  onFocus: (f: Focus) => void;
}

/**
 * The drive as an orbit. The inner ring is what the drive holds (free space, the three tiers,
 * copies, what Spacey keeps); the middle ring is each finding; the thin outer ring is every thing
 * inside a finding. Picked findings are pulled out of orbit. The amber hand sweeps clockwise from
 * the free space and picks the safest things first. A change of view (the whole drive, one tier,
 * the results arriving) is a short zoom: the old ring leaves as the new one comes in.
 */
export function Ring({ s, focus, onFocus }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState({ w: 900, h: 700 });
  const [dragging, setDragging] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setDim({ w: el.clientWidth, h: el.clientHeight }));
    });
    ro.observe(el);
    setDim({ w: el.clientWidth, h: el.clientHeight });
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onFocus(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFocus]);

  // The latest state, for handlers that never change, so slices do not redraw for nothing.
  const sRef = useRef(s);
  sRef.current = s;
  const onPick = useCallback((x: Seg) => {
    const st = sRef.current;
    if (x.kind === "item") st.toggleItems([x.id]);
    else if (x.kind === "copy") st.toggleCopy(x.id);
    else {
      const g = st.groups[x.tier as 1 | 2 | 3].find((q) => q.key === x.id);
      if (g) st.toggleGroup(g);
    }
  }, []);
  const onSegHover = useCallback((x: Seg | null) => hoverStore.set(x ? { kind: x.kind, id: x.id } : null), []);
  const focusRef = useRef(focus);
  focusRef.current = focus;
  const onTier = useCallback((k: Kind) => onFocus(focusRef.current ? null : k), [onFocus]);

  // ---- views: the one showing, and the one leaving while the change plays ----
  const scanned = s.phase === "ready" || s.phase === "cleaning" || s.phase === "report";
  const base = `${focus ?? "all"}|${scanned ? "s" : "u"}`;
  type Layer = { id: number; base: string; focus: Focus; leaving: boolean; dir: "in" | "out" | "appear" | "reveal"; from: number };
  const nextId = useRef(1);
  const [layers, setLayers] = useState<Layer[]>([{ id: 0, base, focus, leaving: false, dir: "appear", from: 0 }]);
  useEffect(() => {
    let wait = SWAP_MS;
    setLayers((prev) => {
      const now = prev.find((l) => !l.leaving);
      if (now && now.base === base) return prev;
      const reveal = !!now && now.base.endsWith("|u") && base.endsWith("|s") && !focus;
      const dir: Layer["dir"] = reveal ? "reveal" : focus && now && !now.focus ? "in" : !focus && now?.focus ? "out" : "appear";
      const from = reveal ? beamAngle() : 0;
      if (reveal) wait = REVEAL_MS + 80;
      return [...prev.filter((l) => !l.leaving).map((l) => ({ ...l, leaving: true, dir, from })), { id: nextId.current++, base, focus, leaving: false, dir, from }];
    });
    const t = window.setTimeout(() => setLayers((prev) => prev.filter((l) => !l.leaving)), wait);
    return () => window.clearTimeout(t);
  }, [base, focus]);

  const scanShare = s.phase === "sorting" ? 1 : s.progress && s.progress.total && s.phase === "scanning" ? s.progress.done / s.progress.total : 0;

  return (
    <div className="o-stage" ref={box} data-dragging={dragging || undefined} data-focus={focus ?? undefined}>
      <Spotlight stage={box} />
      <Legend s={s} focus={focus} onFocus={onFocus} />
      {layers.map((l) => (
        <RingLayer
          key={l.id}
          s={s}
          focus={l.focus}
          view={l.base.endsWith("|s") ? "s" : "u"}
          dir={l.dir}
          from={l.from}
          leaving={l.leaving}
          w={dim.w}
          h={dim.h}
          scanShare={scanShare}
          dragging={dragging}
          setDragging={setDragging}
          onFocus={onFocus}
          onTier={onTier}
          onSegHover={onSegHover}
          onPick={onPick}
          stageRef={box}
        />
      ))}
    </div>
  );
}

interface LayerProps {
  s: Spacey;
  focus: Focus;
  /** What this view is of: the drive being scanned ("u"), or the results ("s"). */
  view: "u" | "s";
  dir: "in" | "out" | "appear" | "reveal";
  /** For a reveal: where the beam pointed when the results arrived, in degrees. */
  from: number;
  leaving: boolean;
  w: number;
  h: number;
  scanShare: number;
  dragging: boolean;
  setDragging: (d: boolean) => void;
  onFocus: (f: Focus) => void;
  onTier: (k: Kind) => void;
  onSegHover: (x: Seg | null) => void;
  onPick: (x: Seg) => void;
  stageRef: RefObject<HTMLDivElement | null>;
}

function RingLayer({ s, focus, view, dir, from, leaving, w, h, scanShare: liveShare, dragging, setDragging, onFocus, onTier, onSegHover, onPick, stageRef }: LayerProps) {
  // A scan view always draws the scan, even while it is wiped away after the results arrive.
  const scanView = view === "u";
  const scanShare = scanView && s.phase !== "idle" && s.phase !== "scanning" ? 1 : liveShare;
  const geo = useMemo(
    () => computeGeo(s, focus, w, h, scanView),
    // Recomputed when picks, findings, progress of a clean or the view change: never on a hover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.groups, s.copies, s.picked, s.pickedCopies, s.done, s.phase, s.free, s.total, s.liveSize, focus, w, h, scanView],
  );
  const { cx, cy, hubR, r3, cand } = geo;
  const cleaning = s.phase === "cleaning";

  // ---- the amber hand: depth <-> angle, through the tiers in order ----
  const tierBlocks = geo.blocks.filter((b) => b.key === 1 || b.key === 2 || b.key === 3 || b.key === "c");
  const keptBlock = geo.blocks.find((b) => b.key === "kept");
  const showHand = !leaving && !focus && geo.scanned && cand > 0 && !cleaning;
  const angleOf = (depth: number) => {
    let d = depth;
    for (const b of tierBlocks) {
      if (d <= b.bytes) return b.a0 + (d / Math.max(1, b.bytes)) * (b.a1 - b.a0);
      d -= b.bytes;
    }
    return tierBlocks.length ? tierBlocks[tierBlocks.length - 1].a1 : START;
  };
  const depthOf = (angle: number) => {
    let a = angle;
    const start = geo.blocks[0]?.a0 ?? START;
    while (a < start) a += TAU;
    while (a >= start + TAU) a -= TAU;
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
    const r = stageRef.current!.getBoundingClientRect();
    return Math.atan2(e.clientX - r.left - cx, -(e.clientY - r.top - cy));
  };
  const down = (e: PointerEvent<SVGElement>) => {
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragging(true);
    s.setDepth(depthOf(toAngle(e)));
  };
  const move = (e: PointerEvent<SVGElement>) => dragging && s.setDepth(depthOf(toAngle(e)));

  // The results sweep in once; afterwards the drawing is a single plain copy again.
  const [sweptAt, setSweptAt] = useState("");
  const sweepKey = dir === "reveal" ? `${from}|${leaving}` : "";
  useEffect(() => {
    if (!sweepKey) return;
    const t = window.setTimeout(() => setSweptAt(sweepKey), REVEAL_MS + 40);
    return () => window.clearTimeout(t);
  }, [sweepKey]);
  // Without a graphics card the same sweep is drawn with a mask instead (see graphics.ts and the CSS).
  const sweeping = !!sweepKey && sweptAt !== sweepKey && !softwareGraphics();
  const art = (
    <>
      <RingSvg geo={geo} focus={focus} ready={s.ready} onHover={onSegHover} onPick={onPick} onTier={onTier} scanShare={scanShare} />
        {showHand && (
        <svg className="o-handsvg" width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
          {/* drawn pointing up, then turned, so it glides from one pick to the next */}
          <g className="o-hand-rot" style={{ transform: `rotate(${(handA * 180) / Math.PI}deg)`, transformOrigin: `${cx}px ${cy}px` }}>
            <g className="o-hand" onPointerDown={down} onPointerMove={move} onPointerUp={() => setDragging(false)} onPointerCancel={() => setDragging(false)}>
              <line x1={cx} y1={cy - hubR - 2} x2={cx} y2={cy - r3[1] - 14} stroke="transparent" strokeWidth={24} />
              <line x1={cx} y1={cy - hubR - 2} x2={cx} y2={cy - r3[1] - 14} className="o-hand-halo" />
              <line x1={cx} y1={cy - hubR - 2} x2={cx} y2={cy - r3[1] - 14} className="o-hand-line" />
              <circle cx={cx} cy={cy - r3[1] - 30} r={19} className="o-knob-halo" />
              <circle cx={cx} cy={cy - r3[1] - 30} r={15} className="o-knob" />
              <path d={`M${cx - 3} ${cy - r3[1] - 35}l-4 5 4 5M${cx + 3} ${cy - r3[1] - 35}l4 5 -4 5`} className="o-knob-mark" />
            </g>
          </g>
        </svg>
      )}
    </>
  );

  return (
    <div className="o-layer" data-dir={dir} data-leaving={leaving || undefined} style={{ ["--from" as string]: `${from}deg` }}>
      {/* The drawing is swept in (or out) by the beam; the centre crossfades instead. */}
      <div className="o-art">{sweeping ? (
        <Sweep cx={cx} cy={cy} w={w} from={from} out={leaving}>
          {art}
        </Sweep>
      ) : (
        art
      )}</div>
      {!geo.scanned && !leaving && (s.phase === "scanning" || s.phase === "sorting") && <ScanScene geo={geo} />}
      {dir === "reveal" && !leaving && <RevealBeam geo={geo} from={from} />}
      <div className="o-hub" style={{ left: cx - hubR * 0.86, top: cy - hubR * 0.86, width: hubR * 1.72, height: hubR * 1.72, fontSize: hubR / 9 }}>
        <Hub s={s} geo={geo} focus={focus} active={!leaving} scanView={scanView} onFocus={onFocus} />
      </div>
    </div>
  );
}

/** The centre of the ring: what the pointer is on, or else the drive. The only part that redraws on a hover. */
function Hub({ s, geo, focus, active, scanView, onFocus }: { s: Spacey; geo: Geo; focus: Focus; active: boolean; scanView: boolean; onFocus: (f: Focus) => void }) {
  const hoverId = useHover((h) => (active && h && (h.kind === "group" || h.kind === "item" || h.kind === "copy") ? h.id : null));
  const { hubR, kept, bytesOf } = geo;
  const drive = driveName(s.root);
  const cleaning = s.phase === "cleaning";
  const hoverSeg = hoverId ? geo.segs.find((x) => x.id === hoverId) : null;
  const legendKey = useHover((h) => (active && h && (h.kind === "tier" || h.kind === "free" || h.kind === "kept" || h.kind === "ticked") ? (h.kind === "tier" ? `tier:${h.id}` : h.kind) : null));
  let hub: ReactNode;
  let hubKey = "drive";
  if (s.phase === "idle") {
    hubKey = "idle";
    hub = (
      <>
        <span className="o-kicker">FREE ON {drive}</span>
        <Count bytes={s.free} />
        <button type="button" className="o-scan" onClick={() => s.startScan(s.root)}>
          Scan {drive}
        </button>
      </>
    );
  } else if (s.phase === "scanning" || s.phase === "sorting" || scanView) {
    hubKey = "scan";
    hubKey = s.phase === "scanning" ? "scanning" : "sorting";
    hub =
      s.phase !== "scanning" ? (
        <>
          <span className="o-kicker">SORTING</span>
          <span className="o-sortdots" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          <span className="o-hub-title">Into three tiers</span>
          <span className="o-hub-note">Safe, small cost, and the ones you decide</span>
        </>
      ) : (
        <>
          <span className="o-kicker">LOOKING THROUGH {drive}</span>
          {/* Steps with each update of the scan, rather than running every frame. */}
          <Big bytes={s.progress?.done ?? 0} />
          <span className="o-hub-note">
            of {size(s.progress?.total ?? Math.max(0, s.total - s.free))}
            {s.progress?.label ? ` · ${Number(s.progress.label).toLocaleString()} files` : ""}
          </span>
        </>
      );
  } else if (cleaning) {
    hubKey = "clean";
    hub = (
      <>
        <span className="o-kicker o-amber">FREEING UP</span>
        <Count bytes={s.free} />
        <span className="o-hub-note">
          free on {drive} · {s.progress ? `${s.progress.done} of ${s.progress.total}` : "starting"}
        </span>
      </>
    );
  } else if (legendKey && geo.scanned) {
    hubKey = `legend-${legendKey}`;
    const t = legendKey.startsWith("tier:") ? (legendKey.slice(5) === "c" ? "c" : (Number(legendKey.slice(5)) as 1 | 2 | 3)) : null;
    const info =
      legendKey === "free"
        ? { k: "FREE", c: palette.free, bytes: s.free, note: `Empty space on ${drive}. It grows as you free things.` }
        : legendKey === "kept"
          ? { k: "KEPT", c: "#a39ab8", bytes: kept, note: `${SYSTEM}, your apps and your files. Spacey never touches these.` }
          : legendKey === "ticked"
            ? { k: "TICKED", c: "#ffa24a", bytes: s.pickedBytes, note: "What you chose to delete. Hold the button to free it." }
            : { k: SHORT[t!], c: COL[t!], bytes: bytesOf[t!], note: t === "c" ? "Files you have more than once. One copy always stays." : TIER_DESC[t as 1 | 2 | 3] };
    hub = (
      <>
        <span className="o-kicker" style={{ color: info.c }}>
          {info.k}
        </span>
        <Big bytes={info.bytes} />
        <span className="o-hub-note">{info.note}</span>
        {t && <span className="o-hub-act">Click it to zoom in</span>}
      </>
    );
  } else if (hoverSeg) {
    hubKey = hoverSeg.id;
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
    hubKey = `focus-${focus}`;
    const ids = focus === "c" ? s.copies.map((x) => x.id) : s.groups[focus].flatMap((x) => x.items.map((i) => i.id));
    const allOn = ids.length > 0 && ids.every((id) => (focus === "c" ? s.pickedCopies.has(id) : s.picked.has(id)));
    const got = focus === "c" ? s.copies.filter((x) => s.pickedCopies.has(x.id)).reduce((a, x) => a + s.liveSize(x.id), 0) : s.groups[focus].reduce((a, x) => a + x.items.filter((i) => s.picked.has(i.id)).reduce((b, i) => b + s.liveSize(i.id), 0), 0);
    hub = (
      <>
        <span className="o-kicker" style={{ color: COL[focus] }}>
          {focus === "c" ? "DUPLICATES" : `TIER ${focus}`}
        </span>
        <span className="o-hub-name">{NAME[focus]}</span>
        <Big bytes={bytesOf[focus]} />
        <span className="o-hub-note">{focus === "c" ? `One copy stays. The rest go to the ${BIN}.` : TIER_DESC[focus]}</span>
        {got > 0 && <span className="o-hub-act o-amber">{size(got)} ticked here</span>}
        <span className="o-hub-buttons">
          <button type="button" className="o-pill" data-on={allOn || undefined} onClick={() => (focus === "c" ? s.copies.forEach((x) => s.toggleCopy(x.id, !allOn)) : s.toggleItems(ids, !allOn))}>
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
        <Count bytes={s.free} />
        {s.pickedBytes > 0 ? (
          <span className="o-hub-after">
            → <b><CountText bytes={s.free + s.pickedBytes} /></b> after freeing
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

  return (
    <div key={hubKey} className="o-hub-in">
      {hub}
    </div>
  );
}
