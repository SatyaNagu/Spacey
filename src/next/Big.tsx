import { sizeParts } from "../format";

/** A size the way the app shows its big numbers: the figure, then a small unit. */
export function Big({ bytes, className }: { bytes: number; className?: string }) {
  const [n, u] = sizeParts(bytes);
  return (
    <span className={`b-big${className ? ` ${className}` : ""}`}>
      {n}
      <small>{u}</small>
    </span>
  );
}
