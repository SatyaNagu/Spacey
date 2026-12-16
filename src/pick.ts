// Reads picks typed the way people write them in a message:
//   "1: 2-9"   "Tier 3: 1, 4, 6"   "t2 2,3 t3 1"   "2.4"   "c1-3" (copies)   "1: all"

export interface Picks {
  /** Tier number to the row numbers picked in it. Tier 0 is copies. */
  rows: Map<number, Set<number>>;
  /** Tiers where "all" was written. */
  all: Set<number>;
  ok: boolean;
}

export function parsePicks(text: string): Picks {
  const rows = new Map<number, Set<number>>();
  const all = new Set<number>();
  let tier: number | null = null;
  let ok = true;
  const add = (t: number, n: number) => {
    if (!rows.has(t)) rows.set(t, new Set());
    rows.get(t)!.add(n);
  };
  // Separate "t2", "tier 2", "2:", "c" and "c3" from the numbers that follow them.
  const src = text
    .toLowerCase()
    .replace(/tier\s*/g, "t")
    .replace(/copies|copy/g, "c")
    .replace(/\bc\s*:/g, " c ")
    .replace(/[–—]/g, "-")
    .replace(/\bt\s*([0-3])\s*:?/g, " t$1 ")
    .replace(/(^|[\s,;])(\d+)\s*:/g, "$1 t$2 ")
    .replace(/\bc\s*(?=\d)/g, "c ");
  for (const raw of src.split(/[\s,;/]+/)) {
    const tok = raw.trim();
    if (!tok) continue;
    let m: RegExpMatchArray | null;
    if ((m = tok.match(/^t([0-3])$/))) {
      tier = Number(m[1]);
    } else if (tok === "c") {
      tier = 0;
    } else if (tok === "all") {
      if (tier === null) ok = false;
      else all.add(tier);
    } else if ((m = tok.match(/^([1-3])\.(\d+)$/))) {
      add(Number(m[1]), Number(m[2]));
    } else if ((m = tok.match(/^(\d+)-(\d+)$/))) {
      if (tier === null) {
        ok = false;
        continue;
      }
      const [a, b] = [Number(m[1]), Number(m[2])].sort((x, y) => x - y);
      for (let n = a; n <= b && n - a < 500; n++) add(tier, n);
    } else if ((m = tok.match(/^(\d+)$/))) {
      if (tier === null) ok = false;
      else add(tier, Number(m[1]));
    } else {
      ok = false;
    }
  }
  return { rows, all, ok: ok && (rows.size > 0 || all.size > 0) };
}
