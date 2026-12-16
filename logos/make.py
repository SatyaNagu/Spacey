"""Builds the Spacey logo options: still SVGs, moving SVGs, and one page to compare them.

    python logos/make.py

Every logo is drawn here once, so the still copy, the moving copy and the page always match.
Same tile, night and frame as the DownBeat and Vertex logos. Each option says one thing at a
glance: Spacey frees up space on your drive. Used space is lilac, rose and blue, the colours of
the app's three layers; free space is teal.
"""

from pathlib import Path

HERE = Path(__file__).parent
LOOP = 4  # seconds; every logo loops in the same time

# The S used across the options: two bowls, top-right to bottom-left, centred in the tile.
S_PATH = "M159.2 74 A36 36 0 1 0 128 128 A36 36 0 1 1 96.8 182"
# The same S drawn from its bottom end, so a bar can fill and drain along it.
S_UP = "M96.8 182 A36 36 0 1 0 128 128 A36 36 0 1 1 159.2 74"

DEFS = """
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#231c33"/><stop offset="1" stop-color="#110e16"/></linearGradient>
  <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
  <filter id="softer" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
  <clipPath id="tile"><rect width="256" height="256" rx="58"/></clipPath>
  <linearGradient id="used" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ff4f7b"/><stop offset="1" stop-color="#b4a5ff"/></linearGradient>
  <linearGradient id="free" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9ff2dc"/><stop offset="1" stop-color="#3fc9a8"/></linearGradient>
  <linearGradient id="sweep" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8fbe9"/><stop offset=".55" stop-color="#5ee0c1"/><stop offset="1" stop-color="#7aa2ff"/></linearGradient>
  <linearGradient id="drive" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2f52"/><stop offset="1" stop-color="#241d33"/></linearGradient>
  <linearGradient id="shine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <clipPath id="drive-body"><rect x="36" y="72" width="184" height="112" rx="22"/></clipPath>
  <symbol id="frame" viewBox="0 0 256 256"><rect x="1.5" y="1.5" width="253" height="253" rx="56.5" fill="none" stroke="#3a3150" stroke-width="3"/></symbol>
  <symbol id="spark" viewBox="-10 -10 20 20"><path d="M0 -10 C1.2 -2.4 2.4 -1.2 10 0 C2.4 1.2 1.2 2.4 0 10 C-1.2 2.4 -2.4 1.2 -10 0 C-2.4 -1.2 -1.2 -2.4 0 -10 Z" fill="#fff"/></symbol>"""

BASE_CSS = f"""
  :root {{ --loop: {LOOP}s; }}
  @media (prefers-reduced-motion: reduce) {{ * {{ animation: none !important; }} }}"""

LOGOS = []


def spark(x, y, size, cls=""):
    # Placed by the outer group, so the inner one can spin and grow around its own centre.
    c = f' class="{cls}"' if cls else ""
    return (f'<g transform="translate({x} {y})"><g{c}>'
            f'<use href="#spark" x="{-size / 2}" y="{-size / 2}" width="{size}" height="{size}"/></g></g>')


# ---------- 1 · Storage bar S: the S is the bar you see under each drive in File Explorer ----------
LOGOS.append(dict(
    slug="1-storage-bar-s", name="Storage bar S",
    idea="The S is a storage bar, like the one under each drive in File Explorer.",
    lives="the coloured part drains away and the free part lights up, the way your drive looks after a clean.",
    still=f"""
  <path d="{S_UP}" fill="none" stroke="#5ee0c1" stroke-width="34" stroke-linecap="round" filter="url(#soft)" opacity=".35"/>
  <path d="{S_UP}" fill="none" stroke="#1a1424" stroke-width="34" stroke-linecap="round"/>
  <path d="{S_UP}" fill="none" stroke="url(#free)" stroke-width="22" stroke-linecap="round" opacity=".9"/>
  <path d="{S_UP}" pathLength="100" fill="none" stroke="url(#used)" stroke-width="22" stroke-linecap="round" stroke-dasharray="34 200"/>
  {spark(170, 62, 22)}""",
    moving=f"""
  <path class="sb-glow" d="{S_UP}" fill="none" stroke="#5ee0c1" stroke-width="34" stroke-linecap="round" filter="url(#soft)"/>
  <path d="{S_UP}" fill="none" stroke="#1a1424" stroke-width="34" stroke-linecap="round"/>
  <path d="{S_UP}" fill="none" stroke="url(#free)" stroke-width="22" stroke-linecap="round" opacity=".9"/>
  <path class="sb-used" d="{S_UP}" pathLength="100" fill="none" stroke="url(#used)" stroke-width="22" stroke-linecap="round" stroke-dasharray="92 200"/>
  {spark(170, 62, 22, "sb-spark")}""",
    css="""
  .sb-used { animation: sb-used var(--loop) cubic-bezier(.45,0,.2,1) infinite; }
  @keyframes sb-used { 0%, 12% { stroke-dasharray: 92 200; opacity: 1; } 56%, 88% { stroke-dasharray: 34 200; opacity: 1; } 93% { stroke-dasharray: 34 200; opacity: 0; } 94% { stroke-dasharray: 92 200; opacity: 0; } 100% { stroke-dasharray: 92 200; opacity: 1; } }
  .sb-glow { animation: sb-glow var(--loop) ease-in-out infinite; }
  @keyframes sb-glow { 0%, 20% { opacity: .08; } 60%, 88% { opacity: .45; } 100% { opacity: .08; } }
  .sb-spark { transform-origin: 0 0; animation: sb-spark var(--loop) cubic-bezier(.23,1,.32,1) infinite; }
  @keyframes sb-spark { 0%, 54% { transform: scale(0) rotate(0); opacity: 0; } 62% { transform: scale(1.2) rotate(45deg); opacity: 1; } 76%, 100% { transform: scale(0) rotate(90deg); opacity: 0; } }""",
))


# ---------- 2 · Made of space: files vanish along an S, and the gap they leave spells it ----------
PIXEL_S = [(0, 5), (0, 4), (0, 3), (0, 2), (0, 1), (1, 1), (1, 0), (2, 0), (2, 1), (3, 1), (3, 2), (3, 3), (3, 4),
           (3, 5), (4, 5), (4, 6), (5, 6), (5, 5), (6, 5), (6, 4), (6, 3), (6, 2), (6, 1)]
