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

const LEFT = "Uninstalled. What it left behind can go.";
const GPU = "Rebuilt automatically. Games may stutter for a moment the first time.";

const SPECS: Spec[] = [
  [1, "GPU shader caches", "NVIDIA DirectX cache", GPU, 26.6, [`${L}\\NVIDIA\\DXCache`]],
  [1, "GPU shader caches", "Windows DirectX cache", GPU, 19.5, [`${L}\\D3DSCache`]],
  [1, "Package caches", "npm cache", "Packages download again when a project needs them.", 6.0, [`${L}\\npm-cache`]],
  [1, "Package caches", "pip cache", "Python packages download again when needed.", 4.98, [`${L}\\pip\\cache`]],
  [1, "Package caches", "Electron downloads", "Downloaded again by the next Electron build.", 0.4, [`${L}\\electron\\Cache`]],
  [1, "Package caches", "NuGet download cache", "Downloads again when a .NET project builds.", 0.37, [`${L}\\NuGet\\v3-cache`]],
  [1, "Game launcher downloads", "Epic / Fab asset downloads", "Marketplace packs, downloaded again if you add them to a project.", 7.86, ["C:\\ProgramData\\Epic\\EpicGamesLauncher\\VaultCache"]],
  [1, "Game launcher downloads", "Epic launcher web cache", "The launcher's own browser cache.", 0.45, [`${L}\\EpicGamesLauncher\\Saved\\webcache_4430`]],
  [1, "Driver installer leftovers", "NVIDIA driver downloads", "Packages for drivers that are already installed.", 6.1, ["C:\\ProgramData\\NVIDIA Corporation\\NVIDIA app\\UpdateFramework\\ota-artifacts", "C:\\ProgramData\\NVIDIA Corporation\\Downloader"], { needsAdmin: true }],
  [1, "Driver installer leftovers", "GeForce NOW installer files", "Left from installing GeForce NOW.", 0.68, [`${L}\\NVIDIA Corporation\\GeforceNowInstallerFiles`]],
  [1, "Old app versions", "Old versions of CapCut", "The newest version stays; these are the ones it replaced.", 4.34, [`${L}\\CapCut\\Apps\\3.9.0.1459`, `${L}\\CapCut\\Apps\\6.6.0.2616`, `${L}\\CapCut\\Apps\\7.5.0.3053`]],
  [1, "Old app versions", "Docker Desktop backup", "A copy of the previous Docker version kept after an update.", 2.22, [`${L}\\Programs\\DockerDesktop.backup`]],
  [1, "Old app versions", "Old versions of Discord", "The newest version stays; these are the ones it replaced.", 0.47, [`${L}\\Discord\\app-1.0.9003`]],
  [1, "App caches", "CapCut cache", "Rebuilt by CapCut.", 3.29, [`${L}\\CapCut\\User Data\\Cache`]],
  [1, "App caches", "VS Code caches", "Rebuilt by VS Code.", 1.06, [`${R}\\Code\\Cache`, `${R}\\Code\\CachedExtensionVSIXs`]],
  [1, "App caches", "Steam web cache", "Rebuilt by Steam.", 0.69, [`${L}\\Steam\\htmlcache`]],
  [1, "App caches", "Discord cache", "Rebuilt by Discord.", 0.29, [`${R}\\discord\\Cache`]],
  [1, "Temp files and crash dumps", "Crash dumps", "Saved when apps crashed. Only useful to their developers.", 0.31, [`${L}\\CrashDumps`]],
  [1, "Temp files and crash dumps", "Your Temp folder", "Files apps are using right now are skipped.", 0.27, [`${L}\\Temp`]],
  [1, "Leftovers of uninstalled apps", "Reallusion iClone / Character Creator", LEFT, 7.49, ["C:\\Users\\Public\\Documents\\Reallusion"]],
  [1, "Leftovers of uninstalled apps", "Android Studio", LEFT, 4.6, [`${L}\\Google\\AndroidStudio2024.2`, `${L}\\Google\\AndroidStudio2025.2.3`, `${R}\\Google\\AndroidStudio2025.2.3`]],
  [1, "Leftovers of uninstalled apps", "Antigravity", LEFT, 3.67, [`${U}\\.antigravity`, `${U}\\.antigravity-ide`, `${R}\\Antigravity`]],
  [1, "Leftovers of uninstalled apps", "Cursor", LEFT, 1.25, [`${U}\\.cursor`, `${R}\\Cursor`]],
  [1, "Leftovers of uninstalled apps", "Unreal Engine", LEFT, 1.12, [`${L}\\UnrealEngine`]],
  [1, "Leftovers of uninstalled apps", "KitBash3D Cargo", LEFT, 1.03, [`${R}\\Cargo by KitBash3D`]],
  [1, "Leftovers of uninstalled apps", "Notion", LEFT, 0.74, [`${R}\\Notion`]],
  [1, "Leftovers of uninstalled apps", "Unity and Unity Hub", LEFT, 0.79, [`${L}\\Unity`, `${R}\\UnityHub`]],
  [1, "Leftovers of uninstalled apps", "Overwolf", LEFT, 0.29, ["C:\\Program Files (x86)\\Overwolf"], { needsAdmin: true }],
  [1, "Leftovers of uninstalled apps", "LDPlayer", LEFT, 0.18, ["C:\\Program Files\\ldplayer9box"], { needsAdmin: true }],
  [1, "Old updater downloads", "neo4j-desktop updater download", "The installer it downloaded last time. Downloads again if needed.", 0.8, [`${L}\\neo4j-desktop-updater`]],
  [1, "Old updater downloads", "antigravity updater download", "The installer it downloaded last time. Downloads again if needed.", 0.28, [`${L}\\antigravity-updater`]],
  [2, "Shader caches of games and tools", "app.skuza.vodka shader cache", "Rebuilt the next time it runs; the first launch is slower.", 21.0, [`${R}\\app.skuza.vodka\\cache\\pipelines`]],
  [2, "Shader caches of games and tools", "darner shader cache", "Rebuilt the next time it runs; the first launch is slower.", 1.55, [`${L}\\darner\\cache`]],
  [2, "Developer caches", "Gradle caches", "Downloaded again by the next Android or Java build.", 9.22, [`${U}\\.gradle\\caches`, `${U}\\.gradle\\wrapper\\dists`]],
  [2, "Developer caches", "NuGet packages", "Restored by the next .NET build.", 1.75, [`${U}\\.nuget\\packages`]],
  [2, "Developer caches", "Dart and Flutter packages", "Downloaded again by the next Flutter build.", 0.91, [`${L}\\Pub\\Cache`]],
  [2, "Developer caches", "Playwright browsers", "Run `npx playwright install` to get them back.", 0.89, [`${L}\\ms-playwright`]],
  [2, "Build folders", "vertex-build (Rust build)", "Build output. The next build starts from scratch and takes longer.", 4.95, [`${L}\\vertex-build`]],
  [2, "Build folders", "downbeat-build (Rust build)", "Build output. The next build starts from scratch and takes longer.", 3.47, [`${L}\\downbeat-build`]],
  [2, "AI models you haven't used lately", "Whisper models", "Not used for 17 months. Downloaded again if needed.", 4.95, [`${U}\\.cache\\whisper`]],
  [2, "Visual Studio package cache", "Visual Studio packages", "Downloaded again if you repair or change Visual Studio. Its install records stay.", 6.05, ["C:\\ProgramData\\Microsoft\\VisualStudio\\Packages"], { needsAdmin: true }],
  [2, "Browser caches", "Chrome caches", "Sites load a little slower the first time. You stay signed in.", 4.4, [`${L}\\Google\\Chrome\\User Data\\Default\\Service Worker\\CacheStorage`]],
  [2, "Browser caches", "Edge caches", "Sites load a little slower the first time. You stay signed in.", 0.46, [`${L}\\Microsoft\\Edge\\User Data\\Default\\Cache`]],
  [2, "Spare installer copies", "Figma machine installer", "An old copy that installs it for new Windows accounts. The app stays installed.", 0.67, ["C:\\ProgramData\\alex\\Figma"]],
  [2, "Spare installer copies", "Discord machine installer", "Installs Discord for new Windows accounts. Discord stays installed.", 0.11, ["C:\\ProgramData\\SquirrelMachineInstalls"], { needsAdmin: true }],
  [2, "Leftovers that may hold your data", "Neo4j databases", "Neo4j Desktop is gone, but your local databases live here.", 1.65, [`${U}\\.Neo4jDesktop2`], { holdsData: true }],
  [2, "Leftovers that may hold your data", "Minecraft worlds", "Minecraft isn't installed. Your worlds and saves are here.", 0.71, [`${R}\\.minecraft`], { holdsData: true }],
  [2, "Leftovers that may hold your data", "MongoDB data", "The MongoDB server is gone; its database files remain.", 0.52, ["C:\\Program Files\\MongoDB"], { holdsData: true, needsAdmin: true }],
  [2, "Leftovers that may hold your data", "Hogwarts Legacy saves", "The game isn't installed. Your saves are here.", 0.17, [`${L}\\Hogwarts Legacy`], { holdsData: true }],
  [3, "Docker images and containers", "Docker images and containers", "Removes unused images, containers and build cache. Volumes stay.", 20.3, [`${L}\\Docker\\wsl\\disk\\docker_data.vhdx`], { action: "dockerPrune" }],
  [3, "AI models you use", "Hugging Face models", "Used recently. Downloaded again if deleted, which can take a while.", 5.7, [`${U}\\.cache\\huggingface`]],
  [3, "AI models you use", "OmniVoice models", "Used recently. Downloaded again if deleted, which can take a while.", 5.42, [`${L}\\OmniVoice\\hf_cache`]],
  [3, "Developer kits", "Android SDK", "Only if you're done with Android work.", 9.2, [`${L}\\Android\\Sdk`]],
  [3, "Developer kits", "Visual Studio Android tools", "Remove from the Visual Studio Installer if you don't build for Android.", 3.19, ["C:\\Program Files (x86)\\Android"], { needsAdmin: true }],
  [3, "Developer kits", "Flutter SDK", "Only if you're done with Flutter work.", 2.99, ["C:\\flutter"]],
  [3, "Hibernation file", "hiberfil.sys", "Turns off hibernation, and with it Fast Startup.", 6.29, ["C:\\hiberfil.sys"], { action: "hibernateOff", needsAdmin: true }],
  [3, "Installers in Downloads", "TableauDesktop-64bit-2026-3-1.exe", "An installer. Download it again if you ever need it.", 0.91, [`${U}\\Downloads\\TableauDesktop-64bit-2026-3-1.exe`]],
  [3, "Installers in Downloads", "neo4j-desktop-2.0.5-x64.exe", "An installer. Download it again if you ever need it.", 0.74, [`${U}\\Downloads\\Installers\\neo4j-desktop-2.0.5-x64.exe`]],
  [3, "Installers in Downloads", "DLSS.5.MANAGER.1.3.8.exe", "An installer. Download it again if you ever need it.", 0.63, [`${U}\\Downloads\\DLSS.5.MANAGER.1.3.8.exe`]],
  [3, "Installers in Downloads", "TableauPublicDesktop-64bit-2026-1-0.exe", "An installer. Download it again if you ever need it.", 0.55, [`${U}\\Downloads\\Installers\\TableauPublicDesktop-64bit-2026-1-0.exe`]],
  [3, "Big old files in Downloads", "Predator Sense_Acer_5.0.1341_W11x64_A", "Unchanged for 31 months.", 1.13, [`${U}\\Downloads\\Predator Sense_Acer_5.0.1341_W11x64_A`]],
  [3, "Big old files in Downloads", "elasticsearch-9.0.0-windows-x86_64", "Unchanged for 20 months.", 0.75, [`${U}\\Downloads\\elasticsearch-9.0.0-windows-x86_64`]],
  [3, "Old AI chat work folders", "Old scratch workspaces", "Work folders from AI chat apps older than a week.", 4.18, [`${L}\\ChatApp-Data\\workspaces\\scratch-workspaces\\a81f3c2e`]],
  [3, "Linux distros (WSL)", "EdgeDB.WSL.1 (Linux distro)", "Deletes the Linux distro “EdgeDB.WSL.1” and everything inside it.", 1.41, [`${R}\\edgedb\\wsl\\EdgeDB.WSL.1\\ext4.vhdx`], { action: "wslUnregister" }],
  [3, "Not linked to any installed app", "SolidDocuments", "Nothing installed on this PC uses this name. Last changed Mar 2025.", 0.31, [`${L}\\SolidDocuments`]],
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
let free = 78.2 * GB;
let items: Item[] = [];
let dupes: DupSet[] = [];
let lastReport: Report | null = null;
let adminLeft: { item: Item; report: ItemReport }[] = [];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const speed = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.3 : 1);

