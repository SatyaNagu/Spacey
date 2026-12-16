import { useState } from "react";
import type { ItemReport, Report, Reason } from "../types";
import { plural, shortPath, size } from "../format";

interface Props {
  report: Report;
  adminState: "idle" | "waiting" | "cancelled" | "failed";
  onFinishAdmin: () => void;
  onCheckFinished: () => void;
  onRetry: (ids: string[]) => void;
  onBack: () => void;
}

const KIND_TITLE: Record<Reason["kind"], string> = {
  admin: "Needs an administrator",
  inUse: "In use right now",
  docker: "Docker",
  kept: "Stays on purpose",
  cancelled: "Cancelled",
  other: "Windows refused",
};

export function ReportView({ report, adminState, onFinishAdmin, onCheckFinished, onRetry, onBack }: Props) {
  const [copied, setCopied] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const r = report;
  const whole = Math.max(1, r.expected);
  const leftItems = r.items.filter((i) => i.left > 0);
  // Each leftover goes under the first reason it has: that is the one to fix first.
  const byKind = new Map<Reason["kind"], ItemReport[]>();
  for (const i of leftItems) {
    const k = i.reasons[0]?.kind ?? "other";
    byKind.set(k, [...(byKind.get(k) ?? []), i]);
  }
  const order: Reason["kind"][] = ["admin", "inUse", "docker", "other", "cancelled", "kept"];
  const allGone = r.left === 0;

  const copy = async () => {
    if (!r.finishCommand) return;
    await navigator.clipboard.writeText(r.finishCommand);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="report">
      <header className="report-head">
        {allGone ? (
          <h2>
            All of it. <b>{size(r.cleared)}</b> is free again.
          </h2>
        ) : (
          <h2>
            Cleared <b>{size(r.cleared)}</b> of {size(r.expected)}
          </h2>
        )}
        <div className="report-bar" role="img" aria-label={`${size(r.cleared)} cleared, ${size(r.left)} not cleared`}>
          <span className="seg seg-cleared" style={{ ["--w" as string]: r.cleared / whole }} />
          {r.recycled > 0 && <span className="seg seg-recycled" style={{ ["--w" as string]: r.recycled / whole }} />}
          {r.left > 0 && <span className="seg seg-left" style={{ ["--w" as string]: r.left / whole }} />}
        </div>
        <p className="report-line">
          <span>
            Expected <b>{size(r.expected)}</b>
          </span>
          <span className="k-cleared">
            Cleared <b>{size(r.cleared)}</b>
          </span>
          {r.recycled > 0 && (
            <span className="k-recycled">
              In the Recycle Bin <b>{size(r.recycled)}</b>
            </span>
          )}
          <span className={r.left > 0 ? "k-left" : "quiet"}>
            Not cleared <b>{size(r.left)}</b>
          </span>
        </p>
        <p className="report-free">
          Free space went from {size(r.freeBefore)} to <b>{size(r.freeAfter)}</b>.
          {r.finishedAsAdmin && " The administrator pass has run."}
        </p>
        {r.recycled > 0 && <p className="report-note">The extra copies are in the Recycle Bin, so nothing is lost by mistake. Empty it when you're sure, and that space is free too.</p>}
      </header>

      {order
        .filter((k) => byKind.has(k))
        .map((kind) => {
          const list = byKind.get(kind)!;
          const bytes = list.reduce((s, i) => s + i.left, 0);
          const texts = [...new Set(list.flatMap((i) => i.reasons.filter((x) => x.kind === kind).map((x) => x.text)))];
          return (
            <section key={kind} className={`leftover k-${kind}`}>
              <h3>
                {KIND_TITLE[kind]} <span>{size(bytes)}</span>
              </h3>
              {texts.slice(0, 3).map((t) => (
                <p key={t} className="leftover-why">
                  {t}
                </p>
              ))}
              <ul className="leftover-items">
                {list.map((i) => (
                  <li key={i.id}>
                    <span className="li-title">{i.title}</span>
                    <span className="li-bar" style={{ ["--w" as string]: i.cleared / Math.max(1, i.expected) }} />
                    <span className="li-size">{size(i.left)} left</span>
                  </li>
                ))}
              </ul>
              {kind === "admin" && r.adminCanFinish && (
                <div className="finish">
                  <button className="finish-btn press" disabled={adminState === "waiting"} onClick={onFinishAdmin}>
                    {adminState === "waiting" ? "Waiting for Windows to ask you…" : `Finish as admin, ${size(bytes)}`}
                  </button>
                  {adminState === "cancelled" && <p className="finish-note">The admin prompt was cancelled. Press again when you're ready.</p>}
                  {adminState === "failed" && <p className="finish-note">That didn't work. You can run it by hand below.</p>}
                  {r.finishCommand && (
                    <div className="by-hand">
                      <p>Or do it yourself: open PowerShell as administrator and paste this.</p>
                      <code>{r.finishCommand}</code>
                      <div className="by-hand-actions">
                        <button className="link press" onClick={copy}>
                          {copied ? "Copied" : "Copy"}
                        </button>
                        <button className="link press" onClick={onCheckFinished}>
                          I've run it
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {(kind === "inUse" || kind === "docker") && (
                <button className="retry press" onClick={() => onRetry(list.map((i) => i.id))}>
                  Try again
                </button>
              )}
            </section>
          );
        })}

      <section className="report-all">
        <button className="link press" onClick={() => setShowAll(!showAll)}>
          {showAll ? "Hide the full list" : `Everything you picked, ${plural(r.items.length, "item")}`}
        </button>
        {showAll && (
          <ul className="leftover-items">
            {r.items.map((i) => (
              <li key={i.id} data-done={i.left === 0 || undefined}>
                <span className="li-title">{i.title}</span>
                <span className="li-bar" style={{ ["--w" as string]: i.cleared / Math.max(1, i.expected) }} />
                <span className="li-size">{i.left === 0 ? (i.recycled ? "in the bin" : size(i.cleared)) : `${size(i.left)} left`}</span>
                {i.left > 0 && i.reasons[0]?.paths[0] && <span className="li-path">{shortPath(i.reasons[0].paths[0])}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <button className="back press" onClick={onBack}>
        Back to what's left
      </button>
    </div>
  );
}