PITCH, CELL, ORIGIN = 22, 18, 53
FILE_COLOURS = ["#b4a5ff", "#ff4f7b", "#7aa2ff"]


def cell_xy(r, c):
    return ORIGIN + PITCH * c, ORIGIN + PITCH * r


def centre(r, c):
    return ORIGIN + PITCH * c + CELL / 2, ORIGIN + PITCH * r + CELL / 2


def s_channel() -> str:
    """One continuous line through the empty cells, so the free space reads as a single S."""
    x = lambda c: centre(0, c)[0]
    y = lambda r: centre(r, 0)[1]
    return (f"M{x(5)} {y(0)} L{x(1)} {y(0)} Q{x(.5)} {y(0)} {x(.5)} {y(1)} L{x(.5)} {y(2)} Q{x(.5)} {y(3)} {x(1)} {y(3)} "
            f"L{x(5)} {y(3)} Q{x(5.5)} {y(3)} {x(5.5)} {y(4)} L{x(5.5)} {y(5)} Q{x(5.5)} {y(6)} {x(5)} {y(6)} L{x(1)} {y(6)}")


def grid(moving: bool) -> str:
    out = []
    order = {rc: i for i, rc in enumerate(PIXEL_S)}
    glow_cls = ' class="px-s"' if moving else ""
    # The free space: a teal channel glowing where the files used to be.
    out.append(f'<path{glow_cls} d="{s_channel()}" fill="none" stroke="#5ee0c1" stroke-width="20" stroke-linecap="round" stroke-linejoin="round" filter="url(#softer)" opacity=".75"/>')
    out.append(f'<path{glow_cls} d="{s_channel()}" fill="none" stroke="#b8fbe9" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>')
    for r in range(7):
        for c in range(7):
            x, y = cell_xy(r, c)
            colour = FILE_COLOURS[(r * 3 + c * 5) % 3]
            if (r, c) in order:
                if moving:
                    delay = order[(r, c)] * 0.045
                    out.append(f'<rect class="px-go" style="animation-delay:{delay:.3f}s" x="{x}" y="{y}" width="{CELL}" height="{CELL}" rx="5" fill="{colour}"/>')
            else:
                out.append(f'<rect x="{x}" y="{y}" width="{CELL}" height="{CELL}" rx="5" fill="{colour}" fill-opacity=".9"/>')
    return "\n  ".join(out)


LOGOS.append(dict(
    slug="2-made-of-space", name="Made of space",
    idea="The S is made of empty space, cut out of a grid of files.",
    lives="files disappear one by one along the S, and the free space they leave spells the letter.",
    still=f"""
  <rect x="58" y="58" width="140" height="140" rx="30" fill="#5ee0c1" filter="url(#soft)" opacity=".18"/>
  {grid(False)}""",
    moving=f"""
  <rect class="px-glow" x="58" y="58" width="140" height="140" rx="30" fill="#5ee0c1" filter="url(#soft)"/>
  {grid(True)}""",
    css="""
  .px-go { transform-box: fill-box; transform-origin: center; animation: px-go var(--loop) cubic-bezier(.23,1,.32,1) infinite; }
  @keyframes px-go { 0%, 14% { transform: none; opacity: 1; } 22%, 86% { transform: scale(0); opacity: 0; } 94%, 100% { transform: none; opacity: 1; } }
  .px-glow { animation: px-glow var(--loop) ease-in-out infinite; }
  @keyframes px-glow { 0%, 20% { opacity: .05; } 50%, 86% { opacity: .3; } 100% { opacity: .05; } }
  .px-s { animation: px-s var(--loop) ease-in-out infinite; }
  @keyframes px-s { 0%, 16% { opacity: 0; } 46%, 86% { opacity: .85; } 96%, 100% { opacity: 0; } }""",
))


# ---------- 3 · Line clear: an S block lands and clears two rows, like a falling-block game ----------
WP, WC, WX, WY = 24, 21, 57.5, 46  # pitch, cell, left, top of a 6 x 7 well


def block(r, c, colour, extra=""):
    x, y = WX + WP * c, WY + WP * r
    return (f'<g{extra}><rect x="{x}" y="{y}" width="{WC}" height="{WC}" rx="5" fill="{colour}"/>'
            f'<rect x="{x + 3}" y="{y + 3}" width="{WC - 6}" height="5" rx="2.5" fill="#fff" opacity=".22"/></g>')


ROW6 = [(6, 0, "#b4a5ff"), (6, 1, "#7aa2ff"), (6, 4, "#ff4f7b"), (6, 5, "#b4a5ff")]
ROW5 = [(5, 0, "#ff4f7b"), (5, 1, "#b4a5ff"), (5, 2, "#7aa2ff"), (5, 5, "#7aa2ff")]
ABOVE = [(4, 0, "#7aa2ff"), (4, 1, "#ff4f7b"), (4, 5, "#ff4f7b"), (3, 0, "#b4a5ff")]
S_PIECE = [(6, 2), (6, 3), (5, 3), (5, 4)]
WELL = f"""<path d="M{WX - 6} 40 V{WY + WP * 7 + 3} H{WX + WP * 6 + 3} V40" fill="none" stroke="#3a3150" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>"""


def piece(moving: bool) -> str:
    cells = "".join(block(r, c, "#5ee0c1") for r, c in S_PIECE)
    if moving:
        return f'<g class="lc-fall"><g class="lc-clear">{cells}</g></g>'
    return f'<g transform="translate(0 -24)">{cells}</g>'


