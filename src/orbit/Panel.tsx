import { memo, useCallback, useRef, useState } from "react";
import { driveName } from "../os";
import { month, plural, shortPath, size, TIER_DESC, TIER_NAME } from "../format";
import { parsePicks } from "../pick";
import { Loader } from "../components/Logo";
import type { Spacey } from "../next/useSpacey";
import { extra } from "../next/model";
import type { Group, Item } from "../types";
import type { Focus } from "./Ring";
import { hoverStore, useHover } from "./hover";
import { TIER_COL } from "./palette";

const HOLD_MS = 1100;
type Kind = 1 | 2 | 3 | "c";
const ROWS: { k: Kind; name: string; desc: string; col: string }[] = [
  { k: 1, name: TIER_NAME[1], desc: TIER_DESC[1], col: TIER_COL[1] },
  { k: 2, name: TIER_NAME[2], desc: TIER_DESC[2], col: TIER_COL[2] },
  { k: 3, name: TIER_NAME[3], desc: TIER_DESC[3], col: TIER_COL[3] },
  { k: "c", name: "Duplicate files", desc: "Files you have more than once. One copy stays.", col: TIER_COL.c },
];
const COL: Record<Kind, string> = TIER_COL;

function preview(text: string): string | null {
  if (!text.trim()) return null;
  const p = parsePicks(text);
  if (!p.ok) return "Try it like this:  1: 2-9   3: 1, 4   c: 1-3";
  const parts: string[] = [];
  for (const t of [1, 2, 3, 0]) {
    const name = t === 0 ? "Copies" : `Tier ${t}`;
    if (p.all.has(t)) parts.push(`${name}: all`);
    else if (p.rows.get(t)?.size) parts.push(`${name}: ${[...p.rows.get(t)!].sort((a, b) => a - b).join(", ")}`);
  }
  return `Enter picks ${parts.join(" · ")}`;
}

/** A tick box: empty, ticked, or partly ticked when only some of the things inside are picked. */
function Check({ state }: { state: number }) {
  return <span className="o-check" data-state={state >= 0.999 ? "on" : state > 0 ? "some" : "off"} aria-hidden />;
}

interface RowProps {
  g: Group;
  state: number;
  /** The ids ticked inside, joined, so the row redraws only when they change. */
  onIds: string;
  open: boolean;
  ready: boolean;
  live: boolean;
  onToggleGroup: (g: Group) => void;
  onToggleItem: (id: string) => void;
  onToggleOpen: (key: string) => void;
  onReveal: (path: string) => void;
}

