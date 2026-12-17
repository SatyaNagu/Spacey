import { useEffect, useId, type RefObject } from "react";
import { size } from "../format";
import type { Spacey } from "../next/useSpacey";
import { hoverStore, useHover } from "./hover";
import { palette, TIER_COL } from "./palette";
import type { Focus } from "./Ring";

type Key = { id: string; label: string; fill: "free" | "kept" | "ticked" | string; kind: "free" | "kept" | "tier" | "ticked"; tier?: 1 | 2 | 3 | "c" };

/** A key's swatch is a small slice of a ring, the same shape as the pieces it names. */
function Swatch({ fill }: { fill: Key["fill"] }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const d = "M3.5 13.2A14 14 0 0 1 24.5 13.2L20.6 15.9A9.6 9.6 0 0 0 7.4 15.9Z";
  return (
    <svg viewBox="0 0 28 18" aria-hidden>
      <defs>
        <pattern id={`k${id}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="#2a2140" />
          <rect width="2" height="5" fill="#4a3d66" />
        </pattern>
        <pattern id={`t${id}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="#ffad5c" />
          <rect width="2.2" height="5" fill="#e07a2c" />
        </pattern>
      </defs>
      <path d={d} fill={fill === "kept" ? `url(#k${id})` : fill === "ticked" ? `url(#t${id})` : fill === "free" ? palette.free : fill} stroke={fill === "kept" ? "#5a4d78" : "none"} strokeWidth={0.8} />
    </svg>
  );
}

/** Lights up, on the ring, the part the pointer is on in the legend or the list: everything else dims. */
export function Spotlight({ stage }: { stage: RefObject<HTMLDivElement | null> }) {
  const spot = useHover((h) => (h && (h.kind === "tier" || h.kind === "free" || h.kind === "kept" || h.kind === "ticked") ? (h.kind === "tier" ? h.id : h.kind) : null));
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    if (spot) el.dataset.spot = spot;
    else delete el.dataset.spot;
  }, [spot, stage]);
  return null;
}

/**
 * What the ring's colours mean, made of the ring's own pieces. Point at a key and that part of the
 * ring lights up while the centre explains it; a tier's key zooms the ring into that tier. The amber
 * key for ticked things only appears once something is ticked, and keeps the running total.
 */
export function Legend({ s, focus, onFocus }: { s: Spacey; focus: Focus; onFocus: (f: Focus) => void }) {
  const scanned = s.phase === "ready" || s.phase === "cleaning" || s.phase === "report";
  const keys: Key[] = scanned
    ? [
        { id: "free", label: "Free", fill: "free", kind: "free" },
        { id: "1", label: "Safe", fill: TIER_COL[1], kind: "tier", tier: 1 },
        { id: "2", label: "Small cost", fill: TIER_COL[2], kind: "tier", tier: 2 },
        { id: "3", label: "You decide", fill: TIER_COL[3], kind: "tier", tier: 3 },
        ...(s.copies.length ? [{ id: "c", label: "Copies", fill: TIER_COL.c, kind: "tier" as const, tier: "c" as const }] : []),
        { id: "kept", label: "Kept", fill: "kept", kind: "kept" },
      ]
    : [
        { id: "free", label: "Free", fill: "free", kind: "free" },
        { id: "kept", label: "Used", fill: "kept", kind: "kept" },
      ];
  const ticked = scanned && s.pickedCount > 0 && s.phase !== "cleaning";
  return (
    <div className="o-legend" role="list" aria-label="What the colours mean">
      {keys.map((k) => (
        <button
          key={k.id}
          type="button"
          role="listitem"
          className="o-key"
          data-zoom={(k.tier && s.ready) || undefined}
          data-on={(k.tier && focus === k.tier) || undefined}
          style={{ ["--c" as string]: k.fill === "free" ? palette.free : k.fill === "kept" ? "#a39ab8" : k.fill }}
          onMouseEnter={() => hoverStore.set({ kind: k.kind, id: k.id })}
          onMouseLeave={() => hoverStore.set(null)}
          onFocus={() => hoverStore.set({ kind: k.kind, id: k.id })}
          onBlur={() => hoverStore.set(null)}
          onClick={() => k.tier && s.ready && onFocus(focus === k.tier ? null : k.tier)}
          title={k.tier ? (focus === k.tier ? "Back to the whole drive" : "Zoom the ring into this tier") : undefined}
        >
          <Swatch fill={k.fill} />
          {k.label}
        </button>
      ))}
      {ticked && (
        <button
          type="button"
          role="listitem"
          className="o-key o-key-ticked"
          style={{ ["--c" as string]: "#ffa24a" }}
          onMouseEnter={() => hoverStore.set({ kind: "ticked", id: "ticked" })}
          onMouseLeave={() => hoverStore.set(null)}
          onFocus={() => hoverStore.set({ kind: "ticked", id: "ticked" })}
          onBlur={() => hoverStore.set(null)}
        >
          <Swatch fill="ticked" />
          Ticked
          <b>{size(s.pickedBytes)}</b>
        </button>
      )}
    </div>
  );
}
