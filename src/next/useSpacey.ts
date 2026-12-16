// Everything Spacey does, without a screen: drives, scan, duplicates, picking, freeing, the report and
// the admin finish. Each new look (the board, the orbit) draws its own screen on top of this.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api as apiPromise, type Api } from "../api";
import { hideSplash } from "../splash";
import { parsePicks } from "../pick";
import type { Drive, DupSet, Group, Item, ItemReport, Progress, Report, ScanResult } from "../types";
import { extra, groupItems, lineOrder, takeTo } from "./model";

export type Phase = "idle" | "scanning" | "sorting" | "ready" | "cleaning" | "report";
export type AdminState = "idle" | "waiting" | "cancelled" | "failed";

/** How free the drive will be, as a colour: calm teal with room to spare, warming to rose when nearly full. */
export function airColour(freeShare: number): string {
  const stops: [number, [number, number, number]][] = [
    [0.04, [255, 79, 123]],
    [0.12, [255, 162, 74]],
    [0.24, [94, 224, 193]],
  ];
  const s = Math.min(Math.max(freeShare, stops[0][0]), stops[2][0]);
  const i = s < stops[1][0] ? 0 : 1;
  const [a, ca] = stops[i];
  const [b, cb] = stops[i + 1];
  const t = (s - a) / (b - a);
  return `rgb(${ca.map((v, k) => Math.round(v + (cb[k] - v) * t)).join(" ")})`;
}