LOGOS.append(dict(
    slug="3-line-clear", name="Line clear",
    idea="An S-shaped block drops in and clears the rows, like in a falling-block game.",
    lives="the S lands, two full rows flash and vanish, and everything above drops down: space made.",
    still=f"""
  <rect x="60" y="150" width="136" height="64" rx="16" fill="#5ee0c1" filter="url(#soft)" opacity=".2"/>
  {WELL}
  {"".join(block(r, c, col) for r, c, col in ROW6 + ROW5 + ABOVE)}
  {piece(False)}""",
    moving=f"""
  <rect class="lc-glow" x="60" y="150" width="136" height="64" rx="16" fill="#5ee0c1" filter="url(#soft)"/>
  {WELL}
  <g class="lc-all">
  <g class="lc-clear">{"".join(block(r, c, col) for r, c, col in ROW6 + ROW5)}</g>
  <g class="lc-drop">{"".join(block(r, c, col) for r, c, col in ABOVE)}</g>
  {piece(True)}
  </g>""",
    css="""
  .lc-all { animation: lc-all var(--loop) linear infinite; }
  @keyframes lc-all { 0%, 88% { opacity: 1; } 92%, 93% { opacity: 0; } 100% { opacity: 1; } }
  .lc-fall { animation: lc-fall var(--loop) steps(1, end) infinite; }
  @keyframes lc-fall { 0% { transform: translateY(-120px); } 6% { transform: translateY(-96px); } 12% { transform: translateY(-72px); }
    18% { transform: translateY(-48px); } 24% { transform: translateY(-24px); } 30%, 100% { transform: none; } }
  .lc-clear { transform-box: fill-box; transform-origin: center; animation: lc-clear var(--loop) cubic-bezier(.23,1,.32,1) infinite; }
  @keyframes lc-clear { 0%, 34% { transform: none; opacity: 1; filter: none; } 40%, 46% { transform: none; opacity: 1; filter: brightness(2.2); }
    56%, 92% { transform: scaleY(0); opacity: 0; filter: brightness(2.2); } 93%, 100% { transform: none; opacity: 1; filter: none; } }
  .lc-drop { animation: lc-drop var(--loop) cubic-bezier(.5,0,.2,1.2) infinite; }
  @keyframes lc-drop { 0%, 56% { transform: none; } 70%, 92% { transform: translateY(48px); } 93%, 100% { transform: none; } }
  .lc-glow { animation: lc-glow var(--loop) ease-in-out infinite; }
  @keyframes lc-glow { 0%, 40% { opacity: .05; } 60%, 88% { opacity: .35; } 100% { opacity: .05; } }""",
))


# ---------- 4 · Storage ring: a drive's usage ring with an S in the middle ----------
SMALL_S = f'<path d="{S_PATH}" transform="translate(128 128) scale(.46) translate(-128 -128)" fill="none" stroke="#f4f0fb" stroke-width="34" stroke-linecap="round"/>'
LOGOS.append(dict(
    slug="4-storage-ring", name="Storage ring",
    idea="A drive's storage ring with an S in the middle.",
    lives="the used part of the ring shrinks and the free part grows around the S.",
    still=f"""
  <circle cx="128" cy="128" r="74" fill="none" stroke="#5ee0c1" stroke-width="24" filter="url(#soft)" opacity=".3"/>
  <circle cx="128" cy="128" r="74" fill="none" stroke="url(#free)" stroke-width="22"/>
  <circle cx="128" cy="128" r="74" pathLength="100" transform="rotate(-90 128 128)" fill="none" stroke="url(#used)" stroke-width="22" stroke-linecap="round" stroke-dasharray="38 100"/>
  {SMALL_S}""",
    moving=f"""
  <circle class="rg-glow" cx="128" cy="128" r="74" fill="none" stroke="#5ee0c1" stroke-width="24" filter="url(#soft)"/>
  <circle cx="128" cy="128" r="74" fill="none" stroke="url(#free)" stroke-width="22"/>
  <circle class="rg-used" cx="128" cy="128" r="74" pathLength="100" transform="rotate(-90 128 128)" fill="none" stroke="url(#used)" stroke-width="22" stroke-linecap="round" stroke-dasharray="84 100"/>
  <g class="rg-s">{SMALL_S}</g>""",
    css="""
  .rg-used { animation: rg-used var(--loop) cubic-bezier(.45,0,.2,1) infinite; }
  @keyframes rg-used { 0%, 12% { stroke-dasharray: 84 100; opacity: 1; } 56%, 88% { stroke-dasharray: 38 100; opacity: 1; } 93% { stroke-dasharray: 38 100; opacity: 0; } 94% { stroke-dasharray: 84 100; opacity: 0; } 100% { stroke-dasharray: 84 100; opacity: 1; } }
  .rg-glow { animation: rg-glow var(--loop) ease-in-out infinite; }
  @keyframes rg-glow { 0%, 20% { opacity: .06; } 60%, 88% { opacity: .4; } 100% { opacity: .06; } }
  .rg-s { transform-box: fill-box; transform-origin: center; animation: rg-s var(--loop) cubic-bezier(.23,1,.32,1) infinite; }
  @keyframes rg-s { 0%, 54% { transform: none; } 60% { transform: scale(1.1); } 70%, 100% { transform: none; } }""",
))


# ---------- 5 · Clean drive: a drive whose storage bar empties, then shines ----------
DRIVE = f"""
  <rect x="36" y="80" width="184" height="112" rx="22" fill="#110d17"/>
  <rect x="36" y="72" width="184" height="112" rx="22" fill="url(#drive)"/>
  <rect x="37.5" y="73.5" width="181" height="109" rx="20.5" fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="3"/>
  <path d="{S_PATH}" transform="translate(68 104) scale(.24) translate(-128 -128)" fill="none" stroke="#b4a5ff" stroke-width="30" stroke-linecap="round" opacity=".75"/>
  <rect x="96" y="96" width="52" height="7" rx="3.5" fill="#fff" opacity=".12"/>
  <rect x="58" y="140" width="140" height="18" rx="9" fill="#130f1a"/>"""