/** One finding in the list, with a tick box, and the things inside it when opened. */
const GroupRow = memo(function GroupRow({ g, state, onIds, open, ready, live, onToggleGroup, onToggleItem, onToggleOpen, onReveal }: RowProps) {
  const hotItem = useHover((h) => (h && h.kind === "item" && g.items.some((i) => i.id === h.id) ? h.id : null));
  const hot = useHover((h) => h?.id === g.key) || hotItem !== null;
  const ticked = new Set(onIds ? onIds.split("|") : []);
  const admin = g.items.some((i) => i.needsAdmin);
  const data = g.items.some((i) => i.holdsData);
  return (
    <div className="o-row" data-picked={state > 0 || undefined} data-hover={hot || undefined} onMouseEnter={() => hoverStore.set({ kind: "group", id: g.key })} onMouseLeave={() => hoverStore.set(null)}>
      <button type="button" className="o-row-main" disabled={!ready} onClick={() => onToggleGroup(g)} aria-pressed={state >= 0.999}>
        <Check state={state} />
        <span className="o-row-text">
          <b>
            {g.number}. {g.name}
          </b>
          <span>
            {g.items.length > 1 ? `${g.items.length} things inside` : g.items[0].note}
            {admin && <em className="o-tag">needs admin</em>}
            {data && <em className="o-tag o-tag-data">may hold your saves</em>}
          </span>
        </span>
        <span className="o-row-size">{size(g.size)}</span>
      </button>
      <button type="button" className="o-more" aria-expanded={open} onClick={() => onToggleOpen(g.key)} title={open ? "Hide what's inside" : "Choose single things inside"}>
        {g.items.length > 1 ? g.items.length : "Info"}
        <svg viewBox="0 0 10 6" aria-hidden>
          <path d="M1 1 L5 5 L9 1" />
        </svg>
      </button>
      {open && (
        <ul className="o-items">
          {g.items.map((i: Item) => {
            const on = ticked.has(i.id);
            return (
              <li key={i.id} data-picked={on || undefined} data-hover={hotItem === i.id || undefined}>
                <button type="button" className="o-item" disabled={!ready} onClick={() => onToggleItem(i.id)} onMouseEnter={() => hoverStore.set({ kind: "item", id: i.id })} aria-pressed={on}>
                  <Check state={on ? 1 : 0} />
                  <span className="o-item-text">
                    <b>{i.title}</b>
                    <span>{i.note}</span>
                    {i.targets.slice(0, 2).map((t) => (
                      <code key={t.path}>{shortPath(t.path)}</code>
                    ))}
                  </span>
                  <span className="o-item-size">{size(i.size)}</span>
                </button>
                {live && (
                  <button type="button" className="o-link o-reveal" onClick={() => onReveal(i.targets[0].path)}>
                    Show in File Explorer
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
});

interface Props {
  s: Spacey;
  focus: Focus;
  onFocus: (f: Focus) => void;
}

/**
 * Beside the orbit: the list you choose from. First the tiers; open one and every finding in it is
 * listed with a tick box, and every finding opens to the things inside it, each with its own tick box.
 * The list and the ring show the same thing: open a tier and the ring zooms in; point at a row and its
 * slice of the ring lights up; pull something out on the ring and it is ticked here.
 */
export function Panel({ s, focus, onFocus }: Props) {
  const onHover = hoverStore.set;
  const [typed, setTyped] = useState("");
  const [bad, setBad] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [hold, setHold] = useState(0);
  const st = useRef({ on: false, start: 0, frame: 0 });
  const drive = driveName(s.root);
  const scanned = s.phase === "ready" || s.phase === "cleaning" || s.phase === "report";
  const cleaning = s.phase === "cleaning";
  const live = s.api?.live ?? false;
  // The latest state, for handlers that never change, so rows do not redraw for nothing.
  const sRef = useRef(s);
  sRef.current = s;
  const toggleGroup = useCallback((g: Group) => sRef.current.toggleGroup(g), []);
  const toggleItem = useCallback((id: string) => sRef.current.toggleItems([id]), []);
  const reveal = useCallback((path: string) => void sRef.current.api?.reveal(path), []);

  const tierBytes = (k: Kind) => (k === "c" ? s.copies.reduce((a, d) => a + extra(d), 0) : s.groups[k].reduce((a, g) => a + g.size, 0));
  const tierPicked = (k: Kind) =>
    k === "c" ? s.copies.filter((d) => s.pickedCopies.has(d.id)).reduce((a, d) => a + extra(d), 0) : s.groups[k].reduce((a, g) => a + g.items.filter((i) => s.picked.has(i.id)).reduce((b, i) => b + i.size, 0), 0);
  const all = ROWS.reduce((a, r) => a + tierBytes(r.k), 0);
  const toggleOpen = useCallback(
    (k: string) =>
      setOpen((prev) => {
        const next = new Set(prev);
        next.has(k) ? next.delete(k) : next.add(k);
        return next;
      }),
    [],
  );

  const start = () => {
    if (cleaning || s.pickedCount === 0) return;
    const x = st.current;
    x.on = true;
    x.start = performance.now();
    const step = (now: number) => {
      if (!x.on) return;
      const k = Math.min(1, (now - x.start) / HOLD_MS);
      setHold(k);
      if (k >= 1) {
        x.on = false;
        setHold(0);
        s.clean();
      } else x.frame = requestAnimationFrame(step);
    };
    x.frame = requestAnimationFrame(step);
  };
  const stop = () => {
    st.current.on = false;
    cancelAnimationFrame(st.current.frame);
    setHold(0);
  };
  const hint = preview(typed);

  // ---- the chooser for one tier ----
  const chooser = (k: Kind) => {
    const row = ROWS.find((r) => r.k === k)!;
    const ids = k === "c" ? s.copies.map((d) => d.id) : s.groups[k].flatMap((g) => g.items.map((i) => i.id));
    const allOn = ids.length > 0 && ids.every((id) => (k === "c" ? s.pickedCopies.has(id) : s.picked.has(id)));
    const got = tierPicked(k);
    return (
      <div className="o-chooser" style={{ ["--c" as string]: COL[k] }}>
        <button type="button" className="o-back" onClick={() => onFocus(null)}>
          ← All tiers
        </button>
        <div className="o-chooser-head">
          <span className="o-dot" />
          <span className="o-chooser-name">{row.name}</span>
          <span className="o-chooser-size">{size(tierBytes(k))}</span>
        </div>
        <p className="o-chooser-desc">{row.desc}</p>
        <div className="o-chooser-bar">
          <span>
            {got > 0 ? (
              <>
                <b>{size(got)}</b> ticked here
              </>
            ) : (
              "Tick what you want to delete."
            )}
          </span>
          {ids.length > 0 && (
            <button
              type="button"
              className="o-take"
              data-on={allOn || undefined}
              disabled={!s.ready}
              onClick={() => (k === "c" ? s.copies.forEach((d) => s.toggleCopy(d.id, !allOn)) : s.toggleItems(ids, !allOn))}
            >
              {allOn ? "Untick all" : "Tick all"}
            </button>
          )}
        </div>

        <div className="o-list">
          {k === "c" && !s.copiesDone && <Loader size={18} label="Looking for duplicates…" />}
          {k === "c" && s.copiesDone && !s.copies.length && <p className="o-empty">No duplicate files bigger than 1 MB.</p>}
          {k === "c" &&
            s.copies.map((d, n) => {
              const on = s.pickedCopies.has(d.id);
              const isOpen = open.has(d.id);
              return (
                <div key={d.id} className="o-row" data-picked={on || undefined} onMouseEnter={() => onHover({ kind: "copy", id: d.id })} onMouseLeave={() => onHover(null)}>
                  <button type="button" className="o-row-main" disabled={!s.ready} onClick={() => s.toggleCopy(d.id)} aria-pressed={on}>
                    <Check state={on ? 1 : 0} />
                    <span className="o-row-text">
                      <b>
                        {n + 1}. {d.name}
                      </b>
                      <span>
                        {d.copies.length} copies, {size(d.each)} each
                      </span>
                    </span>
                    <span className="o-row-size">{size(extra(d))}</span>
                  </button>
                  <button type="button" className="o-more" aria-expanded={isOpen} onClick={() => toggleOpen(d.id)}>
                    Where
                    <svg viewBox="0 0 10 6" aria-hidden>
                      <path d="M1 1 L5 5 L9 1" />
                    </svg>
                  </button>
                  {isOpen && (
                    <ul className="o-items">
                      {d.copies.map((c, i) => (
                        <li key={c.path} className="o-copy">
                          <b className={i === 0 ? "o-keep" : "o-go"}>{i === 0 ? "Stays" : "Goes"}</b>
                          <code>{shortPath(c.path)}</code>
                          <span>{month(c.modified)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          {k !== "c" &&
            s.groups[k].map((g) => {
              const on = g.items.filter((i) => s.picked.has(i.id));
              return (
                <GroupRow
                  key={g.key}
                  g={g}
                  state={on.length / Math.max(1, g.items.length)}
                  onIds={on.map((i) => i.id).join("|")}
                  open={open.has(g.key)}
                  ready={s.ready}
                  live={live}
                  onToggleGroup={toggleGroup}
                  onToggleItem={toggleItem}
                  onToggleOpen={toggleOpen}
                  onReveal={reveal}
                />
              );
            })}
        </div>
      </div>
    );
  };

  // ---- what has been picked, across every tier ----
  const pulled: { key: string; name: string; bytes: number; note: string; tier: Kind; drop: () => void }[] = [];
  for (const t of [1, 2, 3] as const) {
    for (const g of s.groups[t]) {
      const on = g.items.filter((i) => s.picked.has(i.id));
      if (!on.length) continue;
      pulled.push({
        key: g.key,
        name: g.name,
        tier: t,
        bytes: on.reduce((a, i) => a + i.size, 0),
        note: on.length === g.items.length ? (g.items.length > 1 ? `all ${g.items.length} things` : "") : `${on.length} of ${g.items.length} things`,
        drop: () => s.toggleItems(on.map((i) => i.id), false),
      });
    }
  }
  for (const d of s.copies) if (s.pickedCopies.has(d.id)) pulled.push({ key: d.id, name: d.name, tier: "c", bytes: extra(d), note: `${d.copies.length - 1} extra copies`, drop: () => s.toggleCopy(d.id, false) });

  return (
    <aside className="o-panel">
      <div key={focus && scanned ? `tier-${focus}` : "all"} className="o-pane" data-dir={focus && scanned ? "fwd" : "back"}>
      {focus && scanned ? (
        chooser(focus)
      ) : (
        <>
          <h3>{scanned ? "Choose what to delete" : s.phase === "idle" ? `Scan ${drive} to see what can be freed` : `Looking through ${drive}`}</h3>
          {scanned ? (
            <div className="o-panel-big">
              {size(all)}
              <span>can be freed on {drive}</span>
            </div>
          ) : s.phase === "scanning" || s.phase === "sorting" ? (
            <>
              <div className="o-panel-progress">
                <b style={{ transform: `scaleX(${s.phase === "sorting" ? 1 : s.progress && s.progress.total ? Math.max(0.02, s.progress.done / s.progress.total) : 0.02})` }} />
              </div>
              <p className="o-panel-note">{s.phase === "sorting" ? "Sorting what it found into three tiers…" : "Reading the drive. What it finds shows up here, sorted from safe to “you decide”."}</p>
            </>
          ) : (
            <p className="o-panel-note">Spacey looks through the drive and sorts what it can free into three tiers. Nothing is deleted until you tick it and hold the button.</p>
          )}
          <div className="o-tiers">
            {ROWS.map((r) => {
              const bytes = tierBytes(r.k);
              const got = tierPicked(r.k);
              const looking = r.k === "c" && !s.copiesDone && scanned;
              return (
                <button
                  key={r.k}
                  type="button"
                  className="o-tier"
                  disabled={!scanned || (bytes === 0 && !looking)}
                  style={{ ["--c" as string]: r.col, ["--w" as string]: bytes ? got / bytes : 0 }}
                  onClick={() => onFocus(r.k)}
                  onMouseEnter={() => onHover({ kind: "tier", id: String(r.k) })}
                  onMouseLeave={() => onHover(null)}
                >
                  <span className="o-dot" />
                  <span className="o-tier-name">
                    {r.name}
                    <small>{!scanned ? r.desc : got > 0 ? `${size(got)} ticked` : r.k === "c" ? (!s.copiesDone ? "looking…" : `${s.copies.length} sets`) : `${s.groups[r.k].length} findings`}</small>
                  </span>
                  <span className="o-tier-size">{looking ? <Loader size={16} /> : scanned ? size(bytes) : ""}</span>
                  <span className="o-tier-go" aria-hidden>
                    ›
                  </span>
                  <span className="o-tier-bar">
                    <b />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="o-sep" />

          <div className="o-pulled-head">
            <h3>Ticked to delete{pulled.length ? ` · ${pulled.length}` : ""}</h3>
            {pulled.length > 0 && !cleaning && (
              <button type="button" className="o-link" onClick={s.unpickAll}>
                Untick all
              </button>
            )}
          </div>
          <div className="o-pulled">
            {pulled.length === 0 && <p className="o-empty">{scanned ? "Open a tier above and tick what you want to delete. You can also click a slice of the ring, or drag the amber hand round from the free space." : "What you tick shows up here."}</p>}
            {pulled.map((p) => (
              <div key={p.key} className="o-pk" onMouseEnter={() => onHover({ kind: p.tier === "c" ? "copy" : "group", id: p.key })} onMouseLeave={() => onHover(null)}>
                <span className="o-dot" />
                <span className="o-pk-name">
                  {p.name}
                  {p.note && <small>{p.note}</small>}
                </span>
                <span className="o-pk-size">{size(p.bytes)}</span>
                {!cleaning && (
                  <button type="button" className="o-pk-x" onClick={p.drop} aria-label={`Untick ${p.name}`} title="Untick it">
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>

          <label className="o-type" data-bad={bad || undefined} data-off={!s.ready || undefined}>
            <svg viewBox="0 0 20 14" aria-hidden>
              <rect x="1" y="1" width="18" height="12" rx="2.5" />
              <path d="M4.5 5h1M8 5h1M11.5 5h1M15 5h.5M5 9.2h10" />
            </svg>
            <input
              value={typed}
              disabled={!s.ready}
              spellCheck={false}
              aria-label="Type numbers to pick"
              placeholder="Or type numbers, like 1: 2-9  3: 1"
              onChange={(e) => {
                setTyped(e.target.value);
                setBad(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (s.applyTyped(typed)) setTyped("");
                  else setBad(true);
                }
                if (e.key === "Escape") setTyped("");
              }}
            />
          </label>
          {hint && <p className="o-type-hint">{hint}</p>}
        </>
      )}
      </div>

      {focus && scanned && s.pickedCount > 0 && !cleaning && (
        <p className="o-total">
          <b>{size(s.pickedBytes)}</b> ticked in all · {plural(s.pickedCount, "thing")}
          <button type="button" className="o-link" onClick={s.unpickAll}>
            Untick all
          </button>
        </p>
      )}

      {cleaning ? (
        <div className="o-freeing">
          <Loader
            size={22}
            label={
              <span>
                Freeing up {s.progress?.done ?? 0} of {s.progress?.total ?? s.pickedCount}
                <small>{s.progress?.label}</small>
              </span>
            }
          />
          <span className="o-freeing-bar" style={{ ["--p" as string]: s.progress ? s.progress.done / Math.max(1, s.progress.total) : 0 }} />
        </div>
      ) : (
        <button
          type="button"
          className="o-hold"
          disabled={s.pickedCount === 0}
          style={{ ["--p" as string]: hold }}
          onPointerDown={start}
          onPointerUp={stop}
          onPointerLeave={stop}
          onKeyDown={(e) => {
            if ((e.key === " " || e.key === "Enter") && !e.repeat) {
              e.preventDefault();
              start();
            }
          }}
          onKeyUp={stop}
        >
          <span className="o-hold-fill" aria-hidden />
          <span className="o-hold-label">{s.pickedCount === 0 ? "Tick something to delete" : hold > 0 ? "Keep holding…" : `Hold to delete ${size(s.pickedBytes)}`}</span>
        </button>
      )}
    </aside>
  );
}
