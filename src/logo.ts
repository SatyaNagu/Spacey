// The Spacey logo, "Down stack", drawn once. The app icon, the opening screen, every loading moment
// in the app and the files in logos/ all come from here, so they can never drift apart.
//
// Three chevrons in the layer colours point down at the amber surface line. Moving, each one drops
// into the line, which flashes as it lands: one, two, three, the way Spacey frees layers.

/** One full loop of the animation. */
export const LOOP_MS = 3600;
/** When each chevron starts its loop, top one first. The last one is back at rest this long after a loop ends. */
export const CHEVRON_DELAY_MS = [0, 300, 600] as const;

const EASE = "cubic-bezier(.55,0,.4,1)";

/** Ids may only hold letters, digits and dashes. */
const safe = (s: string) => s.replace(/[^a-zA-Z0-9-]/g, "");

type Stops = readonly [string, string];
const GRADIENTS = {
  bg: { stops: ["#231b33", "#110d18"], dir: "down" },
  l: { stops: ["#d4caff", "#9a87f5"], dir: "diagonal" },
  r: { stops: ["#ff86a3", "#ef3a6a"], dir: "diagonal" },
  b: { stops: ["#a7c2ff", "#5f86f2"], dir: "diagonal" },
  a: { stops: ["#ffd08a", "#ff8f3a"], dir: "across" },
  // The amber line at 1.35 times the brightness: what it looks like at the moment a chevron lands.
  af: { stops: ["#fff6ba", "#ffc14e"], dir: "across" },
} as const satisfies Record<string, { stops: Stops; dir: string }>;
type Gradient = keyof typeof GRADIENTS;

const END = { down: 'x2="0" y2="1"', diagonal: 'x2="1" y2="1"', across: 'x2="1" y2="0"' };
const gradient = (name: Gradient, id: string) => {
  const g = GRADIENTS[name];
  return `<linearGradient id="${id}" x1="0" y1="0" ${END[g.dir]}><stop offset="0" stop-color="${g.stops[0]}"/><stop offset="1" stop-color="${g.stops[1]}"/></linearGradient>`;
};

/** Top to bottom. `drop` is how far each one falls to reach the line, in the logo's 256-unit square. */
const CHEVRONS = [
  { n: 1, d: "M80 58 L128 90 L176 58", drop: 120, paint: "l" },
  { n: 2, d: "M80 96 L128 128 L176 96", drop: 82, paint: "r" },
  { n: 3, d: "M80 134 L128 166 L176 134", drop: 44, paint: "b" },
] as const;
const CHEVRON_STROKE = 'fill="none" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"';
const LINE = 'x="62" y="194" width="132" height="14" rx="7"';
/** Where the line's middle sits, as a share of the square: the line stretches out from here. */
const LINE_MIDDLE = `50% ${((201 / 256) * 100).toFixed(3)}%`;
const RISE = 30;

const glowDefs = (id: string) =>
  `<radialGradient id="glow-${id}" cx="50%" cy="70%" r="55%"><stop offset="0" stop-color="#ffa24a" stop-opacity=".22"/><stop offset="1" stop-color="#ffa24a" stop-opacity="0"/></radialGradient>
  <filter id="soft-${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>`;
const lineGlow = (id: string) => `<rect ${LINE} fill="#ffa24a" opacity=".5" filter="url(#soft-${id})"/>`;
const tileBack = (id: string) => `<rect width="256" height="256" rx="58" fill="url(#bg-${id})"/><rect width="256" height="256" rx="58" fill="url(#glow-${id})"/>`;
const tileFrame = `<rect x="1.5" y="1.5" width="253" height="253" rx="56.5" fill="none" stroke="#3a3150" stroke-width="3"/>`;

// ---------------------------------------------------------------------------------------------
// In the app: each moving piece is its own layer, and the layers only move and fade.
//
// Moving a shape inside an SVG makes the browser paint the whole picture again on every frame,
// blur included. Moving a whole layer does not: the graphics card slides and fades layers that were
// painted once, so the logo can loop all day for next to no work, on any Windows PC. In the app,
// logoPause.ts also pauses it while the window is minimised.
// ---------------------------------------------------------------------------------------------

