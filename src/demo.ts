// A made-up 650 GB drive, as messy as a real one, for building the screen in a browser.
// Nothing here touches a disk. Sizes and outcomes follow what a real clean looks like:
// most of it goes, Temp keeps files an app has open, and Program Files needs an administrator.

import type { Api } from "./api";
import type { Action, Current, Drive, DupSet, Item, ItemReport, Progress, Report, ScanResult } from "./types";

const GB = 1024 ** 3;
const MB = 1024 ** 2;
const U = "C:\\Users\\alex";
const L = `${U}\\AppData\\Local`;
const R = `${U}\\AppData\\Roaming`;
const DAY = 86400;
const NOW = Math.floor(Date.now() / 1000);

type Spec = [tier: 1 | 2 | 3, group: string, title: string, note: string, gb: number, paths: string[], extra?: Partial<Item>];

const LEFT = "This app was removed. These are files it left behind.";
const GPU = "Saved by your graphics card to load games faster. They rebuild on their own; a game may stutter once.";

const SPECS: Spec[] = [
  [1, "Graphics card caches", "NVIDIA graphics cache", GPU, 26.6, [`${L}\\NVIDIA\\DXCache`]],
  [1, "Graphics card caches", "Windows graphics cache", GPU, 19.5, [`${L}\\D3DSCache`]],
  [1, "Coding tool downloads", "npm downloads", "Saved downloads from the npm coding tool. They download again when needed.", 6.0, [`${L}\\npm-cache`]],
  [1, "Coding tool downloads", "pip downloads", "Saved downloads from Python's pip tool. They download again when needed.", 4.98, [`${L}\\pip\\cache`]],
  [1, "Coding tool downloads", "Electron downloads", "Saved downloads from Electron app builds. They download again when needed.", 0.4, [`${L}\\electron\\Cache`]],
  [1, "Coding tool downloads", "NuGet downloads", "Saved downloads from .NET coding tools. They download again when needed.", 0.37, [`${L}\\NuGet\\v3-cache`]],
  [1, "Game store downloads", "Epic and Fab store downloads", "Store packs you downloaded before. They download again if you use them.", 7.86, ["C:\\ProgramData\\Epic\\EpicGamesLauncher\\VaultCache"]],
  [1, "Game store downloads", "Epic launcher web files", "Web pages the Epic launcher saved. It saves them again.", 0.45, [`${L}\\EpicGamesLauncher\\Saved\\webcache_4430`]],
  [1, "Old driver installers", "NVIDIA driver downloads", "Installers for graphics drivers you already installed.", 6.1, ["C:\\ProgramData\\NVIDIA Corporation\\NVIDIA app\\UpdateFramework\\ota-artifacts", "C:\\ProgramData\\NVIDIA Corporation\\Downloader"], { needsAdmin: true }],
  [1, "Old driver installers", "GeForce NOW installer files", "Left over from installing GeForce NOW.", 0.68, [`${L}\\NVIDIA Corporation\\GeforceNowInstallerFiles`]],
  [1, "Old versions of apps", "Old versions of CapCut", "You keep the newest version. These are older ones it replaced.", 4.34, [`${L}\\CapCut\\Apps\\3.9.0.1459`, `${L}\\CapCut\\Apps\\6.6.0.2616`, `${L}\\CapCut\\Apps\\7.5.0.3053`]],
  [1, "Old versions of apps", "Docker Desktop backup", "A copy of the old Docker version, kept after an update.", 2.22, [`${L}\\Programs\\DockerDesktop.backup`]],
  [1, "Old versions of apps", "Old versions of Discord", "You keep the newest version. These are older ones it replaced.", 0.47, [`${L}\\Discord\\app-1.0.9003`]],
  [1, "Apps' temporary files", "CapCut temporary files", "CapCut makes these again when needed.", 3.29, [`${L}\\CapCut\\User Data\\Cache`]],
  [1, "Apps' temporary files", "VS Code temporary files", "VS Code makes these again when needed.", 1.06, [`${R}\\Code\\Cache`, `${R}\\Code\\CachedExtensionVSIXs`]],
  [1, "Apps' temporary files", "Steam web files", "Steam makes these again when needed.", 0.69, [`${L}\\Steam\\htmlcache`]],
  [1, "Apps' temporary files", "Discord temporary files", "Discord makes these again when needed.", 0.29, [`${R}\\discord\\Cache`]],
  [1, "Temporary files and crash reports", "Crash reports", "Saved when apps crashed. Only the app makers would use them.", 0.31, [`${L}\\CrashDumps`]],
  [1, "Temporary files and crash reports", "Your Temp folder", "Windows' temporary files. Anything an app is using right now is skipped.", 0.27, [`${L}\\Temp`]],
  [1, "Leftovers from removed apps", "Reallusion iClone / Character Creator", LEFT, 7.49, ["C:\\Users\\Public\\Documents\\Reallusion"]],
  [1, "Leftovers from removed apps", "Android Studio", LEFT, 4.6, [`${L}\\Google\\AndroidStudio2024.2`, `${L}\\Google\\AndroidStudio2025.2.3`, `${R}\\Google\\AndroidStudio2025.2.3`]],
  [1, "Leftovers from removed apps", "Antigravity", LEFT, 3.67, [`${U}\\.antigravity`, `${U}\\.antigravity-ide`, `${R}\\Antigravity`]],
  [1, "Leftovers from removed apps", "Cursor", LEFT, 1.25, [`${U}\\.cursor`, `${R}\\Cursor`]],
  [1, "Leftovers from removed apps", "Unreal Engine", LEFT, 1.12, [`${L}\\UnrealEngine`]],
  [1, "Leftovers from removed apps", "KitBash3D Cargo", LEFT, 1.03, [`${R}\\Cargo by KitBash3D`]],
  [1, "Leftovers from removed apps", "Notion", LEFT, 0.74, [`${R}\\Notion`]],
  [1, "Leftovers from removed apps", "Unity and Unity Hub", LEFT, 0.79, [`${L}\\Unity`, `${R}\\UnityHub`]],
  [1, "Leftovers from removed apps", "Overwolf", LEFT, 0.29, ["C:\\Program Files (x86)\\Overwolf"], { needsAdmin: true }],
  [1, "Leftovers from removed apps", "LDPlayer", LEFT, 0.18, ["C:\\Program Files\\ldplayer9box"], { needsAdmin: true }],
  [1, "Old update downloads", "neo4j-desktop update download", "An installer it downloaded for an update. It downloads again if needed.", 0.8, [`${L}\\neo4j-desktop-updater`]],
  [1, "Old update downloads", "antigravity update download", "An installer it downloaded for an update. It downloads again if needed.", 0.28, [`${L}\\antigravity-updater`]],
  [2, "Graphics caches of games and apps", "app.skuza.vodka graphics cache (pipelines)", "Saved so it starts faster. It's made again next time, so the first start is slower.", 21.0, [`${R}\\app.skuza.vodka\\cache\\pipelines`]],
  [2, "Graphics caches of games and apps", "darner graphics cache (cache)", "Saved so it starts faster. It's made again next time, so the first start is slower.", 1.55, [`${L}\\darner\\cache`]],
  [2, "Coding libraries", "Gradle libraries", "Used to build Android and Java apps. They download again on the next build.", 9.22, [`${U}\\.gradle\\caches`, `${U}\\.gradle\\wrapper\\dists`]],
  [2, "Coding libraries", "NuGet libraries", "Used to build .NET apps. They download again on the next build.", 1.75, [`${U}\\.nuget\\packages`]],
  [2, "Coding libraries", "Dart and Flutter libraries", "Used to build Flutter apps. They download again on the next build.", 0.91, [`${L}\\Pub\\Cache`]],
  [2, "Coding libraries", "Playwright test browsers", "Browsers used to test websites. Run npx playwright install to get them back.", 0.89, [`${L}\\ms-playwright`]],
  [2, "Coding build files", "vertex-build build files (Rust)", "Files made when your code was built. The next build will take longer.", 4.95, [`${L}\\vertex-build`]],
  [2, "Coding build files", "downbeat-build build files (Rust)", "Files made when your code was built. The next build will take longer.", 3.47, [`${L}\\downbeat-build`]],
  [2, "AI models you haven't used in a while", "Whisper speech models", "Not used in 17 months. They download again if needed.", 4.95, [`${U}\\.cache\\whisper`]],
  [2, "Visual Studio setup files", "Visual Studio setup files", "Setup files Visual Studio keeps. They download again if you repair or change it.", 6.05, ["C:\\ProgramData\\Microsoft\\VisualStudio\\Packages"], { needsAdmin: true }],
  [2, "Browser temporary files", "Chrome temporary files", "Saved copies of websites. Sites may load a little slower once. You stay signed in.", 4.4, [`${L}\\Google\\Chrome\\User Data\\Default\\Service Worker\\CacheStorage`]],
  [2, "Browser temporary files", "Edge temporary files", "Saved copies of websites. Sites may load a little slower once. You stay signed in.", 0.46, [`${L}\\Microsoft\\Edge\\User Data\\Default\\Cache`]],
  [2, "Extra installer copies", "Spare Figma installer", "A spare installer for new Windows users. The app itself stays.", 0.67, ["C:\\ProgramData\\alex\\Figma"]],
  [2, "Extra installer copies", "Spare Discord installer", "Installs Discord for new Windows users. Discord itself stays.", 0.11, ["C:\\ProgramData\\SquirrelMachineInstalls"], { needsAdmin: true }],
  [2, "Leftovers that may have your saves", "Neo4j databases", "Neo4j was removed, but your databases may still be in here.", 1.65, [`${U}\\.Neo4jDesktop2`], { holdsData: true }],
  [2, "Leftovers that may have your saves", "Minecraft worlds", "Minecraft isn't installed, but your worlds and saves are here.", 0.71, [`${R}\\.minecraft`], { holdsData: true }],
  [2, "Leftovers that may have your saves", "MongoDB data", "MongoDB was removed, but its database files are still here.", 0.52, ["C:\\Program Files\\MongoDB"], { holdsData: true, needsAdmin: true }],
  [2, "Leftovers that may have your saves", "Hogwarts Legacy saves", "The game isn't installed, but your saves are here.", 0.17, [`${L}\\Hogwarts Legacy`], { holdsData: true }],
  [3, "Docker (a coding tool)", "Unused Docker images", "Removes Docker images and containers you aren't using. Your saved data (volumes) stays.", 20.3, [`${L}\\Docker\\wsl\\disk\\docker_data.vhdx`], { action: "dockerPrune" }],
  [3, "AI models you use", "Hugging Face models", "You used these recently. If removed, they download again, which can take a while.", 5.7, [`${U}\\.cache\\huggingface`]],
  [3, "AI models you use", "OmniVoice models", "You used these recently. If removed, they download again, which can take a while.", 5.42, [`${L}\\OmniVoice\\hf_cache`]],
  [3, "Coding kits (SDKs)", "Android SDK", "Tools for making Android apps. Only remove if you don't make them anymore.", 9.2, [`${L}\\Android\\Sdk`]],
  [3, "Coding kits (SDKs)", "Visual Studio Android tools", "Android tools added by Visual Studio. Only remove if you don't make Android apps.", 3.19, ["C:\\Program Files (x86)\\Android"], { needsAdmin: true }],
  [3, "Coding kits (SDKs)", "Flutter SDK", "Tools for making Flutter apps. Only remove if you don't make them anymore.", 2.99, ["C:\\flutter"]],
  [3, "Hibernation file", "Hibernation file (hiberfil.sys)", "Turns off hibernation and Fast Startup to free this space.", 6.29, ["C:\\hiberfil.sys"], { action: "hibernateOff", needsAdmin: true }],
  [3, "Setup files in Downloads", "TableauDesktop-64bit-2026-3-1.exe", "A setup file. You can download it again if you need it.", 0.91, [`${U}\\Downloads\\TableauDesktop-64bit-2026-3-1.exe`]],
  [3, "Setup files in Downloads", "neo4j-desktop-2.0.5-x64.exe", "A setup file. You can download it again if you need it.", 0.74, [`${U}\\Downloads\\Installers\\neo4j-desktop-2.0.5-x64.exe`]],
  [3, "Setup files in Downloads", "DLSS.5.MANAGER.1.3.8.exe", "A setup file. You can download it again if you need it.", 0.63, [`${U}\\Downloads\\DLSS.5.MANAGER.1.3.8.exe`]],
  [3, "Setup files in Downloads", "TableauPublicDesktop-64bit-2026-1-0.exe", "A setup file. You can download it again if you need it.", 0.55, [`${U}\\Downloads\\Installers\\TableauPublicDesktop-64bit-2026-1-0.exe`]],
  [3, "Big old files in Downloads", "Predator Sense_Acer_5.0.1341_W11x64_A", "Not changed in 31 months.", 1.13, [`${U}\\Downloads\\Predator Sense_Acer_5.0.1341_W11x64_A`]],
  [3, "Big old files in Downloads", "elasticsearch-9.0.0-windows-x86_64", "Not changed in 20 months.", 0.75, [`${U}\\Downloads\\elasticsearch-9.0.0-windows-x86_64`]],
  [3, "Old AI chat work folders", "Old work folders", "Work folders from AI chat apps older than a week.", 4.18, [`${L}\\ChatApp-Data\\workspaces\\scratch-workspaces\\a81f3c2e`]],
  [3, "Linux on Windows (WSL)", "EdgeDB.WSL.1 (Linux system)", "Deletes the Linux system “EdgeDB.WSL.1” and everything in it.", 1.41, [`${R}\\edgedb\\wsl\\EdgeDB.WSL.1\\ext4.vhdx`], { action: "wslUnregister" }],
  [3, "Folders no app seems to use", "SolidDocuments", "No app on this PC uses this name. Last changed Mar 2025.", 0.31, [`${L}\\SolidDocuments`]],
];

