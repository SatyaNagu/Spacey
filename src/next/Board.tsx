import { useState, type ReactNode } from "react";
import type { DupSet, Group, Item, ItemReport, Progress } from "../types";
import { month, plural, shortPath, size, TIER_DESC, TIER_NAME } from "../format";
import { parsePicks } from "../pick";
import { Loader } from "../components/Logo";
import { Big } from "./Big";
import { extra } from "./model";
import type { Phase } from "./NextApp";

export type Tab = 1 | 2 | 3 | "c";

interface Props {
  phase: Phase;
  root: string;
  tab: Tab;
  groups: Record<1 | 2 | 3, Group[]>;
  copies: DupSet[];
  copyProgress: Progress | null;
  /** The scan's own progress, while it runs. */
  progress: Progress | null;
  copiesDone: boolean;
  picked: Set<string>;
  pickedCopies: Set<string>;
  done: Map<string, ItemReport>;
  hover: string | null;
  live: boolean;
  onTab: (t: Tab) => void;
  onHover: (key: string | null) => void;
  onToggleGroup: (g: Group) => void;
  onToggleItems: (ids: string[], on?: boolean) => void;
  onToggleCopy: (id: string) => void;
  onTyped: (text: string) => boolean;
  onReveal: (path: string) => void;
  onScan: () => void;
}

const stateOf = (ids: string[], picked: Set<string>) => (ids.length === 0 ? 0 : ids.every((id) => picked.has(id)) ? 1 : ids.some((id) => picked.has(id)) ? 0.5 : 0);

/** Card size from its share of the tier: the big things get the big cards. */
function sizeClass(share: number, index: number): "xl" | "l" | "m" | "s" {
  if (share >= 0.3 || (index === 0 && share >= 0.18)) return "xl";
  if (share >= 0.12) return "l";
  if (share >= 0.035) return "m";
  return "s";
}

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

