import { useState } from "react";
import type { ItemReport, Reason, Report } from "../types";
import { shortPath, size } from "../format";
import { Loader } from "../components/Logo";
import { useCount } from "./useCount";
import { BIN, SYSTEM, onMac } from "../os";

interface Props {
  report: Report;
  adminState: "idle" | "waiting" | "cancelled" | "failed";
  onFinishAdmin: () => void;
  onCheckFinished: () => void;
  onRetry: (ids: string[]) => void;
  onBack: () => void;
}

const KIND: Record<Reason["kind"], { title: string; fix: string }> = {
  admin: { title: "Needs admin permission", fix: onMac ? "macOS only lets an administrator remove these. Move them to the Trash in Finder, which asks for your password." : "Windows only lets an administrator remove these." },
  inUse: { title: "Open in another app", fix: "Close the app that has them open, then try again." },
  docker: { title: "Docker needs one more step", fix: "Close Docker Desktop, then finish." },
  kept: { title: "Kept on purpose", fix: "" },
  cancelled: { title: "Cancelled", fix: "" },
  other: { title: `${SYSTEM} wouldn't allow it`, fix: "" },
};
const ORDER: Reason["kind"][] = ["admin", "inUse", "docker", "other", "cancelled", "kept"];

/** After freeing: what was expected, what went, what stayed and how to finish it. */
export function Done({ report: r, adminState, onFinishAdmin, onCheckFinished, onRetry, onBack }: Props) {
  const [copied, setCopied] = useState(false);
  const [all, setAll] = useState(false);
  const cleared = useCount(r.cleared, 1100);
  const whole = Math.max(1, r.expected);
  const byKind = new Map<Reason["kind"], ItemReport[]>();
  for (const i of r.items.filter((x) => x.left > 0)) {
    const k = i.reasons[0]?.kind ?? "other";
    byKind.set(k, [...(byKind.get(k) ?? []), i]);
  }
  const allGone = r.left === 0;

  const copy = async () => {
    if (!r.finishCommand) return;
    await navigator.clipboard.writeText(r.finishCommand);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <section className="b-board n-done">
      <header className="n-done-head">
        <span className="n-done-kicker">{allGone ? "All done" : "Freed up"}</span>
        <h2>
          <span className="n-done-big">{size(cleared)}</span>
          {allGone ? <span>is free again</span> : <span>of {size(r.expected)}</span>}
        </h2>
        <div className="n-done-bar" role="img" aria-label={`${size(r.cleared)} freed, ${size(r.left)} not freed`}>
          <span className="n-seg n-seg-cleared" style={{ ["--w" as string]: r.cleared / whole }} />
          {r.recycled > 0 && <span className="n-seg n-seg-recycled" style={{ ["--w" as string]: r.recycled / whole }} />}
          {r.left > 0 && <span className="n-seg n-seg-left" style={{ ["--w" as string]: r.left / whole }} />}
        </div>
        <dl className="n-done-keys">
          <div>
            <dt>Expected</dt>
            <dd>{size(r.expected)}</dd>
          </div>
          <div className="k-cleared">
            <dt>Freed</dt>
            <dd>{size(r.cleared)}</dd>
          </div>
          {r.recycled > 0 && (
            <div className="k-recycled">
              <dt>In the {BIN}</dt>
              <dd>{size(r.recycled)}</dd>
            </div>
          )}
          <div className={r.left > 0 ? "k-left" : "n-quiet"}>
            <dt>Not freed</dt>
            <dd>{size(r.left)}</dd>
          </div>
        </dl>
        <p className="n-done-free">
          Free space went from {size(r.freeBefore)} to <b>{size(r.freeAfter)}</b>.{r.finishedAsAdmin && " The admin step is done."}
        </p>
        {r.recycled > 0 && <p className="n-done-note">The extra copies are in the {BIN}, so you can still get them back. Empty it when you're sure, and that space is freed too.</p>}
      </header>

      <div className="n-list">
        {ORDER.filter((k) => byKind.has(k)).map((kind) => {
          const list = byKind.get(kind)!;
          const bytes = list.reduce((s, i) => s + i.left, 0);
          const texts = [...new Set(list.flatMap((i) => i.reasons.filter((x) => x.kind === kind).map((x) => x.text)))];
          return (
            <section key={kind} className="n-left" data-kind={kind}>
              <header>
                <b>{KIND[kind].title}</b>
                <span>{size(bytes)}</span>
              </header>
              {(texts.length ? texts.slice(0, 2) : [KIND[kind].fix]).filter(Boolean).map((t) => (
                <p key={t} className="n-left-why">
                  {t}
                </p>
              ))}
              <ul>
                {list.map((i) => (
                  <li key={i.id}>
                    <span>{i.title}</span>
                    <span className="n-left-bar" style={{ ["--w" as string]: i.cleared / Math.max(1, i.expected) }} />
                    <span className="n-left-size">{size(i.left)} left</span>
                  </li>
                ))}
              </ul>
              {kind === "admin" && r.adminCanFinish && (
                <div className="n-finish">
                  <button type="button" className="n-finish-btn" disabled={adminState === "waiting"} onClick={onFinishAdmin}>
                    {adminState === "waiting" ? <Loader size={20} label="Windows is asking for permission…" /> : <>Finish with admin permission · {size(bytes)}</>}
                  </button>
                  {adminState === "cancelled" && <p className="n-left-why">You said no to the Windows prompt. Press again when you're ready.</p>}
                  {adminState === "failed" && <p className="n-left-why">That didn't work. You can do it yourself below.</p>}
                  {r.finishCommand && (
                    <details className="n-byhand">
                      <summary>Or do it yourself</summary>
                      <p>Right-click the Start button, choose Terminal (Admin), paste this and press Enter.</p>
                      <code>{r.finishCommand}</code>
                      <span>
                        <button type="button" className="n-link" onClick={copy}>
                          {copied ? "Copied" : "Copy"}
                        </button>
                        <button type="button" className="n-link" onClick={onCheckFinished}>
                          I've done it
                        </button>
                      </span>
                    </details>
                  )}
                </div>
              )}
              {(kind === "inUse" || kind === "docker") && (
                <button type="button" className="n-retry" onClick={() => onRetry(list.map((i) => i.id))}>
                  Try again
                </button>
              )}
            </section>
          );
        })}

        <section className="n-left n-left-all">
          <button type="button" className="n-link" onClick={() => setAll(!all)}>
            {all ? "Hide the full list" : `Everything you picked (${r.items.length})`}
          </button>
          {all && (
            <ul>
              {r.items.map((i) => (
                <li key={i.id} data-done={i.left === 0 || undefined}>
                  <span>{i.title}</span>
                  <span className="n-left-bar" style={{ ["--w" as string]: i.cleared / Math.max(1, i.expected) }} />
                  <span className="n-left-size">{i.left === 0 ? (i.recycled ? `in ${BIN}` : size(i.cleared)) : `${size(i.left)} left`}</span>
                  {i.left > 0 && i.reasons[0]?.paths[0] && <span className="n-path">{shortPath(i.reasons[0].paths[0])}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <button type="button" className="n-back" onClick={onBack}>
          See what's left to free
        </button>
      </div>
    </section>
  );
}