function makeItems(): Item[] {
  return SPECS.map(([tier, group, title, note, gb, paths, extra], i) => {
    const size = Math.round(gb * GB);
    const each = Math.floor(size / paths.length);
    return {
      id: `d${i}`,
      tier,
      group,
      title,
      note,
      size,
      newest: NOW - (i % 9) * 40 * DAY,
      targets: paths.map((path, j) => ({ path, size: j === paths.length - 1 ? size - each * (paths.length - 1) : each, contentsOnly: false })),
      action: "delete" as Action,
      needsAdmin: false,
      holdsData: false,
      arg: null,
      ...extra,
    };
  });
}

function makeDupes(): DupSet[] {
  const d = (id: string, name: string, each: number, folder: boolean, paths: string[]): DupSet => ({
    id,
    name,
    each,
    folder,
    copies: paths.map((path, i) => ({ path, modified: NOW - (300 - i * 20) * DAY })),
  });
  return [
    d("c1", "LoveStory", 1.24 * GB, true, [`${U}\\Videos\\LoveStory`, `${U}\\Downloads\\LoveStory (1)`]),
    d("c2", "react-resources-main", 0.66 * GB, true, [`${U}\\Documents\\react-resources-main`, `${U}\\Downloads\\react-resources-main`]),
    d("c3", "Portfolio.zip", 0.43 * GB, false, [`${U}\\Documents\\Portfolio.zip`, `${U}\\Downloads\\Portfolio.zip`, `${U}\\Desktop\\Portfolio - Copy.zip`]),
    d("c4", "First Vid demo.mp4", 0.21 * GB, false, [`${U}\\Videos\\First Vid demo.mp4`, `${U}\\Downloads\\First Vid demo.mp4`]),
    d("c5", "1106.mp4", 0.11 * GB, false, [`${U}\\Videos\\1106.mp4`, `${U}\\Downloads\\1106 (1).mp4`]),
    d("c6", "Assignment_7.pdf", 40 * MB, false, [`${U}\\Documents\\School\\Assignment_7.pdf`, `${U}\\Downloads\\Assignment_7.pdf`]),
    d("c7", "Magisk-v29.0.apk", 11 * MB, false, [`${U}\\Documents\\Phone\\Magisk-v29.0.apk`, `${U}\\Downloads\\Magisk-v29.0.apk`]),
    d("c8", "IMG_2041.HEIC", 4 * MB, false, [`${U}\\Pictures\\2026\\IMG_2041.HEIC`, `${U}\\Pictures\\Phone\\IMG_2041.HEIC`, `${U}\\Downloads\\IMG_2041.HEIC`]),
  ];
}

