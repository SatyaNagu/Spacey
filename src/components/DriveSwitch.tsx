import type { Drive } from "../types";
import { driveName } from "../os";
import { size } from "../format";

interface Props {
  drives: Drive[];
  root: string;
  free: number;
  scannedAt: number | null;
  busy: boolean;
  onChoose: (d: Drive) => void;
}

/** One cap per drive, filled to how full it is. The chosen one scans again when pressed. */
export function DriveSwitch({ drives, root, free, scannedAt, busy, onChoose }: Props) {
  return (
    <nav className="drives" aria-label="Drives">
      {drives.map((d) => {
        const on = d.root === root;
        const f = on ? free : d.free;
        const full = d.total ? 1 - f / d.total : 0;
        return (
          <button
            key={d.root}
            className="drive press"
            data-on={on || undefined}
            disabled={busy && !on}
            onClick={() => onChoose(d)}
            style={{ ["--full" as string]: full }}
            title={d.label || undefined}
          >
            <span className="drive-cap" aria-hidden />
            <span className="drive-letter">{driveName(d.root)}</span>
            <span className="drive-text">
              <span className="drive-free">{size(f)} free</span>
              {on && scannedAt && !busy && <span className="drive-again">Scan again</span>}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
