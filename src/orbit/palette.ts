// The colours of the three tiers, the copies and free space, in one place. The amber of picked
// things is never part of a palette: it stays the one colour that means "chosen".
// ?palette=deep (or ocean, signal, rose, aurora) in the address shows another palette.

export interface Palette {
  name: string;
  t1: string;
  t2: string;
  t3: string;
  copies: string;
  free: string;
}

export const PALETTES: Record<string, Palette> = {
  current: { name: "Current", t1: "#b4a5ff", t2: "#ff4f7b", t3: "#7aa2ff", copies: "#d8d0ea", free: "#5ee0c1" },
  deep: { name: "Deep Space", t1: "#cdc4ff", t2: "#8f7bff", t3: "#5a47d9", copies: "#e4def5", free: "#5ee0c1" },
  ocean: { name: "Ocean", t1: "#a8d8ff", t2: "#5aa2ff", t3: "#3a5fd8", copies: "#dbe6f5", free: "#5ee0c1" },
  signal: { name: "Signal", t1: "#7fdd9b", t2: "#f2cf63", t3: "#ff8578", copies: "#dcd6e8", free: "#8fd0ff" },
  rose: { name: "Rose Quartz", t1: "#f4c6d7", t2: "#d68bb0", t3: "#8f78b8", copies: "#e8dde6", free: "#5ee0c1" },
  aurora: { name: "Aurora", t1: "#86e8ff", t2: "#9d8cff", t3: "#e08cff", copies: "#dcd6ee", free: "#eef3ff" },
};

const key = typeof location !== "undefined" ? new URLSearchParams(location.search).get("palette") ?? "current" : "current";
export const palette: Palette = PALETTES[key] ?? PALETTES.current;

/** The tier colours by tier, as the ring and the list use them. */
export const TIER_COL = { 1: palette.t1, 2: palette.t2, 3: palette.t3, c: palette.copies } as const;

/**
 * Shares the palette with the orbit's own styles, under names only the orbit uses, so the rest of
 * the app (links, drive buttons, the version tiles, the background) keeps its colours.
 */
export function applyPalette(): void {
  const root = document.documentElement.style;
  root.setProperty("--o1", palette.t1);
  root.setProperty("--o2", palette.t2);
  root.setProperty("--o3", palette.t3);
  root.setProperty("--free", palette.free);
}
