import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api as apiPromise, type Api } from "./api";
import { Core, type Layer } from "./components/Core";
import { Strip } from "./components/Strip";
import { ReportView } from "./components/Report";
import { DriveSwitch } from "./components/DriveSwitch";
import { Logo } from "./components/Logo";
import { UpdateNote } from "./components/UpdateNote";
import { VersionMark } from "./components/VersionMark";
import { hideSplash } from "./splash";
import type { Drive, DupSet, Group, Item, ItemReport, Progress, Report, ScanResult } from "./types";
import { parsePicks } from "./pick";

export type Phase = "idle" | "scanning" | "sorting" | "ready" | "cleaning" | "report";

/** Items of a tier gathered into numbered rows, biggest first, the way the chat listed them. */
function groupItems(items: Item[]): Record<1 | 2 | 3, Group[]> {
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

export const extra = (d: DupSet) => d.each * (d.copies.length - 1);

/** How free the drive will be, as a colour: calm teal with room to spare, warming to rose when nearly full. */
function airColour(freeShare: number): string {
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
  const c = ca.map((v, k) => Math.round(v + (cb[k] - v) * t));
  return `rgb(${c.join(" ")})`;
}

export default function App() {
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
  const [hover, setHover] = useState<string | null>(null);
  const [adminState, setAdminState] = useState<"idle" | "waiting" | "cancelled" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);
  const [scannedAt, setScannedAt] = useState<number | null>(null);
  const scanToken = useRef(0);

  useEffect(() => {
    apiPromise.then(async (a) => {
      setApi(a);
      const list = await a.drives();
      setDrives(list);
      // The drives are known: the screen has something real to show, so the opening animation can go.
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

  const pickedBytes = useMemo(
    () => items.filter((i) => picked.has(i.id)).reduce((s, i) => s + i.size, 0) + copies.filter((d) => pickedCopies.has(d.id)).reduce((s, d) => s + extra(d), 0),
    [items, picked, copies, pickedCopies],
  );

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
        const result = await api.scan(target, (p) => {
          if (token !== scanToken.current) return;
          setProgress(p);
          if (p.phase === "sort") setPhase("sorting");
        });
        if (token !== scanToken.current) return;
        setScan(result);
        setItems(result.items);
        setFree(result.free);
        setScannedAt(Date.now());
        setPhase("ready");
        setProgress(null);
        // Copies are part of looking through the drive; they arrive a little later.
        const found = await api.findCopies((p) => token === scanToken.current && setCopyProgress(p));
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
    setPicked((prev) => {
      const next = new Set(prev);
      const all = ids.every((id) => next.has(id));
      const want = on ?? !all;
      for (const id of ids) want ? next.add(id) : next.delete(id);
      return next;
    });
  };
  const toggleGroup = (g: Group) => toggleItems(g.items.map((i) => i.id));
  const toggleCopy = (id: string) =>
    setPickedCopies((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const unpickAll = () => {
    setPicked(new Set());
    setPickedCopies(new Set());
  };

  /** "1: 2-9  3: 1, 4" replaces the picks, the way an answer in a chat would. */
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

  /** Runs again only what is still on the drive, after the user closed the app that held it. */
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

  // The layers of the core, bottom to top: copies, tier 3, tier 2, tier 1.
  const layers: Layer[] = useMemo(() => {
    const live = (i: Item) => i.size - (done.get(i.id)?.cleared ?? 0);
    const fromGroups = (tier: 1 | 2 | 3): Layer => ({
      kind: tier,
      size: groups[tier].reduce((s, g) => s + g.items.reduce((t, i) => t + live(i), 0), 0),
      slices: groups[tier].map((g) => {
        const n = g.items.filter((i) => picked.has(i.id)).length;
        return {
          key: g.key,
          label: `${g.number}`,
          title: g.name,
          size: g.items.reduce((t, i) => t + live(i), 0),
          picked: n === 0 ? 0 : n === g.items.length ? 1 : 0.5,
          pickedSize: g.items.filter((i) => picked.has(i.id)).reduce((t, i) => t + live(i), 0),
        };
      }),
    });
    const copyLayer: Layer = {
      kind: "copies",
      size: copies.reduce((s, d) => s + (done.has(d.id) ? 0 : extra(d)), 0),
      slices: copies.map((d, n) => ({
        key: d.id,
        label: `C${n + 1}`,
        title: d.name,
        size: done.has(d.id) ? 0 : extra(d),
        picked: pickedCopies.has(d.id) ? 1 : 0,
        pickedSize: pickedCopies.has(d.id) && !done.has(d.id) ? extra(d) : 0,
      })),
    };
    return [copyLayer, fromGroups(3), fromGroups(2), fromGroups(1)];
  }, [groups, copies, picked, pickedCopies, done]);

  const used = Math.max(0, total - free);
  const candidates = layers.reduce((s, l) => s + l.size, 0);
  const kept = phase === "idle" || phase === "scanning" || phase === "sorting" ? used : Math.max(0, used - candidates);
  const afterFree = free + (phase === "cleaning" ? 0 : pickedBytes);

  const onSlice = (key: string) => {
    if (phase !== "ready" && phase !== "report") return;
    const tier = Number(key.split(":")[0]) as 1 | 2 | 3;
    const g = groups[tier]?.find((x) => x.key === key);
    if (g) toggleGroup(g);
    else if (copies.some((d) => d.id === key)) toggleCopy(key);
  };

  return (
    <div className="app" style={{ ["--air" as string]: airColour(total ? afterFree / total : 0.3) }}>
      <section className="stage">
        <header className="brand">
          <Logo size={30} animated />
          <span className="wordmark">spacey</span>
          <DriveSwitch drives={drives} root={root} free={free} scannedAt={scannedAt} busy={phase === "scanning" || phase === "sorting" || phase === "cleaning"} onChoose={chooseDrive} />
        </header>
        <Core
          root={root}
          total={total}
          free={free}
          kept={kept}
          layers={layers}
          phase={phase}
          progress={progress}
          copyProgress={copyProgress}
          pickedBytes={pickedBytes}
          afterFree={afterFree}
          report={phase === "report" ? report : null}
          hover={hover}
          onHover={setHover}
          onSlice={onSlice}
          onScan={() => startScan(root)}
          onClean={() => clean()}
        />
      </section>
      <section className="side">
        {view === "report" && report ? (
          <ReportView
            report={report}
            adminState={adminState}
            onFinishAdmin={finishAsAdmin}
            onCheckFinished={checkFinished}
            onRetry={retry}
            onBack={() => setView("list")}
          />
        ) : (
          <Strip
            phase={phase}
            groups={groups}
            copies={copies}
            copyProgress={copyProgress}
            copiesDone={dupes !== null}
            picked={picked}
            pickedCopies={pickedCopies}
            pickedBytes={pickedBytes}
            hover={hover}
            onHover={setHover}
            onToggleGroup={toggleGroup}
            onToggleItems={toggleItems}
            onToggleCopy={toggleCopy}
            onUnpickAll={unpickAll}
            onTyped={applyTyped}
            onReveal={(p) => api?.reveal(p)}
            scan={scan}
            live={api?.live ?? false}
            hasReport={!!report}
            onShowReport={() => setView("report")}
          />
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>
      <VersionMark />
      <UpdateNote />
    </div>
  );
}