const pct = (units: number) => `${((units / 256) * 100).toFixed(3)}%`;
const dropKeyframes = (n: number, drop: number) =>
  `@keyframes sl-d${n}{0%,20%{transform:none;opacity:1}38%,82%{transform:translateY(${pct(drop)});opacity:0}83%{transform:translateY(${pct(-RISE)});opacity:0}100%{transform:none;opacity:1}}`;

export const LOGO_LAYER_CSS = [
  `.sl{position:relative;display:block;width:100%;height:100%;contain:layout paint}`,
  `.sl-f{position:absolute;inset:0}`,
  // The mark alone is framed close around the chevrons and the line, like the 48 22 160 196 view.
  `.sl-mark .sl-f{inset:auto;left:-15.306%;top:-11.224%;width:130.612%;height:130.612%}`,
  `.sl-f>svg,.sl-l{position:absolute;inset:0;width:100%;height:100%}`,
  // Each moving piece keeps a layer of its own, so moving it never paints anything again.
  `.sl-l{will-change:transform,opacity}`,
  `.sl svg{display:block;width:100%;height:100%;overflow:visible}`,
  `.sl-c{animation:${LOOP_MS}ms ${EASE} infinite}`,
  ...CHEVRONS.map((c, i) => `.sl-c${c.n}{animation-name:sl-d${c.n};animation-delay:${CHEVRON_DELAY_MS[i]}ms}`),
  `.sl-line,.sl-flash{transform-origin:${LINE_MIDDLE};animation:${LOOP_MS}ms ease-out infinite}`,
  `.sl-line{animation-name:sl-land}.sl-flash{opacity:0;animation-name:sl-flash}`,
  ...CHEVRONS.map((c) => dropKeyframes(c.n, c.drop)),
  `@keyframes sl-land{0%,30%,46%,70%,100%{transform:none}36%{transform:scaleX(1.12)}56%{transform:scaleX(1.08)}}`,
  `@keyframes sl-flash{0%,30%,70%,100%{transform:none;opacity:0}36%{transform:scaleX(1.12);opacity:1}46%{transform:none;opacity:.57}56%{transform:scaleX(1.08);opacity:1}}`,
  // While the window is minimised or hidden, the logo waits: no frames are drawn at all.
  `html.sl-hold .sl-l{animation-play-state:paused}`,
  `.sl-still .sl-l{animation:none}`,
  `@media (prefers-reduced-motion:reduce){.sl-l{animation:none}}`,
].join("\n");

export interface LogoHtmlOptions {
  /** With its rounded night tile and frame (the app icon), or just the mark (a loader on a panel). */
  tile?: boolean;
  /** Keeps gradient ids unique when several logos share one page. */
  id?: string;
  /** Hold it still. */
  still?: boolean;
}

/** The logo as HTML layers, for the app and its opening screen. Style it with LOGO_LAYER_CSS. */
export function logoHtml({ tile = true, id = "sp", still = false }: LogoHtmlOptions = {}): string {
  const k = safe(id);
  const svg = (defs: string, body: string) =>
    `<svg viewBox="0 0 256 256" aria-hidden="true" focusable="false">${defs ? `<defs>${defs}</defs>` : ""}${body}</svg>`;
  const layer = (cls: string, defs: string, body: string) => `<span class="sl-l ${cls}">${svg(defs, body)}</span>`;
  const back = tile
    ? svg(`${gradient("bg", `bg-${k}`)}${glowDefs(k)}`, `${tileBack(k)}${tileFrame}`)
    : "";
  const parts = [
    back,
    layer("sl-line", gradient("a", `a-${k}`), `<rect ${LINE} fill="url(#a-${k})"/>`),
    layer("sl-flash", gradient("af", `af-${k}`), `<rect ${LINE} fill="url(#af-${k})"/>`),
    // The soft glow under the line never moves, so it is painted once.
    svg(tile ? "" : glowDefs(k), lineGlow(k)),
    ...[...CHEVRONS].reverse().map((c) =>
      layer(`sl-c sl-c${c.n}`, gradient(c.paint, `${c.paint}-${k}`), `<path ${CHEVRON_STROKE} d="${c.d}" stroke="url(#${c.paint}-${k})"/>`),
    ),
  ];
  const cls = `sl ${tile ? "sl-tile" : "sl-mark"}${still ? " sl-still" : ""}`;
  return `<span class="${cls}" role="img" aria-label="Spacey"><span class="sl-f">${parts.join("")}</span></span>`;
}

