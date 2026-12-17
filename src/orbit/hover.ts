// What the pointer is on, shared by the ring, its centre and the list.
//
// Kept outside React state on purpose: a change wakes only the few pieces that care (the slice
// being lit, the row being lit, the centre), never the whole screen. On a slow PC that is the
// difference between a smooth sweep of the pointer and a stutter.

import { useSyncExternalStore } from "react";

export type Hover = { kind: "group" | "item" | "copy" | "tier" | "free" | "kept" | "ticked"; id: string } | null;

let current: Hover = null;
const listeners = new Set<() => void>();

export const hoverStore = {
  get: (): Hover => current,
  set(next: Hover): void {
    if (next === current || (next && current && next.id === current.id && next.kind === current.kind)) return;
    current = next;
    for (const l of listeners) l();
  },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

/** A piece of what the pointer is on. Return a plain value, so a piece redraws only when its answer changes. */
export function useHover<T extends string | number | boolean | null>(pick: (h: Hover) => T): T {
  return useSyncExternalStore(hoverStore.subscribe, () => pick(current));
}