LOGOS.append(dict(
    slug="5-clean-drive", name="Clean drive",
    idea="A drive with its storage bar: the plainest way to say what Spacey does.",
    lives="the bar empties from red to green, then a shine sweeps across the clean drive.",
    still=f"""{DRIVE}
  <circle cx="196" cy="100" r="6" fill="#5ee0c1"/><circle cx="196" cy="100" r="9" fill="#5ee0c1" filter="url(#softer)" opacity=".7"/>
  <rect x="60" y="142" width="44" height="14" rx="7" fill="#5ee0c1"/>
  {spark(208, 66, 24)}""",
    moving=f"""{DRIVE}
  <circle class="dv-led" cx="196" cy="100" r="6" fill="#5ee0c1"/>
  <rect class="dv-bar" x="60" y="142" width="136" height="14" rx="7"/>
  <g clip-path="url(#drive-body)"><rect class="dv-shine" x="-40" y="60" width="60" height="140" fill="url(#shine)" transform="skewX(-20)"/></g>
  {spark(208, 66, 24, "dv-spark")}""",
    css="""
  .dv-bar { transform-box: fill-box; transform-origin: left center; animation: dv-bar var(--loop) cubic-bezier(.45,0,.2,1) infinite; }
  @keyframes dv-bar { 0%, 12% { transform: scaleX(.92); fill: #ff4f7b; } 56%, 88% { transform: scaleX(.33); fill: #5ee0c1; } 93% { transform: scaleX(.33); fill: #5ee0c1; opacity: 0; }
    94% { transform: scaleX(.92); fill: #ff4f7b; opacity: 0; } 100% { transform: scaleX(.92); fill: #ff4f7b; opacity: 1; } }
  .dv-led { animation: dv-led var(--loop) steps(1, end) infinite; }
  @keyframes dv-led { 0% { opacity: 1; } 14% { opacity: .2; } 20% { opacity: 1; } 26% { opacity: .2; } 32% { opacity: 1; } 38% { opacity: .2; } 44% { opacity: 1; } 50% { opacity: .2; } 56%, 100% { opacity: 1; } }
  .dv-shine { animation: dv-shine var(--loop) cubic-bezier(.45,0,.2,1) infinite; }
  @keyframes dv-shine { 0%, 58% { transform: skewX(-20deg) translateX(0); } 76%, 100% { transform: skewX(-20deg) translateX(300px); } }
  .dv-spark { transform-origin: 0 0; animation: dv-spark var(--loop) cubic-bezier(.23,1,.32,1) infinite; }
  @keyframes dv-spark { 0%, 70% { transform: scale(0) rotate(0); opacity: 0; } 78% { transform: scale(1.15) rotate(45deg); opacity: 1; } 90%, 100% { transform: scale(0) rotate(90deg); opacity: 0; } }""",
))


# ---------- 6 · Clean sweep: one broom stroke in the shape of an S pushes the clutter aside ----------
# x, y, push x, push y, when the stroke reaches it (share of the loop), colour
CLUTTER = [(170, 60, 22, -18, .16, "#ff4f7b"), (140, 48, 6, -24, .20, "#b4a5ff"), (104, 60, -22, -18, .24, "#7aa2ff"),
           (84, 96, -26, -4, .28, "#ff4f7b"), (116, 120, -20, 8, .33, "#b4a5ff"), (146, 134, 24, -6, .37, "#7aa2ff"),
           (168, 160, 26, 6, .41, "#ff4f7b"), (152, 196, 14, 22, .45, "#b4a5ff"), (118, 210, -6, 24, .48, "#7aa2ff"),
           (86, 186, -24, 12, .51, "#ff4f7b")]


def clutter(moving: bool) -> str:
    out = []
    for i, (x, y, dx, dy, at, col) in enumerate(CLUTTER):
        if moving:
            out.append(f'<rect class="cl-{i}" x="{x - 5}" y="{y - 5}" width="10" height="10" rx="3" fill="{col}"/>')
        else:
            out.append(f'<rect x="{x + dx * 1.6 - 4}" y="{y + dy * 1.6 - 4}" width="8" height="8" rx="2.5" fill="{col}" opacity=".45"/>')
    return "".join(out)


def clutter_css() -> str:
    css = []
    for i, (x, y, dx, dy, at, col) in enumerate(CLUTTER):
        a = round(at * 100)
        css.append(f"  .cl-{i} {{ animation: cl-{i} var(--loop) cubic-bezier(.2,.7,.3,1) infinite; }}\n"
                   f"  @keyframes cl-{i} {{ 0%, {a}% {{ transform: none; opacity: 1; }} {min(a + 14, 86)}%, 88% {{ transform: translate({dx * 1.6}px, {dy * 1.6}px) rotate({dx * 2}deg); opacity: .45; }}"
                   f" 93% {{ opacity: 0; transform: translate({dx * 1.6}px, {dy * 1.6}px); }} 94% {{ transform: none; opacity: 0; }} 100% {{ transform: none; opacity: 1; }} }}")
    return "\n" + "\n".join(css)


LOGOS.append(dict(
    slug="6-clean-sweep", name="Clean sweep",
    idea="One broom stroke in the shape of an S.",
    lives="the S sweeps itself across the tile and pushes the clutter out of the way.",
    still=f"""
  {clutter(False)}
  <path d="{S_PATH}" fill="none" stroke="#5ee0c1" stroke-width="30" stroke-linecap="round" filter="url(#soft)" opacity=".35"/>
  <path d="{S_PATH}" fill="none" stroke="url(#sweep)" stroke-width="28" stroke-linecap="round"/>
  {spark(178, 58, 24)}{spark(80, 198, 16)}""",
    moving=f"""
  {clutter(True)}
  <path class="sw-glow" d="{S_PATH}" pathLength="100" fill="none" stroke="#5ee0c1" stroke-width="30" stroke-linecap="round" filter="url(#soft)" stroke-dasharray="100 100"/>
  <path class="sw-draw" d="{S_PATH}" pathLength="100" fill="none" stroke="url(#sweep)" stroke-width="28" stroke-linecap="round" stroke-dasharray="100 100"/>
  {spark(178, 58, 24, "sw-spark")}{spark(80, 198, 16, "sw-spark s2")}""",
    css="""
  .sw-draw, .sw-glow { animation: sw-draw var(--loop) cubic-bezier(.45,0,.3,1) infinite; }
  @keyframes sw-draw { 0%, 12% { stroke-dashoffset: 100; opacity: 1; } 54%, 88% { stroke-dashoffset: 0; opacity: 1; } 93% { stroke-dashoffset: 0; opacity: 0; } 94%, 100% { stroke-dashoffset: 100; opacity: 1; } }
  .sw-glow { opacity: .35; }
  .sw-spark { transform-origin: 0 0; animation: sw-spark var(--loop) cubic-bezier(.23,1,.32,1) infinite; }
  .sw-spark.s2 { animation-delay: .12s; }
  @keyframes sw-spark { 0%, 54% { transform: scale(0) rotate(0); opacity: 0; } 62% { transform: scale(1.15) rotate(45deg); opacity: 1; } 78%, 100% { transform: scale(0) rotate(90deg); opacity: 0; } }""" + clutter_css(),
))