export function useSpacey() {
  const [api, setApi] = useState<Api | null>(null);
  const [drives, setDrives] = useState<Drive[]>([]);
  const [root, setRoot] = useState("C:\\");
  const [phase, setPhase] = useState<Phase>("idle");
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [dupes, setDupes] = useState<DupSet[] | null>(null);
  const [free, setFree] = useState(0);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [copyProgress, setCopyProgress] = useState<Progress | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [pickedCopies, setPickedCopies] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<Map<string, ItemReport>>(new Map());
  const [report, setReport] = useState<Report | null>(null);
  const [view, setView] = useState<"list" | "report">("list");
  const [adminState, setAdminState] = useState<AdminState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [scannedAt, setScannedAt] = useState<number | null>(null);
  const scanToken = useRef(0);

  useEffect(() => {
    apiPromise.then(async (a) => {
      setApi(a);
      const list = await a.drives();
      setDrives(list);
      hideSplash();
      const system = list.find((d) => d.system) ?? list[0];
      if (system) {
        setRoot(system.root);
        setFree(system.free);
      }
    });
  }, []);

  const drive = drives.find((d) => d.root === root);
  const total = scan?.total ?? drive?.total ?? 0;
  const groups = useMemo(() => groupItems(items), [items]);
  const copies = useMemo(() => (dupes ?? []).slice().sort((a, b) => extra(b) - extra(a)), [dupes]);

  /** What is still on the drive of a thing, while it is being freed. */
  const liveSize = useCallback(
    (id: string) => {
      const item = items.find((i) => i.id === id);
      if (item) return Math.max(0, item.size - (done.get(id)?.cleared ?? 0));
      const set = copies.find((d) => d.id === id);
      return set && !done.has(id) ? extra(set) : 0;
    },
    [items, copies, done],
  );
  // Free space rises as each thing is freed, not only at the end.
  const freeLive = phase === "cleaning" ? free + [...done.values()].reduce((s, r) => s + (r.recycled ? 0 : r.cleared), 0) : free;

  const units = useMemo(() => lineOrder(groups, copies), [groups, copies]);
  const edges = useMemo(() => {
    let s = 0;
    return units.map((u) => (s += u.size));
  }, [units]);
  const tierEdges = useMemo(() => {
    const out: number[] = [];
    let s = 0;
    for (const t of [1, 2, 3] as const) {
      s += groups[t].reduce((a, g) => a + g.size, 0);
      out.push(s);
    }
    out.push(s + copies.reduce((a, d) => a + extra(d), 0));
    return [...new Set(out)];
  }, [groups, copies]);

  const pickedBytes = useMemo(
    () => items.filter((i) => picked.has(i.id)).reduce((s, i) => s + i.size, 0) + copies.filter((d) => pickedCopies.has(d.id)).reduce((s, d) => s + extra(d), 0),
    [items, picked, copies, pickedCopies],
  );
  const pickedCount = picked.size + pickedCopies.size;
  const ready = phase === "ready" || phase === "report";

  const startScan = useCallback(
    async (target: string) => {
      if (!api) return;
      const token = ++scanToken.current;
      setPhase("scanning");
      setError(null);
      setItems([]);
      setDupes(null);
      setPicked(new Set());
      setPickedCopies(new Set());
      setDone(new Map());
      setReport(null);
      setView("list");
      setProgress(null);
      setCopyProgress(null);
      try {
        // The engine may report many times a second; the screen takes about 8 updates a second,
        // which reads just as smoothly and leaves the processor free, on a slow PC above all.
        let shown = 0;
        const result = await api.scan(target, (p) => {
          if (token !== scanToken.current) return;
          if (p.phase === "sort") {
            setProgress(p);
            setPhase("sorting");
            return;
          }
          const now = performance.now();
          if (now - shown < 120) return;
          shown = now;
          setProgress(p);
        });
        if (token !== scanToken.current) return;
        setScan(result);
        setItems(result.items);
        setFree(result.free);
        setScannedAt(Date.now());
        setPhase("ready");
        setProgress(null);
        let copyShown = 0;
        const found = await api.findCopies((p) => {
          if (token !== scanToken.current) return;
          const now = performance.now();
          if (now - copyShown < 200) return;
          copyShown = now;
          setCopyProgress(p);
        });
        if (token !== scanToken.current) return;
        setDupes(found);
        setCopyProgress(null);
      } catch (e) {
        if (token !== scanToken.current) return;
        setError(String(e));
        setPhase("idle");
      }
    },
    [api],
  );

  const chooseDrive = (d: Drive) => {
    if (phase === "scanning" || phase === "sorting" || phase === "cleaning") return;
    if (d.root === root && scan) {
      startScan(d.root);
      return;
    }
    scanToken.current++;
    setRoot(d.root);
    setFree(d.free);
    setScan(null);
    setItems([]);
    setDupes(null);
    setReport(null);
    setView("list");
    setPhase("idle");
  };

  const toggleItems = (ids: string[], on?: boolean) => {
    if (!ready) return;
    setPicked((prev) => {
      const next = new Set(prev);
      const want = on ?? !ids.every((id) => next.has(id));
      for (const id of ids) want ? next.add(id) : next.delete(id);
      return next;
    });
    setView("list");
  };
  const toggleGroup = (g: Group) => toggleItems(g.items.map((i) => i.id));
  const toggleCopy = (id: string, on?: boolean) => {
    if (!ready) return;
    setPickedCopies((prev) => {
      const next = new Set(prev);
      const want = on ?? !next.has(id);
      want ? next.add(id) : next.delete(id);
      return next;
    });
    setView("list");
  };
  const unpickAll = () => {
    setPicked(new Set());
    setPickedCopies(new Set());
  };

  /** Sweeping or pulling: everything up to this depth is picked, safest first. */
  const setDepth = (bytes: number) => {
    if (!ready) return;
    const t = takeTo(units, bytes);
    setPicked(t.items);
    setPickedCopies(t.copies);
    setView("list");
  };

  const applyTyped = (text: string): boolean => {
    const p = parsePicks(text);
    if (!p.ok) return false;
    const ids = new Set<string>();
    const copyIds = new Set<string>();
    for (const tier of [1, 2, 3] as const) {
      const rows = p.rows.get(tier);
      for (const g of groups[tier]) if (p.all.has(tier) || rows?.has(g.number)) g.items.forEach((i) => ids.add(i.id));
    }
    const rows = p.rows.get(0);
    copies.forEach((d, n) => (p.all.has(0) || rows?.has(n + 1)) && copyIds.add(d.id));
    setPicked(ids);
    setPickedCopies(copyIds);
    setView("list");
    return ids.size + copyIds.size > 0;
  };

  const refresh = async () => {
    if (!api) return;
    const cur = await api.current();
    if (cur) {
      setItems(cur.items);
      setDupes(cur.dupes);
      setFree(cur.free);
    }
  };

  const clean = async (ids: string[] = [...picked], copyIds: string[] = [...pickedCopies]) => {
    if (!api || ids.length + copyIds.length === 0) return;
    setPicked(new Set(ids));
    setPickedCopies(new Set(copyIds));
    setPhase("cleaning");
    setDone(new Map());
    setError(null);
    try {
      const r = await api.clean(
        ids,
        copyIds,
        (p) => setProgress(p),
        (ir) => setDone((prev) => new Map(prev).set(ir.id, ir)),
      );
      setReport(r);
      setFree(r.freeAfter);
      setAdminState("idle");
      setPicked(new Set());
      setPickedCopies(new Set());
      setPhase("report");
      setView("report");
      setProgress(null);
      await refresh();
      setDone(new Map());
    } catch (e) {
      setError(String(e));
      setPhase("ready");
    }
  };

  const retry = (ids: string[]) => clean(ids.filter((id) => items.some((i) => i.id === id)), []);

  const finishAsAdmin = async () => {
    if (!api) return;
    setAdminState("waiting");
    try {
      const r = await api.finishAsAdmin();
      setReport(r);
      setFree(r.freeAfter);
      setAdminState("idle");
      await refresh();
    } catch (e) {
      setAdminState(String(e).includes("cancelled") ? "cancelled" : "failed");
      if (!String(e).includes("cancelled")) setError(String(e));
    }
  };

  const checkFinished = async () => {
    if (!api) return;
    const r = await api.checkFinished();
    if (r) {
      setReport(r);
      setFree(r.freeAfter);
      await refresh();
    }
  };

  return {
    api,
    drives,
    root,
    phase,
    ready,
    scan,
    items,
    dupes,
    copiesDone: dupes !== null,
    free: freeLive,
    total,
    progress,
    copyProgress,
    picked,
    pickedCopies,
    pickedBytes,
    pickedCount,
    done,
    report,
    view,
    setView,
    adminState,
    error,
    scannedAt,
    groups,
    copies,
    liveSize,
    edges,
    tierEdges,
    startScan,
    chooseDrive,
    toggleItems,
    toggleGroup,
    toggleCopy,
    unpickAll,
    setDepth,
    applyTyped,
    clean,
    retry,
    finishAsAdmin,
    checkFinished,
  };
}

export type Spacey = ReturnType<typeof useSpacey>;