const TOTAL = 653 * GB;
// ?free=250 tries the layout with a roomier drive, like a real one after a clean.
let free = (Number(new URLSearchParams(location.search).get("free")) || 78.2) * GB;
let items: Item[] = [];
let dupes: DupSet[] = [];
let lastReport: Report | null = null;
let adminLeft: { item: Item; report: ItemReport }[] = [];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const speed = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.3 : 1);

function outcome(item: Item): ItemReport {
  const base = { id: item.id, title: item.title, group: item.group, tier: item.tier, expected: item.size, recycled: false };
  if (item.title === "Your Temp folder" || item.title === "Epic launcher web files") {
    const left = item.title === "Your Temp folder" ? 260 * MB : 1 * MB;
    return { ...base, cleared: item.size - left, left, reasons: [{ kind: "inUse", text: "Epic Games Launcher has these files open. Close it and try again.", apps: ["Epic Games Launcher"], paths: [item.targets[0].path], bytes: left }] };
  }
  if (item.action === "dockerPrune") {
    return { ...base, cleared: 0, left: item.size, reasons: [{ kind: "admin", text: "Freed 17.3 GB inside Docker. To give the space back to Windows, close Docker Desktop and press Finish (needs admin permission).", apps: [], paths: [], bytes: item.size }] };
  }
  if (item.needsAdmin) {
    const text = item.action === "hibernateOff" ? "Turning off hibernation needs admin permission." : "Windows needs admin permission to remove these.";
    return { ...base, cleared: 0, left: item.size, reasons: [{ kind: "admin", text, apps: [], paths: item.targets.map((t) => t.path).slice(0, 3), bytes: item.size }] };
  }
  return { ...base, cleared: item.size, left: 0, reasons: [] };
}

