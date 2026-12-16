// The Spacey logo, "Down stack", drawn once. The app icon, the opening screen, every loading moment
// in the app and the files in logos/ all come from here, so they can never drift apart.
//
// Three chevrons in the layer colours point down at the amber surface line. Moving, each one drops
// into the line, which flashes as it lands: one, two, three, the way Spacey frees layers.

export interface LogoOptions {
  /** Moving or still. */
  animated?: boolean;
  /** With its rounded night tile and frame (the app icon), or just the mark (a loader on a panel). */
  tile?: boolean;
  /** Keeps gradient ids unique when several logos share one page. */
  id?: string;
  /** Width and height for the <svg>. Leave out to size it with CSS. */
  size?: number;
}

/** Ids may only hold letters, digits and dashes. */
const safe = (s: string) => s.replace(/[^a-zA-Z0-9-]/g, "");

export const LOGO_CSS = `
.ds-c { animation: ds-chev 3.6s cubic-bezier(.55,0,.4,1) infinite; }
.ds-c2 { animation-delay: .3s; } .ds-c3 { animation-delay: .6s; }
@keyframes ds-chev { 0%, 20% { transform: none; opacity: 1; } 38% { transform: translateY(var(--d)); opacity: 0; }
  82% { transform: translateY(var(--d)); opacity: 0; } 83% { transform: translateY(-30px); opacity: 0; } 100% { transform: none; opacity: 1; } }
.ds-base { transform-box: fill-box; transform-origin: center; animation: ds-land 3.6s ease-out infinite; }
@keyframes ds-land { 0%, 30% { transform: none; filter: none; } 36% { transform: scaleX(1.12); filter: brightness(1.35); }
  46% { transform: none; filter: brightness(1.2); } 56% { transform: scaleX(1.08); filter: brightness(1.35); } 70%, 100% { transform: none; filter: none; } }
@media (prefers-reduced-motion: reduce) { .ds-c, .ds-base { animation: none; } }`;

export function logoSvg({ animated = false, tile = true, id = "sp", size }: LogoOptions = {}): string {
  const k = safe(id);
  const u = (name: string) => `${name}-${k}`;
  const cls = (c: string) => (animated ? ` class="${c}"` : "");
  const sized = size ? ` width="${size}" height="${size}"` : "";
  const defs = `<defs>
  <linearGradient id="${u("bg")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#231b33"/><stop offset="1" stop-color="#110d18"/></linearGradient>
  <radialGradient id="${u("glow")}" cx="50%" cy="70%" r="55%"><stop offset="0" stop-color="#ffa24a" stop-opacity=".22"/><stop offset="1" stop-color="#ffa24a" stop-opacity="0"/></radialGradient>
  <filter id="${u("soft")}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
  <clipPath id="${u("tile")}"><rect width="256" height="256" rx="58"/></clipPath>
  <linearGradient id="${u("l")}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d4caff"/><stop offset="1" stop-color="#9a87f5"/></linearGradient>
  <linearGradient id="${u("r")}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff86a3"/><stop offset="1" stop-color="#ef3a6a"/></linearGradient>
  <linearGradient id="${u("b")}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a7c2ff"/><stop offset="1" stop-color="#5f86f2"/></linearGradient>
  <linearGradient id="${u("a")}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffd08a"/><stop offset="1" stop-color="#ff8f3a"/></linearGradient>
</defs>`;
  const mark = `
  <rect${cls("ds-base")} x="62" y="194" width="132" height="14" rx="7" fill="url(#${u("a")})"/>
  <rect x="62" y="194" width="132" height="14" rx="7" fill="#ffa24a" opacity=".5" filter="url(#${u("soft")})"/>
  <g fill="none" stroke-width="24" stroke-linecap="round" stroke-linejoin="round">
    <path${cls("ds-c ds-c3")} style="--d:44px" d="M80 134 L128 166 L176 134" stroke="url(#${u("b")})"/>
    <path${cls("ds-c ds-c2")} style="--d:82px" d="M80 96 L128 128 L176 96" stroke="url(#${u("r")})"/>
    <path${cls("ds-c ds-c1")} style="--d:120px" d="M80 58 L128 90 L176 58" stroke="url(#${u("l")})"/>
  </g>`;
  const body = tile
    ? `<g clip-path="url(#${u("tile")})"><rect width="256" height="256" fill="url(#${u("bg")})"/><rect width="256" height="256" fill="url(#${u("glow")})"/>${mark}</g>
  <rect x="1.5" y="1.5" width="253" height="253" rx="56.5" fill="none" stroke="#3a3150" stroke-width="3"/>`
    : mark;
  // The mark alone is framed close around the chevrons and the line.
  const view = tile ? "0 0 256 256" : "48 22 160 196";
  const style = animated ? `<style>${LOGO_CSS}</style>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}"${sized} role="img" aria-label="Spacey">${style}${defs}${body}</svg>`;
}
