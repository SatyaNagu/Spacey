import { useState } from "react";
import { DriveSwitch } from "../components/DriveSwitch";
import { Logo } from "../components/Logo";
import { UpdateNote } from "../components/UpdateNote";
import { VersionMark } from "../components/VersionMark";
import { Done } from "../next/Done";
import { airColour, useSpacey } from "../next/useSpacey";
import { Panel } from "./Panel";
import { Ring, type Focus } from "./Ring";

/** Spacey as an orbit: the drive is a ring you pull things out of. */
export default function OrbitApp() {
  const s = useSpacey();
  const [focus, setFocus] = useState<Focus>(null);
  const share = s.total ? (s.free + s.pickedBytes) / s.total : 0.3;
  const busy = s.phase === "scanning" || s.phase === "sorting" || s.phase === "cleaning";

  return (
    <div className="o-app" style={{ ["--air" as string]: airColour(share) }}>
      <header className="o-top">
        {/* Always moving, at 30 frames a second (20 on a slow PC): smooth at this size, and almost free. */}
        <Logo size={32} animated fps={document.documentElement.dataset.lite ? 20 : 30} />
        <span className="o-word">Spacey</span>
        <DriveSwitch
          drives={s.drives}
          root={s.root}
          free={s.free}
          scannedAt={s.scannedAt}
          busy={busy}
          onChoose={(d) => {
            setFocus(null);
            s.chooseDrive(d);
          }}
        />
      </header>
      <Ring s={s} focus={focus} onFocus={setFocus} />
      {s.view === "report" && s.report ? (
        <div className="o-report">
          <Done report={s.report} adminState={s.adminState} onFinishAdmin={s.finishAsAdmin} onCheckFinished={s.checkFinished} onRetry={s.retry} onBack={() => s.setView("list")} />
        </div>
      ) : (
        <Panel s={s} focus={focus} onFocus={setFocus} />
      )}
      {s.error && (
        <p className="o-error" role="alert">
          {s.error}
        </p>
      )}
      <VersionMark />
      <UpdateNote />
    </div>
  );
}
