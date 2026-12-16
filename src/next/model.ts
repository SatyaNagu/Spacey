// The shape of what Spacey found, for the redesigned screen: numbered rows, and the order the
// amber marker takes things in.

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
