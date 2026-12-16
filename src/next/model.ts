// The shape of what Spacey found, for the redesigned screen: numbered rows, the order the line takes
// things in, and how the drive column is laid out.

import type { DupSet, Group, Item } from "../types";

export const extra = (d: DupSet) => d.each * (d.copies.length - 1);

/** Items of a tier gathered into numbered rows, biggest first. */
export function groupItems(items: Item[]): Record<1 | 2 | 3, Group[]> {
  const out: Record<1 | 2 | 3, Group[]> = { 1: [], 2: [], 3: [] };
  for (const tier of [1, 2, 3] as const) {
    const byName = new Map<string, Item[]>();
    for (const i of items) if (i.tier === tier) byName.set(i.group, [...(byName.get(i.group) ?? []), i]);
    out[tier] = [...byName.entries()]
      .map(([name, list]) => ({ key: `${tier}:${name}`, tier, number: 0, name, size: list.reduce((s, i) => s + i.size, 0), items: list.sort((a, b) => b.size - a.size) }))
      .sort((a, b) => b.size - a.size)
      .map((g, n) => ({ ...g, number: n + 1 }));
  }
  return out;
}

/** One thing the line can take: an item, or a set of copies. */
export interface Unit {
  kind: "item" | "copy";
  id: string;
  size: number;
}

/**
 * The order the line takes things in, top of the column first: tier 1, then 2, then 3, then copies;
 * inside a tier the rows in their numbered order, and inside a row the biggest things first.
 */
export function lineOrder(groups: Record<1 | 2 | 3, Group[]>, copies: DupSet[]): Unit[] {
  const units: Unit[] = [];
  for (const tier of [1, 2, 3] as const) for (const g of groups[tier]) for (const i of g.items) units.push({ kind: "item", id: i.id, size: i.size });
  for (const d of copies) units.push({ kind: "copy", id: d.id, size: extra(d) });
  return units;
}

/** Everything the line holds when pulled down by `depth` bytes: whole things only, to the nearest edge. */
export function takeTo(units: Unit[], depth: number): { items: Set<string>; copies: Set<string>; bytes: number } {
  const items = new Set<string>();
  const copies = new Set<string>();
  let bytes = 0;
  for (const u of units) {
    if (bytes + u.size / 2 > depth) break;
    bytes += u.size;
    (u.kind === "item" ? items : copies).add(u.id);
  }
  return { items, copies, bytes };
}

/** A band of the column, top to bottom. */
export interface Band {
  key: string;
  kind: "free" | 1 | 2 | 3 | "copies" | "kept";
  bytes: number;
  top: number;
  height: number;
}

export interface Layout {
  bands: Band[];
  /** Pixels per byte inside the tiers, where the line moves. */
  scale: number;
  /** Where the tiers start: the drive's surface. */
  surface: number;
  /** Where the tiers end and the kept part begins. */
  floor: number;
}

/**
 * The column, top to bottom: free space, the three tiers, copies, then what Spacey keeps. The kept
 * part is folded into a short band, and very large free space is eased, so the things you can free
 * get the room. Inside the tiers the scale is exact, so the line's depth is the amount it frees.
 */
export function layoutColumn(height: number, free: number, tiers: [number, number, number], copies: number, kept: number): Layout {
  const candidates = tiers[0] + tiers[1] + tiers[2] + copies;
  const keptH = candidates > 0 ? Math.max(56, Math.min(120, height * 0.13)) : 0;
  const room = Math.max(40, height - keptH - (candidates > 0 ? 10 : 0));
  // Free space counts in full up to 1.6 times what can be freed; past that it is eased.
  const cap = Math.max(candidates * 1.6, 1);
  const freeShown = candidates > 0 ? (free > cap ? cap + (free - cap) * 0.2 : free) : free;
  const shownTotal = freeShown + (candidates > 0 ? candidates : kept);
  const scale = room / Math.max(1, shownTotal);
  const bands: Band[] = [];
  let y = 0;
  const push = (key: string, kind: Band["kind"], bytes: number, h: number) => {
    bands.push({ key, kind, bytes, top: y, height: h });
    y += h;
  };
  push("free", "free", free, freeShown * scale);
  const surface = y;
  if (candidates > 0) {
    push("t1", 1, tiers[0], tiers[0] * scale);
    push("t2", 2, tiers[1], tiers[1] * scale);
    push("t3", 3, tiers[2], tiers[2] * scale);
    push("copies", "copies", copies, copies * scale);
    const floor = y;
    y += 10;
    push("kept", "kept", kept, keptH);
    return { bands, scale, surface, floor };
  }
  // Before a scan: just what is used, at the same scale as the free space.
  push("kept", "kept", kept, kept * scale);
  return { bands, scale, surface, floor: y };
}
