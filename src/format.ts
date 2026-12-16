// Sizes and words the way a person says them.

const KB = 1024;
const MB = KB * 1024;
const GB = MB * 1024;
const TB = GB * 1024;

/** 58.8 GB, 640 MB, 12 KB. Same units as File Explorer. */
export function size(bytes: number): string {
  const [n, u] = sizeParts(bytes);
  return `${n} ${u}`;
}

export function sizeParts(bytes: number): [string, string] {
  const b = Math.max(0, bytes);
  if (b >= TB) return [(b / TB).toFixed(2), "TB"];
  if (b >= GB * 99.95) return [(b / GB).toFixed(0), "GB"];
  if (b >= GB * 0.995) return [(b / GB).toFixed(1), "GB"];
  if (b >= MB) return [(b / MB).toFixed(0), "MB"];
  if (b >= KB) return [(b / KB).toFixed(0), "KB"];
  return [b.toFixed(0), "B"];
}

/** "Jun 2025". */
export function month(ts: number): string {
  if (!ts) return "never";
  return new Date(ts * 1000).toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "1–3, 5, 8–9" from [1,2,3,5,8,9]. */
export function ranges(nums: number[]): string {
  const s = [...new Set(nums)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${s[i]}–${s[j]}` : `${s[i]}`);
    i = j;
  }
  return out.join(", ");
}

/** The last two parts of a path, enough to recognise it: "…\Local\Temp". */
export function shortPath(p: string): string {
  const parts = p.split("\\").filter(Boolean);
  if (parts.length <= 4) return p;
  return `${parts[0]}\\…\\${parts.slice(-3).join("\\")}`;
}

export const TIER_NAME = { 1: "Safe to delete", 2: "Safe, with a small cost", 3: "You decide" } as const;
export const TIER_SHORT = { 1: "Safe", 2: "Small cost", 3: "You decide" } as const;
/** One line under each tier name, so a first-time user knows what deleting it means. */
export const TIER_DESC = {
  1: "Leftovers and temporary files. Nothing you made.",
  2: "Safe, but something may download again or open slower once.",
  3: "Things you might still use. Look before you pick.",
} as const;
