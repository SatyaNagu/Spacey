// The one door to the engine. In the desktop app it talks to Rust; in a browser it runs the
// made-up drive in demo.ts, so the screen can be built and checked without touching a disk.

import type { Current, Drive, DupSet, ItemReport, Progress, Report, ScanResult } from "./types";
import { demo } from "./demo";

export interface Api {
  live: boolean;
  drives(): Promise<Drive[]>;
  scan(root: string, onProgress: (p: Progress) => void): Promise<ScanResult>;
  cancel(): Promise<void>;
  findCopies(onProgress: (p: Progress) => void): Promise<DupSet[]>;
  clean(ids: string[], copyIds: string[], onProgress: (p: Progress) => void, onItem: (r: ItemReport) => void): Promise<Report>;
  finishAsAdmin(): Promise<Report>;
  checkFinished(): Promise<Report | null>;
  current(): Promise<Current | null>;
  reveal(path: string): Promise<void>;
}

const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function tauriApi(): Promise<Api> {
  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");
  // One progress listener for the whole app; each call points it where it wants.
  let progressSink: ((p: Progress) => void) | null = null;
  let itemSink: ((r: ItemReport) => void) | null = null;
  await listen<Progress>("progress", (e) => progressSink?.(e.payload));
  await listen<ItemReport>("item-done", (e) => itemSink?.(e.payload));
  const withProgress = async <T>(sink: (p: Progress) => void, run: () => Promise<T>): Promise<T> => {
    progressSink = sink;
    try {
      return await run();
    } finally {
      progressSink = null;
    }
  };
  return {
    live: true,
    drives: () => invoke("drives"),
    scan: (root, onProgress) => withProgress(onProgress, () => invoke("scan", { root })),
    cancel: () => invoke("cancel"),
    findCopies: (onProgress) => withProgress(onProgress, () => invoke("find_copies")),
    clean: async (ids, copyIds, onProgress, onItem) => {
      itemSink = onItem;
      try {
        return await withProgress(onProgress, () => invoke("clean", { ids, copyIds }));
      } finally {
        itemSink = null;
      }
    },
    finishAsAdmin: () => invoke("finish_as_admin"),
    checkFinished: () => invoke("check_finished"),
    current: () => invoke("current"),
    reveal: (path) => invoke("reveal", { path }),
  };
}

export const api: Promise<Api> = inTauri ? tauriApi() : Promise.resolve(demo);
