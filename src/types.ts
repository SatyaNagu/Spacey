// What the engine sends. Mirrors src-tauri/src/engine/types.rs.

export type Action = "delete" | "dockerPrune" | "hibernateOff" | "emptyRecycleBin" | "wslUnregister";

export interface Target {
  path: string;
  size: number;
  contentsOnly: boolean;
  keepPrefix?: string | null;
}

export interface Item {
  id: string;
  tier: 1 | 2 | 3;
  group: string;
  title: string;
  note: string;
  targets: Target[];
  size: number;
  newest: number;
  action: Action;
  needsAdmin: boolean;
  holdsData: boolean;
  arg?: string | null;
}

export interface Copy {
  path: string;
  modified: number;
}

export interface DupSet {
  id: string;
  folder: boolean;
  name: string;
  each: number;
  copies: Copy[];
}

export interface Drive {
  root: string;
  label: string;
  total: number;
  free: number;
  system: boolean;
}

export interface ScanResult {
  root: string;
  total: number;
  free: number;
  counted: number;
  files: number;
  unreadable: number;
  items: Item[];
  tookMs: number;
  elevated: boolean;
}

export interface Progress {
  phase: "scan" | "sort" | "copies" | "clean";
  done: number;
  total: number;
  label: string;
}

export interface Reason {
  kind: "admin" | "inUse" | "docker" | "kept" | "cancelled" | "other";
  text: string;
  apps: string[];
  paths: string[];
  bytes: number;
}

export interface ItemReport {
  id: string;
  title: string;
  group: string;
  tier: number;
  expected: number;
  cleared: number;
  left: number;
  reasons: Reason[];
  recycled: boolean;
}

export interface Report {
  expected: number;
  cleared: number;
  left: number;
  recycled: number;
  freeBefore: number;
  freeAfter: number;
  items: ItemReport[];
  adminCanFinish: boolean;
  finishCommand?: string | null;
  finishedAsAdmin: boolean;
}

export interface Current {
  items: Item[];
  dupes: DupSet[];
  free: number;
}

/** One numbered row in a tier: the items that share a group. */
export interface Group {
  key: string;
  tier: 1 | 2 | 3;
  number: number;
  name: string;
  size: number;
  items: Item[];
}