function outcome(item: Item): ItemReport {
  const base = { id: item.id, title: item.title, group: item.group, tier: item.tier, expected: item.size, recycled: false };
  if (item.title === "Your Temp folder" || item.title === "Epic launcher web cache") {
    const left = item.title === "Your Temp folder" ? 260 * MB : 1 * MB;
    return { ...base, cleared: item.size - left, left, reasons: [{ kind: "inUse", text: "Epic Games Launcher has these files open. Close it and try again.", apps: ["Epic Games Launcher"], paths: [item.targets[0].path], bytes: left }] };
  }
  if (item.action === "dockerPrune") {
    return { ...base, cleared: 0, left: item.size, reasons: [{ kind: "admin", text: "Freed 17.3 GB inside Docker. The disk file only shrinks when you finish as administrator, with Docker Desktop closed.", apps: [], paths: [], bytes: item.size }] };
  }
  if (item.needsAdmin) {
    const text = item.action === "hibernateOff" ? "Turning off hibernation needs an administrator." : "Windows lets only an administrator remove these.";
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
    r.finishCommand = `& 'C:\\Program Files\\Strata\\strata.exe' --finish 'C:\\Users\\alex\\AppData\\Local\\Temp\\Strata\\finish-${NOW}.json'`;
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
    const steps = Math.round(46 * speed());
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
    if (!lastReport) throw new Error("Nothing is waiting for an administrator.");
    await wait(1600 * speed());
    for (const { item, report } of adminLeft) {
      const prev = lastReport.items.find((r) => r.id === report.id)!;
      if (item.action === "dockerPrune") {
        const left = 5.03 * GB;
        free += prev.left - left;
        prev.left = left;
        prev.cleared = prev.expected - left;
        prev.reasons = [{ kind: "kept", text: "What is left is Docker's own system and your volumes.", apps: [], paths: [], bytes: left }];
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
