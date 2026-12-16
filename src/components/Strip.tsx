import { useState } from "react";
import type { Phase } from "../App";
import { extra } from "../App";
import type { DupSet, Group, Item, Progress, ScanResult } from "../types";
import { month, plural, ranges, shortPath, size, TIER_DESC, TIER_NAME } from "../format";
import { parsePicks } from "../pick";
import { Loader } from "./Logo";

interface Props {
  phase: Phase;
  groups: Record<1 | 2 | 3, Group[]>;
  copies: DupSet[];
  copyProgress: Progress | null;
  copiesDone: boolean;
  picked: Set<string>;
  pickedCopies: Set<string>;
  pickedBytes: number;
  hover: string | null;
  onHover: (k: string | null) => void;
  onToggleGroup: (g: Group) => void;
  onToggleItems: (ids: string[], on?: boolean) => void;
  onToggleCopy: (id: string) => void;
  onUnpickAll: () => void;
  onTyped: (text: string) => boolean;
  onReveal: (path: string) => void;
  scan: ScanResult | null;
  live: boolean;
  hasReport: boolean;
  onShowReport: () => void;
}

/** What the typed picks will select, said back in words before Enter. */
function preview(text: string): string | null {
  const p = parsePicks(text);
  if (!text.trim()) return null;
  if (!p.ok) return "Try it like this:  1: 2-9   3: 1, 4   c: 1-3";
  const parts: string[] = [];
  for (const t of [1, 2, 3, 0]) {
    const name = t === 0 ? "Duplicates" : `Tier ${t}`;
    if (p.all.has(t)) parts.push(`${name}: all`);
    else if (p.rows.has(t)) parts.push(`${name}: ${ranges([...p.rows.get(t)!])}`);
  }
  return `Press Enter to pick ${parts.join(" · ")}`;
}

function groupState(g: Group, picked: Set<string>): 0 | 0.5 | 1 {
  const n = g.items.filter((i) => picked.has(i.id)).length;
  return n === 0 ? 0 : n === g.items.length ? 1 : 0.5;
}

function rowNote(g: Group): string {
  if (g.items.length === 1) return g.items[0].note;
  const names = g.items.map((i) => i.title);
  const shown = names.slice(0, 4).join(", ");
  return names.length > 4 ? `${shown} and ${names.length - 4} more` : shown;
}