# ---------- The first five ideas, kept for comparison (shown as 07-11) ----------
DEFS += """
  <linearGradient id="glass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".45" stop-color="#fff" stop-opacity=".02"/><stop offset="1" stop-color="#fff" stop-opacity=".1"/></linearGradient>
  <linearGradient id="c-air" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ee0c1" stop-opacity=".04"/><stop offset="1" stop-color="#5ee0c1" stop-opacity=".42"/></linearGradient>
  <linearGradient id="c-rock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d2440"/><stop offset="1" stop-color="#1a1424"/></linearGradient>
  <clipPath id="c-cap"><rect x="92" y="34" width="72" height="188" rx="36"/></clipPath>
  <linearGradient id="l-nose" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eafff9"/><stop offset="1" stop-color="#5ee0c1"/></linearGradient>
  <linearGradient id="l-flame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd08a"/><stop offset=".55" stop-color="#ffa24a"/><stop offset="1" stop-color="#ff4f7b" stop-opacity="0"/></linearGradient>
  <linearGradient id="m-lit" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eafff9"/><stop offset="1" stop-color="#5ee0c1"/></linearGradient>
  <linearGradient id="k-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3d3256"/><stop offset="1" stop-color="#2a2238"/></linearGradient>
  <linearGradient id="s-top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9d0ff"/><stop offset="1" stop-color="#b4a5ff"/></linearGradient>
  <linearGradient id="s-bot" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7aa2ff"/><stop offset="1" stop-color="#b3c8ff"/></linearGradient>"""

EARLIER = []
TWINKLE = """
  .tw { animation: tw 1.6s ease-in-out infinite; } .tw2 { animation-delay: -.6s; } .tw3 { animation-delay: -1.1s; }
  @keyframes tw { 0%, 100% { opacity: .9; } 50% { opacity: .25; } }"""

CORE_ROCK = """
  <rect x="92" y="34" width="72" height="188" fill="url(#c-air)"/>
  <rect x="92" y="150" width="72" height="72" fill="url(#c-rock)"/>
  <path d="M92 174 C112 168 144 182 164 174" stroke="#3d3152" stroke-width="5" fill="none"/>
  <path d="M92 200 C116 208 140 194 164 202" stroke="#3d3152" stroke-width="5" fill="none"/>
  <rect x="92" y="128" width="72" height="22" fill="#7aa2ff"/>
  <rect x="92" y="106" width="72" height="22" fill="#ff4f7b"/>"""
CORE_GLASS = """
  <rect x="92" y="34" width="72" height="188" rx="36" fill="url(#glass)"/>
  <rect x="93.5" y="35.5" width="69" height="185" rx="34.5" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="3"/>"""
EARLIER.append(dict(
    slug="1-core", name="The core",
    idea="Your drive as a core sample: three layers of things you can delete, sitting on what you keep.",
    lives="the top layer lights orange, lifts away, and the free-space line drops.",
    still=f"""<g clip-path="url(#c-cap)">{CORE_ROCK}
  <rect x="92" y="84" width="72" height="22" fill="#b4a5ff"/></g>{CORE_GLASS}
  <rect x="66" y="80" width="124" height="5" rx="2.5" fill="#5ee0c1" filter="url(#softer)" opacity=".8"/>
  <rect x="66" y="80" width="124" height="5" rx="2.5" fill="#5ee0c1"/>""",
    moving=f"""<g clip-path="url(#c-cap)">{CORE_ROCK}
  <rect class="c-t1" x="92" y="84" width="72" height="22" fill="#b4a5ff"/></g>{CORE_GLASS}
  <g class="c-line"><rect x="66" y="80" width="124" height="5" rx="2.5" fill="#5ee0c1" filter="url(#softer)" opacity=".8"/>
  <rect x="66" y="80" width="124" height="5" rx="2.5" fill="#5ee0c1"/></g>""",
    css="""
  .c-t1 { animation: c-t1 var(--loop) cubic-bezier(.23,1,.32,1) infinite; }
  .c-line { animation: c-line var(--loop) cubic-bezier(.23,1,.32,1) infinite; }
  @keyframes c-t1 { 0%, 16% { fill: #b4a5ff; transform: none; opacity: 1; } 26%, 38% { fill: #ffa24a; transform: none; opacity: 1; }
    60%, 88% { fill: #ffa24a; transform: translateY(-36px); opacity: 0; } 89% { fill: #b4a5ff; transform: none; opacity: 0; } 100% { fill: #b4a5ff; transform: none; opacity: 1; } }
  @keyframes c-line { 0%, 42% { transform: none; } 64%, 88% { transform: translateY(22px); } 100% { transform: none; } }""",
))

STARS = """
  <g fill="#f4f0fb"><circle class="tw" cx="52" cy="58" r="2.2"/><circle class="tw tw2" cx="198" cy="48" r="2.6"/><circle class="tw tw3" cx="214" cy="126" r="1.8"/>
  <circle class="tw tw2" cx="40" cy="152" r="1.9"/><circle class="tw" cx="66" cy="206" r="1.5"/><circle class="tw tw3" cx="192" cy="200" r="2.1"/></g>"""
NOSE = """<path d="M128 34 C146 48 156 68 156 92 L100 92 C100 68 110 48 128 34 Z" fill="url(#l-nose)"/>
    <circle cx="128" cy="70" r="10" fill="#151019"/><circle cx="128" cy="70" r="10" fill="none" stroke="#f4f0fb" stroke-width="3"/><circle cx="125" cy="67" r="3" fill="#fff" opacity=".5"/>
    <rect x="100" y="92" width="56" height="32" fill="#b4a5ff"/>"""
STAGE2 = """<rect x="100" y="124" width="56" height="28" fill="#ff4f7b"/><rect x="100" y="124" width="56" height="3" fill="#000" opacity=".25"/>"""
STAGE3 = """<polygon points="100,154 78,188 100,182" fill="#5d84e0"/><polygon points="156,154 178,188 156,182" fill="#5d84e0"/>
    <rect x="100" y="152" width="56" height="30" fill="#7aa2ff"/><rect x="100" y="152" width="56" height="3" fill="#000" opacity=".25"/>"""