function Inside({ items, picked, ready, live, onToggle, onReveal }: { items: Item[]; picked: Set<string>; ready: boolean; live: boolean; onToggle: (id: string) => void; onReveal: (path: string) => void }) {
  return (
    <ul className="b-inside-list">
      {items.map((i) => (
        <li key={i.id} data-picked={picked.has(i.id) || undefined}>
          <button type="button" className="b-item" disabled={!ready} onClick={() => onToggle(i.id)}>
            <span className="b-check" aria-hidden />
            <span className="b-item-text">
              <b>{i.title}</b>
              <span>{i.note}</span>
              <span className="b-paths">
                {i.targets.slice(0, 2).map((t) => (
                  <span key={t.path} className="b-path">
                    {shortPath(t.path)}
                  </span>
                ))}
                {i.newest > 0 && <span className="b-path">changed {month(i.newest)}</span>}
              </span>
            </span>
            <span className="b-item-size">{size(i.size)}</span>
          </button>
          {live && (
            <button type="button" className="b-link b-reveal" onClick={() => onReveal(i.targets[0].path)}>
              Show in File Explorer
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function TierTile({ t }: { t: Tab }) {
  return <i className="b-tile">{t === "c" ? "C" : t}</i>;
}

export function Board(p: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [bad, setBad] = useState(false);
  const ready = p.phase === "ready" || p.phase === "report";
  const cleaning = p.phase === "cleaning";
  const busy = p.phase === "scanning" || p.phase === "sorting";
  const scanned = ready || cleaning;
  const drive = p.root.replace(/\\$/, "");
  const hint = preview(typed);

  const tierTotal = (t: 1 | 2 | 3) => p.groups[t].reduce((s, g) => s + g.size, 0);
  const copiesTotal = p.copies.reduce((s, d) => s + extra(d), 0);
  const pickedIn = (t: Tab) =>
    t === "c"
      ? p.copies.filter((d) => p.pickedCopies.has(d.id)).reduce((s, d) => s + extra(d), 0)
      : p.groups[t].reduce((s, g) => s + g.items.filter((i) => p.picked.has(i.id)).reduce((a, i) => a + i.size, 0), 0);

  const tabs: { t: Tab; name: string; bytes: number }[] = [
    { t: 1, name: "Safe to delete", bytes: tierTotal(1) },
    { t: 2, name: "Small cost", bytes: tierTotal(2) },
    { t: 3, name: "You decide", bytes: tierTotal(3) },
    { t: "c", name: "Duplicates", bytes: copiesTotal },
  ];

  // ---- before the first scan: what Spacey does, and the one button ----
  if (!scanned && !busy) {
    return (
      <section className="b-board b-empty">
        <div className="b-hello">
          <h1>
            Let's find space on <span>{drive}</span>
          </h1>
          <p>Spacey looks through the drive and sorts everything it can free into three tiers, from safe to "you decide". Nothing is deleted until you hold the button.</p>
          <button type="button" className="b-scan" onClick={p.onScan}>
            Scan {drive}
          </button>
        </div>
        <div className="b-explain">
          {([1, 2, 3] as const).map((t) => (
            <div key={t} className="b-explain-card" data-tier={t}>
              <TierTile t={t} />
              <b>{TIER_NAME[t]}</b>
              <span>{TIER_DESC[t]}</span>
            </div>
          ))}
          <div className="b-explain-card" data-tier="c">
            <TierTile t="c" />
            <b>Duplicate files</b>
            <span>Files you have more than once, exactly the same.</span>
          </div>
        </div>
      </section>
    );
  }

  if (busy) {
    return (
      <section className="b-board b-busy">
        <Loader
          size={64}
          label={
            <span className="b-busy-words">
              <b>{p.phase === "sorting" ? "Sorting what it found into three tiers…" : `Looking through ${drive}…`}</b>
              {p.phase === "scanning" && p.progress && (
                <span>
                  {size(p.progress.done)} of {size(p.progress.total)}
                  {p.progress.label ? ` · ${Number(p.progress.label).toLocaleString()} files` : ""}
                </span>
              )}
            </span>
          }
        />
      </section>
    );
  }

  // ---- the cards of the chosen tab ----
  let cards: ReactNode;
  if (p.tab === "c") {
    const biggest = p.copies[0] ? extra(p.copies[0]) : 1;
    cards = !p.copiesDone ? (
      <div className="b-note-card">
        <Loader size={22} label={p.copyProgress ? `Looking for duplicates ${Math.round((p.copyProgress.done / Math.max(1, p.copyProgress.total)) * 100)}%` : "Looking for duplicates…"} />
      </div>
    ) : !p.copies.length ? (
      <div className="b-note-card">No duplicate files bigger than 1 MB on this drive.</div>
    ) : (
      p.copies.map((d, n) => {
        const on = p.pickedCopies.has(d.id);
        const isOpen = open === d.id;
        const gone = cleaning && on && p.done.has(d.id);
        return (
          <article
            key={d.id}
            className="b-card"
            data-tier="c"
            data-size={isOpen ? "open" : sizeClass(extra(d) / Math.max(1, copiesTotal), n)}
            data-picked={on ? 1 : 0}
            data-hover={p.hover === d.id || undefined}
            data-state={gone ? "gone" : cleaning && on ? "going" : undefined}
            style={{ ["--bar" as string]: extra(d) / biggest, ["--i" as string]: n }}
            onMouseEnter={() => p.onHover(d.id)}
            onMouseLeave={() => p.onHover(null)}
          >
            <button type="button" className="b-card-main" disabled={!ready} onClick={() => p.onToggleCopy(d.id)} aria-pressed={on}>
              <span className="b-card-top">
                <i className="b-num">{n + 1}</i>
                <span className="b-pick" aria-hidden />
              </span>
              <Big bytes={extra(d)} className="b-card-size" />
              <span className="b-card-name">{d.name}</span>
              <span className="b-card-note">
                {d.copies.length} copies, {size(d.each)} each. Keeps the one in {d.copies[0].path.split("\\").slice(-2, -1)[0]}.
              </span>
            </button>
            <button type="button" className="b-open" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : d.id)}>
              {isOpen ? "Close" : `Where they are`}
            </button>
            {isOpen && (
              <ul className="b-inside-list">
                {d.copies.map((c, k) => (
                  <li key={c.path} className="b-copy">
                    {k === 0 ? <b className="b-keep">Stays</b> : <b className="b-go">Goes</b>}
                    <span className="b-path">{shortPath(c.path)}</span>
                    <span className="b-path">{month(c.modified)}</span>
                  </li>
                ))}
              </ul>
            )}
          </article>
        );
      })
    );
  } else {
    const t = p.tab;
    const total = tierTotal(t);
    const gs = p.groups[t];
    const biggest = gs[0]?.size ?? 1;
    cards = !gs.length ? (
      <div className="b-note-card">Nothing in this tier on {drive}.</div>
    ) : (
      gs.map((g, n) => {
        const ids = g.items.map((i) => i.id);
        const st = stateOf(ids, p.picked);
        const isOpen = open === g.key;
        const admin = g.items.some((i) => i.needsAdmin);
        const data = g.items.some((i) => i.holdsData);
        const going = cleaning && st > 0;
        const gone = going && g.items.filter((i) => p.picked.has(i.id)).every((i) => p.done.has(i.id));
        const cls = isOpen ? "open" : sizeClass(g.size / Math.max(1, total), n);
        return (
          <article
            key={g.key}
            className="b-card"
            data-tier={t}
            data-size={cls}
            data-picked={st}
            data-hover={p.hover === g.key || undefined}
            data-state={gone ? "gone" : going ? "going" : undefined}
            style={{ ["--bar" as string]: g.size / biggest, ["--i" as string]: n }}
            onMouseEnter={() => p.onHover(g.key)}
            onMouseLeave={() => p.onHover(null)}
          >
            <button type="button" className="b-card-main" disabled={!ready} onClick={() => p.onToggleGroup(g)} aria-pressed={st === 1}>
              <span className="b-card-top">
                <i className="b-num">{g.number}</i>
                <span className="b-pick" aria-hidden />
              </span>
              <Big bytes={g.size} className="b-card-size" />
              <span className="b-card-name">{g.name}</span>
              {(cls === "xl" || cls === "l" || cls === "open") && <span className="b-card-note">{g.items[0].note}</span>}
              {(cls === "xl" || cls === "open") && g.items.length > 1 && (
                <span className="b-chips">
                  {g.items.slice(0, cls === "xl" ? 4 : 8).map((i) => (
                    <span key={i.id} className="b-chip">
                      {i.title}
                    </span>
                  ))}
                  {g.items.length > (cls === "xl" ? 4 : 8) && <span className="b-chip b-chip-more">+{g.items.length - (cls === "xl" ? 4 : 8)} more</span>}
                </span>
              )}
              {(admin || data || (cls !== "xl" && cls !== "open" && g.items.length > 1)) && (
                <span className="b-card-meta">
                  {cls !== "xl" && cls !== "open" && g.items.length > 1 && <span>{plural(g.items.length, "thing")}</span>}
                  {admin && <em className="b-tag">needs admin</em>}
                  {data && <em className="b-tag b-tag-data">may hold your saves</em>}
                </span>
              )}
            </button>
            <button type="button" className="b-open" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : g.key)}>
              {isOpen ? "Close" : "Inside"}
            </button>
            {isOpen && <Inside items={g.items} picked={p.picked} ready={ready} live={p.live} onToggle={(id) => p.onToggleItems([id])} onReveal={p.onReveal} />}
            {going && <span className="b-freeing" aria-hidden />}
          </article>
        );
      })
    );
  }

  const tabIds = p.tab === "c" ? [] : p.groups[p.tab].flatMap((g) => g.items.map((i) => i.id));
  const tabState = p.tab === "c" ? (p.copies.length && p.copies.every((d) => p.pickedCopies.has(d.id)) ? 1 : 0) : stateOf(tabIds, p.picked);
  const count = p.tab === "c" ? p.copies.length : p.groups[p.tab].length;

  return (
    <section className="b-board">
      <nav className="b-tabs" aria-label="Tiers">
        {tabs.map(({ t, name, bytes }) => {
          const got = pickedIn(t);
          return (
            <button key={t} type="button" className="b-tab" data-tier={t} aria-current={p.tab === t || undefined} onClick={() => p.onTab(t)}>
              <TierTile t={t} />
              <span className="b-tab-words">
                <span>{name}</span>
                <b>{t === "c" && !p.copiesDone ? "looking…" : size(bytes)}</b>
              </span>
              {got > 0 && <span className="b-tab-got">{size(got)}</span>}
            </button>
          );
        })}
        <label className="b-type" data-bad={bad || undefined}>
          <svg viewBox="0 0 20 14" aria-hidden>
            <rect x="1" y="1" width="18" height="12" rx="2.5" />
            <path d="M4.5 5h1M8 5h1M11.5 5h1M15 5h.5M5 9.2h10" />
          </svg>
          <input
            value={typed}
            disabled={!ready}
            spellCheck={false}
            aria-label="Type numbers to pick"
            placeholder="1: 2-9  3: 1"
            onChange={(e) => {
              setTyped(e.target.value);
              setBad(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                if (p.onTyped(typed)) setTyped("");
                else setBad(true);
              }
              if (e.key === "Escape") setTyped("");
            }}
          />
        </label>
      </nav>

      <div className="b-tierline" data-tier={p.tab}>
        <p>{hint ?? (p.tab === "c" ? "One copy stays. The others go to the Recycle Bin, so you can get them back." : TIER_DESC[p.tab])}</p>
        {count > 0 && (
          <button
            type="button"
            className="b-takeall"
            data-on={tabState === 1 || undefined}
            disabled={!ready}
            onClick={() => {
              if (p.tab === "c") {
                const allOn = p.copies.every((d) => p.pickedCopies.has(d.id));
                p.copies.forEach((d) => p.pickedCopies.has(d.id) === allOn && p.onToggleCopy(d.id));
              } else p.onToggleItems(tabIds, tabState !== 1);
            }}
          >
            {tabState === 1 ? "All picked" : `Take all ${count}`}
          </button>
        )}
      </div>

      <div className="b-grid">{cards}</div>
    </section>
  );
}