function totals(reports: ItemReport[], freeBefore: number, finished: boolean): Report {
  const r: Report = { expected: 0, cleared: 0, left: 0, recycled: 0, freeBefore, freeAfter: free, items: reports, adminCanFinish: false, finishCommand: null, finishedAsAdmin: finished };
  for (const i of reports) {
    r.expected += i.expected;
    r.left += i.left;
    if (i.recycled) r.recycled += i.cleared;
    else r.cleared += i.cleared;
  }
  r.adminCanFinish = !finished && reports.some((i) => i.left > 0 && i.reasons.some((x) => x.kind === "admin"));
  if (r.adminCanFinish) {
    r.finishCommand = `& 'C:\\Program Files\\Spacey\\spacey.exe' --finish 'C:\\Users\\alex\\AppData\\Local\\Temp\\Spacey\\finish-${NOW}.json'`;
  }
  return r;
}

function shrink(item: Item, left: number): Item {
  const ratio = left / item.size;
  return { ...item, size: left, targets: item.targets.map((t) => ({ ...t, size: Math.round(t.size * ratio) })) };
}

export const demo: Api = {
  live: false,
  async drives(): Promise<Drive[]> {
    return [
      { root: "C:\\", label: "", total: TOTAL, free, system: true },
      { root: "P:\\", label: "Games", total: 300 * GB, free: 90.8 * GB, system: false },
    ];
  },
  async scan(root: string, onProgress: (p: Progress) => void): Promise<ScanResult> {
    const used = TOTAL - free;
    // ?scan=20 makes the scan last 20 seconds, about as long as a real one, for checking the radar.
    const secs = Number(new URLSearchParams(location.search).get("scan"));
    const steps = secs > 0 ? Math.round((secs * 1000) / 60) : Math.round(46 * speed());
    for (let i = 1; i <= steps; i++) {
      await wait(60);
      const t = i / steps;
      onProgress({ phase: "scan", done: Math.round(used * (1 - Math.pow(1 - t, 1.6)) * 0.94), total: used, label: `${Math.round(2_700_000 * t)}` });
    }
    onProgress({ phase: "sort", done: 0, total: 0, label: "" });
    await wait(500 * speed());
    items = makeItems();
    dupes = [];
    return { root, total: TOTAL, free, counted: used * 0.94, files: 2_776_402, unreadable: 138, items, tookMs: 214_000, elevated: false };
  },
  async cancel() {},
  async findCopies(onProgress: (p: Progress) => void): Promise<DupSet[]> {
    const total = 9.4 * GB;
    for (let i = 1; i <= 24; i++) {
      await wait(90 * speed());
      onProgress({ phase: "copies", done: (total * i) / 24, total, label: "" });
    }
    dupes = makeDupes();
    return dupes;
  },
  async clean(ids, copyIds, onProgress, onItem): Promise<Report> {
    const freeBefore = free;
    const picked = items.filter((i) => ids.includes(i.id));
    const sets = dupes.filter((d) => copyIds.includes(d.id));
    const total = picked.length + sets.length;
    const reports: ItemReport[] = [];
    let n = 0;
    for (const item of picked) {
      await wait((90 + Math.min(500, item.size / GB / 0.08)) * speed());
      const r = outcome(item);
      free += r.cleared;
      reports.push(r);
      onProgress({ phase: "clean", done: ++n, total, label: item.title });
      onItem(r);
    }
    for (const set of sets) {
      await wait(80 * speed());
      const extra = set.each * (set.copies.length - 1);
      const r: ItemReport = { id: set.id, title: set.name, group: "Copies", tier: 0, expected: extra, cleared: extra, left: 0, reasons: [], recycled: true };
      reports.push(r);
      onProgress({ phase: "clean", done: ++n, total, label: set.name });
      onItem(r);
    }
    adminLeft = picked.flatMap((item) => {
      const report = reports.find((r) => r.id === item.id)!;
      return report.left > 0 && report.reasons.some((x) => x.kind === "admin") ? [{ item, report }] : [];
    });
    items = items.flatMap((i) => {
      const r = reports.find((x) => x.id === i.id);
      if (!r) return [i];
      return r.left > 0 ? [shrink(i, r.left)] : [];
    });
    dupes = dupes.filter((d) => !copyIds.includes(d.id));
    lastReport = totals(reports, freeBefore, false);
    return lastReport;
  },
  async finishAsAdmin(): Promise<Report> {
    if (!lastReport) throw new Error("Nothing needs admin permission right now.");
    await wait(1600 * speed());
    for (const { item, report } of adminLeft) {
      const prev = lastReport.items.find((r) => r.id === report.id)!;
      if (item.action === "dockerPrune") {
        const left = 5.03 * GB;
        free += prev.left - left;
        prev.left = left;
        prev.cleared = prev.expected - left;
        prev.reasons = [{ kind: "kept", text: "What's left is Docker itself and your saved data.", apps: [], paths: [], bytes: left }];
      } else {
        free += prev.left;
        prev.cleared = prev.expected;
        prev.left = 0;
        prev.reasons = [];
      }
      items = items.flatMap((i) => (i.id !== item.id ? [i] : prev.left > 0 ? [shrink(i, prev.left)] : []));
    }
    adminLeft = [];
    lastReport = totals(lastReport.items, lastReport.freeBefore, true);
    return lastReport;
  },
  async checkFinished() {
    return null;
  },
  async current(): Promise<Current> {
    return { items, dupes, free };
  },
  async reveal() {},
};