FLAME = """<path d="M110 182 C110 202 121 214 128 226 C135 214 146 202 146 182 Z" fill="url(#l-flame)"/>"""
EARLIER.append(dict(
    slug="2-lift-off", name="Lift-off",
    idea="A rocket that gets lighter by dropping its stages, the way your drive drops what it doesn't need.",
    lives="the stages fall away one by one while the rocket climbs.",
    still=f"""{STARS}
  <g>{FLAME}{STAGE3}{STAGE2}{NOSE}</g>""",
    moving=f"""{STARS}
  <g class="l-all">
    <g class="l-flame-pos"><g class="l-flame">{FLAME}</g></g>
    <g class="l-s3">{STAGE3}</g>
    <g class="l-s2">{STAGE2}</g>
    <g class="l-ship">{NOSE}</g>
  </g>""",
    css=TWINKLE + """
  .l-all { animation: l-all var(--loop) linear infinite; }
  @keyframes l-all { 0%, 88% { opacity: 1; } 92%, 93% { opacity: 0; } 100% { opacity: 1; } }
  .l-ship { animation: l-ship var(--loop) cubic-bezier(.23,1,.32,1) infinite; }
  @keyframes l-ship { 0%, 16% { transform: none; } 34%, 42% { transform: translateY(-10px); } 60%, 92% { transform: translateY(-20px); } 93%, 100% { transform: none; } }
  .l-s2 { transform-box: fill-box; transform-origin: center; animation: l-s2 var(--loop) cubic-bezier(.55,0,.75,.4) infinite; }
  @keyframes l-s2 { 0%, 16% { transform: none; opacity: 1; } 34%, 42% { transform: translateY(-10px); opacity: 1; }
    62%, 92% { transform: translate(8px, 70px) rotate(12deg); opacity: 0; } 93%, 100% { transform: none; opacity: 1; } }
  .l-s3 { transform-box: fill-box; transform-origin: center; animation: l-s3 var(--loop) cubic-bezier(.55,0,.75,.4) infinite; }
  @keyframes l-s3 { 0%, 16% { transform: none; opacity: 1; } 38%, 92% { transform: translate(-10px, 72px) rotate(-14deg); opacity: 0; } 93%, 100% { transform: none; opacity: 1; } }
  .l-flame-pos { animation: l-flame-pos var(--loop) cubic-bezier(.23,1,.32,1) infinite; }
  @keyframes l-flame-pos { 0%, 16% { transform: none; } 34%, 42% { transform: translateY(-40px); } 60%, 92% { transform: translateY(-78px); } 93%, 100% { transform: none; } }
  .l-flame { transform-box: fill-box; transform-origin: 50% 0; animation: l-flicker .32s ease-in-out infinite alternate; }
  @keyframes l-flicker { from { transform: scaleY(.82); opacity: .85; } to { transform: scaleY(1.12); opacity: 1; } }""",
))

EARLIER.append(dict(
    slug="3-full-moon", name="Full moon",
    idea="Your drive as a moon. The bright part is the free space.",
    lives="the light grows from a thin crescent to almost full, while little bits of junk float off into space.",
    still="""
  <g fill="#f4f0fb"><circle cx="46" cy="52" r="2"/><circle cx="210" cy="60" r="2.4"/><circle cx="214" cy="200" r="1.8"/><circle cx="42" cy="196" r="1.6"/></g>
  <circle cx="128" cy="128" r="74" fill="#5ee0c1" filter="url(#soft)" opacity=".35"/>
  <circle cx="128" cy="128" r="74" fill="#2a2236"/>
  <mask id="m-still"><circle cx="128" cy="128" r="74" fill="#fff"/><circle cx="58" cy="128" r="74" fill="#000"/></mask>
  <circle cx="128" cy="128" r="74" fill="url(#m-lit)" mask="url(#m-still)"/>
  <circle cx="86" cy="104" r="9" fill="#ff4f7b" opacity=".6"/><circle cx="74" cy="142" r="7" fill="#b4a5ff" opacity=".6"/><circle cx="98" cy="170" r="6" fill="#7aa2ff" opacity=".6"/>""",
    moving="""
  <g fill="#f4f0fb"><circle class="tw" cx="46" cy="52" r="2"/><circle class="tw tw2" cx="210" cy="60" r="2.4"/><circle class="tw tw3" cx="214" cy="200" r="1.8"/><circle class="tw" cx="42" cy="196" r="1.6"/></g>
  <g class="m-all">
    <circle class="m-halo" cx="128" cy="128" r="74" fill="#5ee0c1" filter="url(#soft)"/>
    <circle cx="128" cy="128" r="74" fill="#2a2236"/>
    <mask id="m-move"><circle cx="128" cy="128" r="74" fill="#fff"/><circle class="m-shadow" cx="110" cy="128" r="74" fill="#000"/></mask>
    <circle cx="128" cy="128" r="74" fill="url(#m-lit)" mask="url(#m-move)"/>
    <circle class="m-bit m1" cx="86" cy="104" r="9" fill="#ff4f7b" opacity=".6"/>
    <circle class="m-bit m2" cx="74" cy="142" r="7" fill="#b4a5ff" opacity=".6"/>
    <circle class="m-bit m3" cx="98" cy="170" r="6" fill="#7aa2ff" opacity=".6"/>
  </g>""",
    css=TWINKLE + """
  .m-all { animation: m-all var(--loop) linear infinite; }
  @keyframes m-all { 0%, 88% { opacity: 1; } 93% { opacity: 0; } 100% { opacity: 1; } }
  .m-shadow { animation: m-shadow var(--loop) cubic-bezier(.45,0,.2,1) infinite; }
  @keyframes m-shadow { 0%, 10% { transform: none; } 72%, 92% { transform: translateX(-118px); } 93%, 100% { transform: none; } }
  .m-halo { animation: m-halo var(--loop) cubic-bezier(.45,0,.2,1) infinite; }
  @keyframes m-halo { 0%, 10% { opacity: .1; } 72%, 92% { opacity: .5; } 100% { opacity: .1; } }
  .m-bit { transform-box: fill-box; transform-origin: center; animation: m-bit var(--loop) cubic-bezier(.4,0,.6,1) infinite; }
  .m2 { animation-name: m-bit2; } .m3 { animation-name: m-bit3; }
  @keyframes m-bit { 0%, 18% { transform: none; opacity: .6; } 58%, 92% { transform: translate(-58px, -52px) scale(.4); opacity: 0; } 93%, 100% { transform: none; opacity: .6; } }
  @keyframes m-bit2 { 0%, 26% { transform: none; opacity: .6; } 66%, 92% { transform: translate(-64px, 8px) scale(.4); opacity: 0; } 93%, 100% { transform: none; opacity: .6; } }
  @keyframes m-bit3 { 0%, 34% { transform: none; opacity: .6; } 74%, 92% { transform: translate(-50px, 58px) scale(.4); opacity: 0; } 93%, 100% { transform: none; opacity: .6; } }""",
))

KEY_BASE = """
  <ellipse class="k-glow" cx="128" cy="176" rx="96" ry="20" fill="#5ee0c1" filter="url(#soft)" opacity=".35"/>
  <rect x="34" y="118" width="188" height="62" rx="18" fill="#17121f"/>"""