export function Strip(p: Props) {
  const [typed, setTyped] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [bad, setBad] = useState(false);
  const toggleOpen = (k: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      next.has(k) ? next.delete(k) : next.add(k);
      return next;
    });

  const ready = p.phase === "ready" || p.phase === "report";
  const scanning = p.phase === "scanning" || p.phase === "sorting";
  const pickCount = p.picked.size + p.pickedCopies.size;
  const hint = preview(typed);

  return (
    <div className="strip" data-phase={p.phase}>
      <header className="pickbar">
        <label className="pick-field" data-bad={bad || undefined}>
          <span className="pick-label">Pick</span>
          <input
            value={typed}
            disabled={!ready}
            spellCheck={false}
            placeholder={ready ? "type numbers to pick, like  1: 2-9   3: 1, 4" : "scan a drive first"}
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
        <p className="pick-state">
          {hint ? (
            <span className="pick-hint">{hint}</span>
          ) : pickCount > 0 ? (
            <>
              <b>{size(p.pickedBytes)}</b> picked ({plural(pickCount, "item")})
              <button className="link press" onClick={p.onUnpickAll}>
                Unpick all
              </button>
            </>
          ) : p.hasReport ? (
            <button className="link press" onClick={p.onShowReport}>
              Back to the report
            </button>
          ) : ready ? (
            <span className="quiet">Nothing picked yet.</span>
          ) : null}
        </p>
      </header>

      <div className="tiers">
        {scanning && (
          <div className="strip-loading">
            <Loader size={54} label={p.phase === "sorting" ? "Sorting what it found into the three tiers…" : "Looking through your drive…"} />
          </div>
        )}
        {([1, 2, 3] as const).map((tier) => {
          const gs = p.groups[tier];
          const tierSize = gs.reduce((s, g) => s + g.size, 0);
          const ids = gs.flatMap((g) => g.items.map((i) => i.id));
          const state = ids.length === 0 ? 0 : ids.every((id) => p.picked.has(id)) ? 1 : ids.some((id) => p.picked.has(id)) ? 0.5 : 0;
          const biggest = gs[0]?.size ?? 1;
          return (
            <section key={tier} className={`tier k-${tier}`} data-empty={!gs.length || undefined}>
              <button className="tier-head press" disabled={!ready || !gs.length} onClick={() => p.onToggleItems(ids, state !== 1)} data-picked={state}>
                <span className="tier-num">{tier}</span>
                <span className="tier-words">
                  <span className="tier-name">{TIER_NAME[tier]}</span>
                  <span className="tier-desc">{TIER_DESC[tier]}</span>
                </span>
                <span className="tier-size">{ready ? size(tierSize) : ""}</span>
                {ready && gs.length > 0 && <span className="tier-take">{state === 1 ? "All picked" : `Pick all ${gs.length}`}</span>}
              </button>
              {ready && !gs.length && <p className="tier-none">Nothing here on this drive.</p>}
              {gs.map((g) => {
                const st = groupState(g, p.picked);
                const isOpen = open.has(g.key);
                const admin = g.items.some((i) => i.needsAdmin);
                const data = g.items.some((i) => i.holdsData);
                return (
                  <div key={g.key} className="row" data-picked={st} data-hover={p.hover === g.key || undefined} onMouseEnter={() => p.onHover(g.key)} onMouseLeave={() => p.onHover(null)}>
                    <button className="row-main press" disabled={!ready} onClick={() => p.onToggleGroup(g)}>
                      <span className="chip">{g.number}</span>
                      <span className="row-text">
                        <span className="row-title">
                          {g.name}
                          {data && <span className="tag tag-data">may hold your saves</span>}
                          {admin && <span className="tag tag-admin">needs admin</span>}
                        </span>
                        <span className="row-note">{rowNote(g)}</span>
                      </span>
                      <span className="row-size">{size(g.size)}</span>
                    </button>
                    <button className="row-more press" onClick={() => toggleOpen(g.key)} aria-expanded={isOpen}>
                      {isOpen ? "Hide" : `Show ${g.items.length}`}
                    </button>
                    <span className="row-bar" style={{ ["--w" as string]: g.size / biggest }} />
                    {isOpen && <Members items={g.items} picked={p.picked} ready={ready} onToggle={(id) => p.onToggleItems([id])} onReveal={p.onReveal} />}
                  </div>
                );
              })}
            </section>
          );
        })}

        <section className="tier k-copies" data-empty={(p.copiesDone && !p.copies.length) || undefined}>
          <div className="tier-head copies-head">
            <span className="tier-num">C</span>
            <span className="tier-words">
              <span className="tier-name">Duplicate files</span>
              <span className="tier-desc">Files you have more than once, exactly the same.</span>
            </span>
            <span className="tier-size">{p.copies.length ? size(p.copies.reduce((s, d) => s + extra(d), 0)) : ""}</span>
            {p.copyProgress && (
              <span className="tier-take tier-loading">
                <Loader size={16} label={`Looking for duplicates ${Math.round((p.copyProgress.done / Math.max(1, p.copyProgress.total)) * 100)}%`} />
              </span>
            )}
          </div>
          {p.copiesDone && p.copies.length > 0 && <p className="tier-none">These are exact copies. One copy stays; the others go to the Recycle Bin, so you can get them back.</p>}
          {p.copiesDone && !p.copies.length && <p className="tier-none">No duplicate files bigger than 1 MB.</p>}
          {!p.copiesDone && ready && !p.copyProgress && (
            <p className="tier-none">
              <Loader size={18} label="Looking for duplicates…" />
            </p>
          )}
          {p.copies.map((d, n) => {
            const on = p.pickedCopies.has(d.id);
            const isOpen = open.has(d.id);
            const keepIn = d.copies[0].path.split("\\").slice(-2, -1)[0];
            return (
              <div key={d.id} className="row" data-picked={on ? 1 : 0} data-hover={p.hover === d.id || undefined} onMouseEnter={() => p.onHover(d.id)} onMouseLeave={() => p.onHover(null)}>
                <button className="row-main press" disabled={!ready} onClick={() => p.onToggleCopy(d.id)}>
                  <span className="chip">C{n + 1}</span>
                  <span className="row-text">
                    <span className="row-title">
                      {d.name}
                      {d.folder && <span className="tag">folder</span>}
                    </span>
                    <span className="row-note">
                      {d.copies.length} copies, {size(d.each)} each. Keeps the one in {keepIn}
                    </span>
                  </span>
                  <span className="row-size">{size(extra(d))}</span>
                </button>
                <button className="row-more press" onClick={() => toggleOpen(d.id)} aria-expanded={isOpen}>
                  {isOpen ? "Hide" : "Show"}
                </button>
                {isOpen && (
                  <ul className="members">
                    {d.copies.map((c, i) => (
                      <li key={c.path} className="member" data-keep={i === 0 || undefined}>
                        <span className="member-flag">{i === 0 ? "Keep" : "Remove"}</span>
                        <button className="path press" onClick={() => p.onReveal(c.path)} title={c.path}>
                          {shortPath(c.path)}
                        </button>
                        <span className="member-size">{month(c.modified)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </section>

        {p.scan && (
          <footer className="strip-foot">
            Looked at {p.scan.files.toLocaleString()} files in {Math.round(p.scan.tookMs / 1000)} seconds
            {p.scan.unreadable > 0 && `. ${p.scan.unreadable.toLocaleString()} folders are private to Windows and weren't counted`}
            {p.scan.elevated ? ". Spacey is running with admin permission." : "."}
            {!p.live && " This is a sample drive. Open the Spacey app to see your own."}
          </footer>
        )}
      </div>
    </div>
  );
}

function Members({ items, picked, ready, onToggle, onReveal }: { items: Item[]; picked: Set<string>; ready: boolean; onToggle: (id: string) => void; onReveal: (p: string) => void }) {
  return (
    <ul className="members">
      {items.map((i) => (
        <li key={i.id} className="member" data-picked={picked.has(i.id) || undefined}>
          <button className="member-pick press" disabled={!ready} onClick={() => onToggle(i.id)}>
            <span className="tick" aria-hidden />
            <span className="member-title">{i.title}</span>
            <span className="member-size">{size(i.size)}</span>
          </button>
          {items.length > 1 && <span className="member-note">{i.note}</span>}
          {i.targets.slice(0, 4).map((t) => (
            <button key={t.path} className="path press" onClick={() => onReveal(t.path)} title={t.path}>
              {shortPath(t.path)}
            </button>
          ))}
          {i.targets.length > 4 && <span className="member-note">and {plural(i.targets.length - 4, "more place")}</span>}
        </li>
      ))}
    </ul>
  );
}
