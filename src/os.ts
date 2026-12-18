// The words that differ between Windows and a Mac. The screen is the same on both.
export const onMac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform || navigator.userAgent);

/** Where deleted things go first. */
export const BIN = onMac ? "Trash" : "Recycle Bin";

/** The system that sometimes says no. */
export const SYSTEM = onMac ? "macOS" : "Windows";

/** "C:\" becomes "C:". On a Mac, "/" is the start-up disk and "/Volumes/Backup" is "Backup". */
export function driveName(root: string): string {
  if (root === "/") return "Macintosh HD";
  if (root.startsWith("/Volumes/")) return root.slice("/Volumes/".length);
  return root.replace(/\\$/, "");
}