KEY_FACE = """<rect x="34" y="104" width="188" height="62" rx="18" fill="url(#k-face)"/>
    <rect x="35.5" y="105.5" width="185" height="59" rx="16.5" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="3"/>
    <path d="M102 128 L102 140 L154 140 L154 128" fill="none" stroke="#5ee0c1" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>"""
EARLIER.append(dict(
    slug="4-space-bar", name="Space bar",
    idea="The biggest key on your keyboard, the one called Space.",
    lives="it presses down, little bits of junk pop off it, and a ring of free space spreads out around it.",
    still=f"""{KEY_BASE}
  <g opacity=".8"><rect x="74" y="62" width="10" height="10" rx="3" fill="#ff4f7b"/><rect x="122" y="48" width="9" height="9" rx="3" fill="#b4a5ff"/><rect x="170" y="66" width="8" height="8" rx="3" fill="#7aa2ff"/></g>
  <g>{KEY_FACE}</g>""",
    moving=f"""{KEY_BASE}
  <ellipse class="k-ring" cx="128" cy="140" rx="100" ry="40" fill="none" stroke="#5ee0c1" stroke-width="4"/>
  <rect class="k-bit b1" x="74" y="100" width="10" height="10" rx="3" fill="#ff4f7b"/>
  <rect class="k-bit b2" x="122" y="96" width="9" height="9" rx="3" fill="#b4a5ff"/>
  <rect class="k-bit b3" x="170" y="100" width="8" height="8" rx="3" fill="#7aa2ff"/>
  <g class="k-face">{KEY_FACE}</g>""",
    css="""
  .k-face { animation: k-face calc(var(--loop) / 2) cubic-bezier(.23,1,.32,1) infinite; }
  @keyframes k-face { 0%, 6% { transform: none; } 14%, 22% { transform: translateY(10px); } 40%, 100% { transform: none; } }
  .k-ring { transform-box: fill-box; transform-origin: center; animation: k-ring calc(var(--loop) / 2) ease-out infinite; }
  @keyframes k-ring { 0%, 14% { transform: scale(.7); opacity: 0; } 18% { opacity: .7; } 70%, 100% { transform: scale(1.25); opacity: 0; } }
  .k-glow { animation: k-glow calc(var(--loop) / 2) ease-out infinite; }
  @keyframes k-glow { 0%, 12% { opacity: .25; } 20% { opacity: .65; } 60%, 100% { opacity: .25; } }
  .k-bit { animation: k-bit calc(var(--loop) / 2) cubic-bezier(.2,.7,.3,1) infinite; opacity: 0; }
  .b2 { animation-name: k-bit2; } .b3 { animation-name: k-bit3; }
  @keyframes k-bit { 0%, 14% { transform: none; opacity: 0; } 18% { opacity: 1; } 60%, 100% { transform: translate(-14px, -50px) rotate(-30deg); opacity: 0; } }
  @keyframes k-bit2 { 0%, 14% { transform: none; opacity: 0; } 18% { opacity: 1; } 60%, 100% { transform: translate(0, -62px) rotate(20deg); opacity: 0; } }
  @keyframes k-bit3 { 0%, 14% { transform: none; opacity: 0; } 18% { opacity: 1; } 60%, 100% { transform: translate(16px, -48px) rotate(40deg); opacity: 0; } }""",
))

S_TOP = '<path d="M159.2 74 A36 36 0 1 0 128 128" fill="none" stroke="url(#s-top)" stroke-width="27" stroke-linecap="round"/>'
S_BOT = '<path d="M128 128 A36 36 0 1 1 96.8 182" fill="none" stroke="url(#s-bot)" stroke-width="27" stroke-linecap="round"/>'
EARLIER.append(dict(
    slug="5-roomy-s", name="The roomy s",
    idea="An s for Spacey that pulls apart to make room, with free space shining in the gap.",
    lives="the two halves part and a line of free space glows between them, then they settle back together.",
    still=f"""
  <g fill="#f4f0fb"><circle cx="58" cy="70" r="2"/><circle cx="200" cy="186" r="2.2"/><circle cx="204" cy="64" r="1.6"/></g>
  <g transform="translate(0 -8)">{S_TOP}</g><g transform="translate(0 8)">{S_BOT}</g>
  <rect x="76" y="126" width="104" height="5" rx="2.5" fill="#5ee0c1" filter="url(#softer)"/>
  <rect x="76" y="126" width="104" height="5" rx="2.5" fill="#5ee0c1"/>""",
    moving=f"""
  <g fill="#f4f0fb"><circle class="tw" cx="58" cy="70" r="2"/><circle class="tw tw2" cx="200" cy="186" r="2.2"/><circle class="tw tw3" cx="204" cy="64" r="1.6"/></g>
  <g class="s-top">{S_TOP}</g><g class="s-bot">{S_BOT}</g>
  <g class="s-gap"><rect x="76" y="126" width="104" height="5" rx="2.5" fill="#5ee0c1" filter="url(#softer)"/>
  <rect x="76" y="126" width="104" height="5" rx="2.5" fill="#5ee0c1"/></g>""",
    css=TWINKLE + """
  .s-top { animation: s-top var(--loop) cubic-bezier(.23,1,.32,1) infinite; }
  .s-bot { animation: s-bot var(--loop) cubic-bezier(.23,1,.32,1) infinite; }
  @keyframes s-top { 0%, 14% { transform: none; } 34%, 78% { transform: translateY(-12px); } 96%, 100% { transform: none; } }
  @keyframes s-bot { 0%, 14% { transform: none; } 34%, 78% { transform: translateY(12px); } 96%, 100% { transform: none; } }
  .s-gap { transform-box: fill-box; transform-origin: center; animation: s-gap var(--loop) cubic-bezier(.23,1,.32,1) infinite; }
  @keyframes s-gap { 0%, 18% { transform: scaleX(0); opacity: 0; } 38%, 76% { transform: scaleX(1); opacity: 1; } 94%, 100% { transform: scaleX(0); opacity: 0; } }""",
))


def tile(body: str) -> str:
    return f'<g clip-path="url(#tile)"><rect width="256" height="256" fill="url(#bg)"/>{body}</g><use href="#frame"/>'