// ---------------------------------------------------------------------------------------------
// As one SVG file: the app icon, the favicon and the files in logos/. A file cannot hold layers,
// so here the shapes move inside the picture.
// ---------------------------------------------------------------------------------------------

export const LOGO_CSS = `
.ds-c { animation: ds-chev ${LOOP_MS}ms ${EASE} infinite; }
.ds-c2 { animation-delay: ${CHEVRON_DELAY_MS[1]}ms; } .ds-c3 { animation-delay: ${CHEVRON_DELAY_MS[2]}ms; }
@keyframes ds-chev { 0%, 20% { transform: none; opacity: 1; } 38% { transform: translateY(var(--d)); opacity: 0; }
  82% { transform: translateY(var(--d)); opacity: 0; } 83% { transform: translateY(-${RISE}px); opacity: 0; } 100% { transform: none; opacity: 1; } }
.ds-base { transform-box: fill-box; transform-origin: center; animation: ds-land ${LOOP_MS}ms ease-out infinite; }
@keyframes ds-land { 0%, 30% { transform: none; filter: none; } 36% { transform: scaleX(1.12); filter: brightness(1.35); }
  46% { transform: none; filter: brightness(1.2); } 56% { transform: scaleX(1.08); filter: brightness(1.35); } 70%, 100% { transform: none; filter: none; } }
@media (prefers-reduced-motion: reduce) { .ds-c, .ds-base { animation: none; } }`;

export interface LogoOptions {
  /** Moving or still. */
  animated?: boolean;
  /** With its rounded night tile and frame (the app icon), or just the mark. */
  tile?: boolean;
  /** Keeps gradient ids unique when several logos share one page. */
  id?: string;
  /** Width and height for the <svg>. Leave out to size it with CSS. */
  size?: number;
}

export function logoSvg({ animated = false, tile = true, id = "sp", size }: LogoOptions = {}): string {
  const k = safe(id);
  const cls = (c: string) => (animated ? ` class="${c}"` : "");
  const sized = size ? ` width="${size}" height="${size}"` : "";
  const defs = `<defs>
  ${gradient("bg", `bg-${k}`)}
  ${glowDefs(k)}
  ${CHEVRONS.map((c) => gradient(c.paint, `${c.paint}-${k}`)).join("\n  ")}
  ${gradient("a", `a-${k}`)}
</defs>`;
  const mark = `
  <rect${cls("ds-base")} ${LINE} fill="url(#a-${k})"/>
  ${lineGlow(k)}
  <g ${CHEVRON_STROKE}>
    ${[...CHEVRONS]
      .reverse()
      .map((c) => `<path${cls(`ds-c ds-c${c.n}`)} style="--d:${c.drop}px" d="${c.d}" stroke="url(#${c.paint}-${k})"/>`)
      .join("\n    ")}
  </g>`;
  const body = tile ? `${tileBack(k)}${mark}\n  ${tileFrame}` : mark;
  // The mark alone is framed close around the chevrons and the line.
  const view = tile ? "0 0 256 256" : "48 22 160 196";
  const style = animated ? `<style>${LOGO_CSS}</style>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}"${sized} role="img" aria-label="Spacey">${style}${defs}${body}</svg>`;
}
