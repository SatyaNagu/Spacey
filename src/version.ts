/** The running version, and whether this computer has just been updated to it. */
export const VERSION = __APP_VERSION__;

const SEEN_KEY = "spacey:seen-version";

/** A version's three numbers. Each one rides on a tier chevron in the version mark. */
export const parts = (v: string) => [0, 1, 2].map((i) => v.split(".")[i] ?? "0");

/** What each version brought, newest first: the lines an update note shows. Keep them short and plain. */
const NEWS: { version: string; lines: string[] }[] = [
  {
    version: "0.3.0",
    lines: [
      "Spacey now runs on a Mac too, with its own cleanup rules",
      "Finds Xcode build files, simulators, phone backups and app caches",
      "Duplicates go to the Trash on a Mac, so you can get them back",
    ],
  },
  {
    version: "0.2.0",
    lines: [
      "Your drive is now an orbit: point at any part to see what it is",
      "Tick what to delete from a list of every finding and everything inside it",
      "A radar scan that paints in what it finds",
      "Smoother, and lighter on slower PCs",
    ],
  },
  {
    version: "0.1.0",
    lines: [
      "Scans a drive and sorts what it can free into three tiers",
      "Finds files you have more than once",
      "Says what it could not free, and finishes the rest with admin permission",
    ],
  },
];

/** Compares two versions number by number: below zero when `a` is the older one. */
function compare(a: string, b: string): number {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

export interface Update {
  /** The version this computer ran before. */
  from: string;
  /** What is new since then, newest first. */
  lines: string[];
}

// Worked out once, as the app starts. A first install has nothing to be told: it is noted as seen at once.
const PENDING: Update | null = (() => {
  try {
    const seen = localStorage.getItem(SEEN_KEY);
    if (seen === VERSION) return null;
    if (seen === null) {
      localStorage.setItem(SEEN_KEY, VERSION);
      return null;
    }
    const lines = NEWS.filter((n) => compare(n.version, VERSION) <= 0 && compare(n.version, seen) > 0)
      .flatMap((n) => n.lines)
      .slice(0, 4);
    return { from: seen, lines };
  } catch {
    return null;
  }
})();

let acknowledged = false;

/** The update to tell the user about, or null: none, or already acknowledged. */
export function pendingUpdate(): Update | null {
  return acknowledged ? null : PENDING;
}

/** The user has seen the note: it never shows again for this version. */
export function acknowledgeUpdate(): void {
  acknowledged = true;
  try {
    localStorage.setItem(SEEN_KEY, VERSION);
  } catch {
    // Nothing to do: the note will show once more on the next start.
  }
}