def write_set(logos, folder: Path) -> None:
    (folder / "animated").mkdir(parents=True, exist_ok=True)
    for logo in logos:
        still = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="512" height="512"><defs>{DEFS}</defs>{tile(logo["still"])}</svg>\n'
        (folder / f'{logo["slug"]}.svg').write_text(still, encoding="utf-8")
        moving = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="512" height="512">'
                  f'<style>{BASE_CSS}{logo["css"]}\n</style><defs>{DEFS}</defs>{tile(logo["moving"])}</svg>\n')
        (folder / "animated" / f'{logo["slug"]}.svg').write_text(moving, encoding="utf-8")


def write_files() -> None:
    write_set(LOGOS, HERE)
    write_set(EARLIER, HERE / "earlier")


def write_page() -> None:
    every = LOGOS + EARLIER
    symbols = "".join(f'\n  <symbol id="s{i}" viewBox="0 0 256 256">{tile(l["still"])}</symbol>' for i, l in enumerate(every, 1))
    css = BASE_CSS + "".join(l["css"] for l in every)
    # Ids inside a moving logo must be unique once all of them share one page.
    moving = lambda i, l: l["moving"].replace('id="m-move"', f'id="m-move{i}"').replace("url(#m-move)", f"url(#m-move{i})")
    card = lambda i, l: f"""
  <section class="card"><div class="num">{i:02d}</div>
    <div class="stage"><svg viewBox="0 0 256 256">{tile(moving(i, l))}</svg></div>
    <div class="lock"><svg><use href="#s{i}"/></svg><span class="word">Spacey</span></div>
    <h2>{l["name"]}</h2><p class="idea">{l["idea"]}</p>
    <p class="lives"><b>How it moves:</b> {l["lives"]}</p>
    <div class="small"><span>small sizes</span><svg><use href="#s{i}"/></svg><svg class="tiny"><use href="#s{i}"/></svg></div></section>"""
    new_cards = "".join(card(i, l) for i, l in enumerate(LOGOS, 1))
    old_cards = "".join(card(i, l) for i, l in enumerate(EARLIER, len(LOGOS) + 1))
    cards = f"""
<h3 class="set">New options</h3>
<main class="grid">{new_cards}
</main>
<h3 class="set">The first five <span>for comparison</span></h3>
<main class="grid">{old_cards}
</main>"""
    page = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Spacey · logo options</title>
<style>
  @font-face {{ font-family: "Unbounded Variable"; src: url("../node_modules/@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2") format("woff2-variations"); font-weight: 200 900; }}
  @font-face {{ font-family: "Figtree Variable"; src: url("../node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2") format("woff2-variations"); font-weight: 300 900; }}
  :root {{ --night: #0d0b12; --card: #151119; --line: #2a2238; --text: #f4f0fb; --quiet: #a097b6; --teal: #5ee0c1; }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; min-height: 100vh; padding: 44px clamp(18px, 4vw, 56px) 60px; color: var(--text);
    background: radial-gradient(1100px 650px at 15% -10%, #14353a 0%, transparent 60%), radial-gradient(900px 600px at 110% 110%, #261d48 0%, transparent 60%), var(--night);
    font: 15px/1.5 "Figtree Variable", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; }}
  header {{ display: flex; align-items: baseline; flex-wrap: wrap; gap: 16px; margin-bottom: 32px; }}
  h1 {{ margin: 0; font: 600 40px/1 "Unbounded Variable", "Segoe UI", sans-serif; letter-spacing: -.02em; }}
  header p {{ margin: 0; color: var(--quiet); }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 20px; }}
  .card {{ position: relative; padding: 24px; border: 1px solid var(--line); border-radius: 22px; background: linear-gradient(160deg, #1b1622, var(--card)); transition: transform 240ms cubic-bezier(.2,.8,.2,1), border-color 240ms; }}
  .card:hover {{ transform: translateY(-4px); border-color: #4a3d64; }}
  .num {{ color: var(--teal); font: 700 12px/1 sans-serif; letter-spacing: 2px; }}
  .stage {{ height: 220px; display: grid; place-items: center; }}
  .stage svg {{ width: 180px; height: 180px; filter: drop-shadow(0 14px 26px rgba(0, 0, 0, .5)); }}
  .lock {{ display: flex; align-items: center; gap: 11px; margin: 6px 0 12px; }}
  .lock svg {{ width: 36px; height: 36px; flex: none; }}
  .word {{ font: 600 23px/1 "Unbounded Variable", "Segoe UI", sans-serif; letter-spacing: -.02em; }}
  h2 {{ margin: 0 0 5px; font: 600 18px/1.2 "Unbounded Variable", "Segoe UI", sans-serif; }}
  .idea {{ margin: 0 0 9px; }}
  .lives {{ margin: 0; color: var(--quiet); font-size: 14px; }}
  .lives b {{ color: var(--teal); font-weight: 600; }}
  .small {{ display: flex; gap: 12px; align-items: center; margin-top: 15px; padding-top: 13px; border-top: 1px solid var(--line); }}
  .small span {{ margin-right: auto; color: var(--quiet); font-size: 12.5px; }}
  .small svg {{ width: 40px; height: 40px; }} .small svg.tiny {{ width: 24px; height: 24px; }}
  footer {{ margin-top: 30px; color: var(--quiet); font-size: 14px; }}
  .set {{ margin: 34px 0 16px; font: 600 15px/1 "Unbounded Variable", "Segoe UI", sans-serif; letter-spacing: .02em; color: var(--teal); }}
  .set:first-of-type {{ margin-top: 0; }}
  .set span {{ margin-left: 8px; color: var(--quiet); font: 400 14px/1 "Figtree Variable", "Segoe UI", sans-serif; }}
{css}
</style>
</head>
<body>
<header>
  <h1>Spacey</h1>
  <p>Eleven logo ideas, all moving. 01–06 are new and each says at a glance that Spacey frees up space on your drive. 07–11 are the first five.</p>
</header>

<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>{DEFS}
  <!-- still copies for the lock-ups and small sizes -->{symbols}
</defs></svg>
{cards}
<footer>New: logos/1-storage-bar-s.svg to 6-clean-sweep.svg, moving versions and GIFs in logos/animated. The first five: logos/earlier.</footer>
</body>
</html>
"""
    (HERE / "animated.html").write_text(page, encoding="utf-8")


if __name__ == "__main__":
    write_files()
    write_page()
    print("wrote", len(LOGOS), "new logos,", len(EARLIER), "earlier ones, and animated.html")
