import { useRef, useState } from "react";
import { plural, size, TIER_NAME } from "../format";
import { parsePicks } from "../pick";
import { Loader } from "../components/Logo";
import type { Spacey } from "../next/useSpacey";
import { extra } from "../next/model";
import type { Focus, Hover } from "./Ring";

const HOLD_MS = 1100;
const ROWS: { k: 1 | 2 | 3 | "c"; name: string; col: string }[] = [
  { k: 1, name: TIER_NAME[1], col: "#b4a5ff" },
  { k: 2, name: "Small cost", col: "#ff4f7b" },
  { k: 3, name: "You decide", col: "#7aa2ff" },
  { k: "c", name: "Duplicates", col: "#d8d0ea" },
];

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

interface Props {
  s: Spacey;
  focus: Focus;
  onFocus: (f: Focus) => void;
  onHover: (h: Hover) => void;
}

/** Beside the orbit: what can be freed, what has been pulled out, and the one button that frees it. */
export function Panel({ s, focus, onFocus, onHover }: Props) {
  const [typed, setTyped] = useState("");
  const [bad, setBad] = useState(false);
  const [hold, setHold] = useState(0);
  const st = useRef({ on: false, start: 0, frame: 0 });
  const drive = s.root.replace(/\\$/, "");
  const scanned = s.phase === "ready" || s.phase === "cleaning" || s.phase === "report";
  const cleaning = s.phase === "cleaning";

  const tierBytes = (k: 1 | 2 | 3 | "c") => (k === "c" ? s.copies.reduce((a, d) => a + extra(d), 0) : s.groups[k].reduce((a, g) => a + g.size, 0));
  const tierPicked = (k: 1 | 2 | 3 | "c") =>
    k === "c" ? s.copies.filter((d) => s.pickedCopies.has(d.id)).reduce((a, d) => a + extra(d), 0) : s.groups[k].reduce((a, g) => a + g.items.filter((i) => s.picked.has(i.id)).reduce((b, i) => b + i.size, 0), 0);
  const all = ROWS.reduce((a, r) => a + tierBytes(r.k), 0);

  // What has been pulled out: whole findings, or some of the things inside one.
  const pulled: { key: string; name: string; bytes: number; note: string; tier: 1 | 2 | 3 | "c"; drop: () => void }[] = [];
  for (const t of [1, 2, 3] as const) {
    for (const g of s.groups[t]) {
      const on = g.items.filter((i) => s.picked.has(i.id));
      if (!on.length) continue;
      pulled.push({
        key: g.key,
        name: g.name,
        tier: t,
        bytes: on.reduce((a, i) => a + i.size, 0),
        note: on.length === g.items.length ? (g.items.length > 1 ? plural(g.items.length, "thing") : "") : `${on.length} of ${g.items.length}`,
        drop: () => s.toggleItems(on.map((i) => i.id), false),
      });
    }
  }
  for (const d of s.copies) if (s.pickedCopies.has(d.id)) pulled.push({ key: d.id, name: d.name, tier: "c", bytes: extra(d), note: `${d.copies.length - 1} extra copies`, drop: () => s.toggleCopy(d.id, false) });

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

  return (
    <aside className="o-panel">
      <h3>{scanned ? `Can be freed on ${drive}` : s.phase === "idle" ? `Scan ${drive} to see what can be freed` : `Looking through ${drive}`}</h3>
      <div className="o-panel-big">{scanned ? size(all) : "—"}</div>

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
              data-on={focus === r.k || undefined}
              disabled={!scanned || (bytes === 0 && !looking)}
              style={{ ["--c" as string]: r.col, ["--w" as string]: bytes ? got / bytes : 0 }}
              onClick={() => onFocus(focus === r.k ? null : r.k)}
              onMouseEnter={() => onHover({ kind: "tier", id: String(r.k) })}
              onMouseLeave={() => onHover(null)}
              title={focus === r.k ? "Back to the whole drive" : "Zoom the orbit into this tier"}
            >
              <span className="o-dot" />
              <span className="o-tier-name">{r.name}</span>
              <span className="o-tier-size">{looking ? <Loader size={16} label={s.copyProgress ? `${Math.round((s.copyProgress.done / Math.max(1, s.copyProgress.total)) * 100)}%` : "…"} /> : scanned ? size(bytes) : ""}</span>
              <span className="o-tier-bar">
                <b />
              </span>
            </button>
          );
        })}
      </div>

      <div className="o-sep" />

      <div className="o-pulled-head">
        <h3>Pulled out of orbit{pulled.length ? ` · ${pulled.length}` : ""}</h3>
        {pulled.length > 0 && !cleaning && (
          <button type="button" className="o-link" onClick={s.unpickAll}>
            Put all back
          </button>
        )}
      </div>
      <div className="o-pulled">
        {pulled.length === 0 && <p className="o-empty">{scanned ? "Nothing yet. Click a finding on the orbit, or drag the amber hand round from the free space." : "Findings you pick show up here."}</p>}
        {pulled.map((p) => (
          <div key={p.key} className="o-pk" onMouseEnter={() => onHover({ kind: p.tier === "c" ? "copy" : "group", id: p.key })} onMouseLeave={() => onHover(null)}>
            <span className="o-dot" />
            <span className="o-pk-name">
              {p.name}
              {p.note && <small>{p.note}</small>}
            </span>
            <span className="o-pk-size">{size(p.bytes)}</span>
            {!cleaning && (
              <button type="button" className="o-pk-x" onClick={p.drop} aria-label={`Put ${p.name} back`} title="Put it back">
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
          placeholder="Type to pick, like 1: 2-9  3: 1"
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

      {cleaning ? (
        <div className="o-freeing">
          <Loader size={22} label={<span>Freeing up {s.progress?.done ?? 0} of {s.progress?.total ?? s.pickedCount}<small>{s.progress?.label}</small></span>} />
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
          <span className="o-hold-label">{s.pickedCount === 0 ? "Pick something to free" : hold > 0 ? "Keep holding…" : `Hold to free ${size(s.pickedBytes)}`}</span>
        </button>
      )}
    </aside>
  );
}
