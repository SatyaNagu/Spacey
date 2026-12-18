//! Turns a scanned drive into the three tiers.
//!
//! Tier 1 is safe: caches that rebuild themselves, temp files, and what uninstalled apps left
//! behind (each one checked against what is really installed). Tier 2 is safe but costs
//! something: a re-download, a slower first run, or saves the user may still want. Tier 3 is
//! the user's call: things they may still use.

use std::{collections::HashSet, fs, path::Path};

use super::{
    inventory::Inventory,
    places::{glob, norm, Places},
    types::{Action, Item, Target},
    walk::Index,
};

pub struct Ctx<'a> {
    pub places: &'a Places,
    pub idx: &'a Index,
    pub inv: &'a Inventory,
    pub now: i64,
    pub elevated: bool,
}

const DAY: i64 = 86_400;
const MB: u64 = 1024 * 1024;

// Tier 1
const G_GPU: &str = "Graphics card caches";
const G_PKG: &str = "Coding tool downloads";
const G_LAUNCH: &str = "Game store downloads";
const G_DRIVER: &str = "Old driver installers";
const G_OLDVER: &str = "Old versions of apps";
const G_APPCACHE: &str = "Apps' temporary files";
const G_TEMP: &str = "Temporary files and crash reports";
const G_LEFT: &str = "Leftovers from removed apps";
const G_UPD: &str = "Old update downloads";
const G_BIN: &str = "Recycle Bin";
const G_WINUPD: &str = "Old Windows update files";
// Tier 2
const G_SHADER: &str = "Graphics caches of games and apps";
const G_DEV: &str = "Coding libraries";
const G_BUILD: &str = "Coding build files";
const G_MODELS: &str = "AI models you haven't used in a while";
const G_VS: &str = "Visual Studio setup files";
const G_BROWSER: &str = "Browser temporary files";
const G_SPARE: &str = "Extra installer copies";
const G_DATA: &str = "Leftovers that may have your saves";
const G_WINOLD: &str = "Your old Windows";
// Tier 3
const G_DOCKER: &str = "Docker (a coding tool)";
const G_WSL: &str = "Linux on Windows (WSL)";
const G_MODELS_USE: &str = "AI models you use";
const G_KITS: &str = "Coding kits (SDKs)";
const G_INSTALLERS: &str = "Setup files in Downloads";
const G_BIGOLD: &str = "Big old files in Downloads";
const G_HIBER: &str = "Hibernation file";
const G_UNLINKED: &str = "Folders no app seems to use";
const G_SCRATCH: &str = "Old AI chat work folders";
const G_BACKUPS: &str = "iPhone and iPad backups";

const LEFT_NOTE: &str = "This app was removed. These are files it left behind.";

/// A rule written down ahead of time. `paths` use the places in `Places::expand`.
/// A path starting with `+` means "what is inside"; with `_` it also keeps names starting with "_".
/// `unless` lists proofs that the app is still here; if any holds, the rule does not apply.
struct Known {
    tier: u8,
    group: &'static str,
    title: &'static str,
    note: &'static str,
    paths: &'static [&'static str],
    unless: &'static [&'static str],
    data: bool,
}

const fn k(
    tier: u8,
    group: &'static str,
    title: &'static str,
    note: &'static str,
    paths: &'static [&'static str],
    unless: &'static [&'static str],
) -> Known {
    Known { tier, group, title, note, paths, unless, data: false }
}

const fn d(title: &'static str, note: &'static str, paths: &'static [&'static str], unless: &'static [&'static str]) -> Known {
    Known { tier: 2, group: G_DATA, title, note, paths, unless, data: true }
}

const fn left(title: &'static str, paths: &'static [&'static str], unless: &'static [&'static str]) -> Known {
    Known { tier: 1, group: G_LEFT, title, note: LEFT_NOTE, paths, unless, data: false }
}

const GPU_NOTE: &str = "Saved by your graphics card to load games faster. They rebuild on their own; a game may stutter once.";

/// A Mac's own places. `{LIB}` is ~/Library and `{U}` the home folder; on Windows `{LIB}` does not
/// exist, so none of these apply there. The specific rules come before the catch-all ones, because
/// a folder already claimed by one finding is not counted again.
static MAC: &[Known] = &[
    // ---------- Tier 1 ----------
    k(1, G_PKG, "Homebrew downloads", "Saved downloads from Homebrew. They download again when needed.", &[r"+{LIB}\Caches\Homebrew"], &[]),
    k(1, G_PKG, "npm downloads", "Saved downloads from the npm coding tool. They download again when needed.", &[r"+{U}\.npm\_cacache"], &[]),
    k(1, G_PKG, "pip downloads", "Saved downloads from Python's pip tool. They download again when needed.", &[r"+{LIB}\Caches\pip"], &[]),
    k(1, G_PKG, "Yarn downloads", "Saved downloads from the Yarn coding tool. They download again when needed.", &[r"+{LIB}\Caches\Yarn"], &[]),
    k(1, G_PKG, "CocoaPods downloads", "Saved downloads from CocoaPods. They download again when needed.", &[r"+{LIB}\Caches\CocoaPods"], &[]),
    k(1, G_PKG, "Go build files", "Saved by the Go coding tool. Made again on the next build.", &[r"+{LIB}\Caches\go-build"], &[]),
    k(1, G_APPCACHE, "Spotify streaming files", "Songs you streamed before. They stream again when you play them. Your downloads stay.", &[r"+{LIB}\Caches\com.spotify.client"], &[]),
    k(1, G_APPCACHE, "VS Code temporary files", "VS Code makes these again when needed.", &[r"+{LIB}\Application Support\Code\Cache", r"+{LIB}\Application Support\Code\CachedData", r"+{LIB}\Application Support\Code\CachedExtensionVSIXs", r"+{LIB}\Application Support\Code\logs"], &[]),
    k(1, G_APPCACHE, "Discord temporary files", "Discord makes these again when needed.", &[r"+{LIB}\Application Support\discord\Cache", r"+{LIB}\Application Support\discord\Code Cache"], &[]),
    k(1, G_APPCACHE, "Slack temporary files", "Slack makes these again when needed.", &[r"+{LIB}\Application Support\Slack\Cache", r"+{LIB}\Application Support\Slack\Code Cache"], &[]),
    k(1, G_APPCACHE, "Teams temporary files", "Teams makes these again when needed.", &[r"+{LIB}\Application Support\Microsoft\Teams\Cache"], &[]),
    k(1, G_APPCACHE, "Mail attachments you opened", "Copies Mail saved when you opened an attachment. The emails keep the originals.", &[r"+{LIB}\Containers\com.apple.mail\Data\Library\Mail Downloads"], &[]),
    k(1, G_TEMP, "Crash reports", "Saved when apps crashed. Only the app makers would use them.", &[r"+{LIB}\Logs\DiagnosticReports"], &[]),
    k(1, G_TEMP, "App logs", "Notes apps write about what they did. They start again from empty.", &[r"+{LIB}\Logs"], &[]),
    // ---------- Tier 2 ----------
    k(2, G_BROWSER, "Chrome temporary files", "Saved pages and pictures. Sites may open slower once.", &[r"+{LIB}\Caches\Google\Chrome"], &[]),
    k(2, G_BROWSER, "Safari temporary files", "Saved pages and pictures. Sites may open slower once.", &[r"+{LIB}\Caches\com.apple.Safari"], &[]),
    k(2, G_BROWSER, "Firefox temporary files", "Saved pages and pictures. Sites may open slower once.", &[r"+{LIB}\Caches\Firefox"], &[]),
    k(2, G_BROWSER, "Edge temporary files", "Saved pages and pictures. Sites may open slower once.", &[r"+{LIB}\Caches\Microsoft Edge"], &[]),
    k(2, G_BROWSER, "Brave temporary files", "Saved pages and pictures. Sites may open slower once.", &[r"+{LIB}\Caches\BraveSoftware"], &[]),
    k(2, G_BUILD, "Xcode build files", "Made by Xcode while building. Made again on the next build, which is slower once.", &[r"+{LIB}\Developer\Xcode\DerivedData"], &[]),
    k(2, G_BUILD, "Simulator caches", "Saved by the iOS simulators. They make them again.", &[r"+{LIB}\Developer\CoreSimulator\Caches"], &[]),
    k(2, G_DEV, "Xcode device support files", "Copied from phones and watches you plugged in. Copied again when you plug one in.", &[r"+{LIB}\Developer\Xcode\iOS DeviceSupport", r"+{LIB}\Developer\Xcode\watchOS DeviceSupport", r"+{LIB}\Developer\Xcode\tvOS DeviceSupport"], &[]),
    k(2, G_APPCACHE, "Other apps' caches", "Files apps saved to open faster. They make them again; an app may open slower once.", &[r"+{LIB}\Caches"], &[]),
    // ---------- Tier 3 ----------
    k(3, G_BACKUPS, "iPhone and iPad backups", "Backups of your phone or tablet. Keep them unless you have a newer backup, or iCloud.", &[r"+{LIB}\Application Support\MobileSync\Backup"], &[]),
    k(3, G_KITS, "Xcode archives", "Builds you archived for the App Store. Keep any you may need again.", &[r"+{LIB}\Developer\Xcode\Archives"], &[]),
    k(3, G_KITS, "iOS simulators", "The simulated iPhones and iPads Xcode made, with their apps. Xcode can make new ones.", &[r"+{LIB}\Developer\CoreSimulator\Devices"], &[]),
    k(3, G_DOCKER, "Docker's disk", "Every Docker image and container. Quit Docker first; it starts empty.", &[r"{LIB}\Containers\com.docker.docker\Data\vms"], &[]),
];

static KNOWN: &[Known] = &[
    // ---------- Tier 1: caches that rebuild themselves ----------
    k(1, G_GPU, "NVIDIA graphics cache", GPU_NOTE, &[r"+{L}\NVIDIA\DXCache", r"+{LL}\NVIDIA\DXCache"], &[]),
    k(1, G_GPU, "NVIDIA OpenGL graphics cache", GPU_NOTE, &[r"+{L}\NVIDIA\GLCache", r"+{LL}\NVIDIA\GLCache"], &[]),
    k(1, G_GPU, "Windows graphics cache", GPU_NOTE, &[r"+{L}\D3DSCache"], &[]),
    k(1, G_GPU, "AMD graphics cache", GPU_NOTE, &[r"+{L}\AMD\DxCache", r"+{L}\AMD\DxcCache", r"+{L}\AMD\VkCache", r"+{L}\AMD\GLCache"], &[]),
    k(1, G_GPU, "Intel graphics cache", GPU_NOTE, &[r"+{LL}\Intel\ShaderCache", r"+{L}\Intel\ShaderCache"], &[]),
    k(1, G_PKG, "npm downloads", "Saved downloads from the npm coding tool. They download again when needed.", &[r"+{L}\npm-cache"], &[]),
    k(1, G_PKG, "pip downloads", "Saved downloads from Python's pip tool. They download again when needed.", &[r"+{L}\pip\cache", r"+{L}\pip\Cache"], &[]),
    k(1, G_PKG, "NuGet downloads", "Saved downloads from .NET coding tools. They download again when needed.", &[r"+{L}\NuGet\v3-cache", r"+{L}\NuGet\plugins-cache"], &[]),
    k(1, G_PKG, "Electron downloads", "Saved downloads from Electron app builds. They download again when needed.", &[r"+{L}\electron\Cache", r"+{L}\electron-builder\Cache"], &[]),
    k(1, G_PKG, "Yarn downloads", "Saved downloads from the Yarn coding tool. They download again when needed.", &[r"+{L}\Yarn\Cache", r"+{L}\Yarn\Berry\cache"], &[]),
    k(1, G_PKG, "uv downloads", "Saved downloads from Python's uv tool. They download again when needed.", &[r"+{L}\uv\cache"], &[]),
    k(1, G_PKG, "Go build files", "Saved by the Go coding tool. Made again on the next build.", &[r"+{L}\go-build"], &[]),
    k(1, G_LAUNCH, "Epic and Fab store downloads", "Store packs you downloaded before. They download again if you use them.", &[r"+{PD}\Epic\EpicGamesLauncher\VaultCache"], &[]),
    k(1, G_LAUNCH, "Epic launcher web files", "Web pages the Epic launcher saved. It saves them again.", &[r"+{L}\EpicGamesLauncher\Saved\webcache*"], &[]),
    k(1, G_DRIVER, "NVIDIA driver downloads", "Installers for graphics drivers you already installed.", &[r"+{PD}\NVIDIA Corporation\NVIDIA app\UpdateFramework\ota-artifacts", r"+{PD}\NVIDIA Corporation\Downloader"], &[]),
    k(1, G_DRIVER, "GeForce NOW installer files", "Left over from installing GeForce NOW.", &[r"+{L}\NVIDIA Corporation\GeforceNowInstallerFiles"], &[]),
    k(1, G_DRIVER, "AMD installer files", "Left over from installing AMD drivers.", &[r"{ROOT}\AMD"], &[]),
    k(1, G_OLDVER, "Docker Desktop backup", "A copy of the old Docker version, kept after an update.", &[r"{L}\Programs\DockerDesktop.backup"], &[]),
    k(1, G_APPCACHE, "VS Code temporary files", "VS Code makes these again when needed.", &[r"+{R}\Code\Cache", r"+{R}\Code\CachedData", r"+{R}\Code\CachedExtensionVSIXs", r"+{R}\Code\logs"], &[]),
    k(1, G_APPCACHE, "Discord temporary files", "Discord makes these again when needed.", &[r"+{R}\discord\Cache", r"+{R}\discord\Code Cache"], &[]),
    k(1, G_APPCACHE, "Steam web files", "Steam makes these again when needed.", &[r"+{L}\Steam\htmlcache"], &[]),
    k(1, G_APPCACHE, "CapCut temporary files", "CapCut makes these again when needed.", &[r"+{L}\CapCut\User Data\Cache"], &[]),
    k(1, G_APPCACHE, "Spotify streaming files", "Songs you streamed before. They stream again when you play them. Your downloads stay.", &[r"+{L}\Packages\SpotifyAB.SpotifyMusic_*\LocalCache\Spotify\Data", r"+{L}\Spotify\Data"], &[]),
    k(1, G_APPCACHE, "Slack temporary files", "Slack makes these again when needed.", &[r"+{R}\Slack\Cache", r"+{R}\Slack\Code Cache"], &[]),
    k(1, G_APPCACHE, "Teams temporary files", "Teams makes these again when needed.", &[r"+{R}\Microsoft\Teams\Cache", r"+{R}\Microsoft\Teams\Service Worker\CacheStorage"], &[]),
    k(1, G_TEMP, "Your Temp folder", "Windows' temporary files. Anything an app is using right now is skipped.", &[r"+{L}\Temp"], &[]),
    k(1, G_TEMP, "Crash reports", "Saved when apps crashed. Only the app makers would use them.", &[r"+{L}\CrashDumps", r"+{L}\Microsoft\Windows\WER", r"+{PD}\Microsoft\Windows\WER", r"{WIN}\MEMORY.DMP", r"+{WIN}\Minidump", r"+{WIN}\LiveKernelReports"], &[]),
    k(1, G_TEMP, "Other temporary folders", "Temporary files that apps forgot to tidy up.", &[r"+{LL}\Temp", r"+{L}\SquirrelTemp", r"+{L}\CrashRpt", r"+{ROOT}\tmp", r"+{PD}\temp", r"{ROOT}\DumpStack.log", r"+{WIN}\Temp"], &[]),
    k(1, G_WINUPD, "Windows Update downloads", "Downloads for updates that are already installed.", &[r"+{WIN}\SoftwareDistribution\Download"], &[]),
    // ---------- Tier 1: leftovers of apps that are gone ----------
    left("Android Studio", &[r"{L}\Google\AndroidStudio*", r"{R}\Google\AndroidStudio*", r"{PF}\Android\Android Studio"], &["app:android studio", r"file:{PF}\Android\Android Studio\product-info.json", r"file:{L}\Programs\Android Studio\product-info.json"]),
    left("Antigravity", &[r"{U}\.antigravity", r"{U}\.antigravity-ide", r"{U}\.gemini\antigravity*", r"{R}\Antigravity", r"{R}\Antigravity IDE", r"{L}\Programs\Antigravity"], &["app:antigravity", r"file:{L}\Programs\Antigravity\Antigravity.exe"]),
    left("Cursor", &[r"{U}\.cursor", r"{R}\Cursor", r"{L}\cursor-electron", r"{R}\cursor-electron", r"{L}\Programs\cursor"], &["app:cursor", r"file:{L}\Programs\cursor\Cursor.exe"]),
    left("Notion", &[r"{R}\Notion", r"{L}\Programs\Notion"], &["app:notion", r"file:{L}\Programs\Notion\Notion.exe"]),
    left("Neo4j Desktop", &[r"{R}\neo4j-desktop", r"{L}\Programs\neo4j-desktop"], &["app:neo4j", r"dirapp:{L}\Programs\neo4j-desktop"]),
    left("Perplexity", &[r"{R}\Perplexity", r"{L}\Programs\Perplexity"], &["app:perplexity", r"dirapp:{L}\Programs\Perplexity"]),
    left("Unity and Unity Hub", &[r"{L}\Unity", r"{R}\UnityHub", r"{R}\Unity", r"{LL}\Unity", r"{PF}\Unity", r"{PF}\Unity Hub"], &["app:unity hub", "app:unity 20", "app:unity 6", r"file:{PF}\Unity Hub\Unity Hub.exe", r"file:{PF}\Unity\Hub\Editor\*\Editor\Unity.exe"]),
    left("Unreal Engine", &[r"{L}\UnrealEngine", r"{L}\UnrealBuildTool", r"{R}\Unreal Engine"], &["unreal", "app:unreal engine"]),
    left("Reallusion iClone / Character Creator", &[r"{PUB}\Documents\Reallusion"], &["app:iclone", "app:character creator", r"file:{PF}\Reallusion\iClone*\Bin64\iClone.exe", r"file:{PF}\Reallusion\Character Creator*\Bin64\CharacterCreator.exe"]),
    left("KitBash3D Cargo", &[r"{R}\Cargo by KitBash3D", r"{PF}\Kitbash3D"], &["app:kitbash", r"dirapp:{L}\Programs\kitbash-cargo-app", r"dirapp:{PF}\Kitbash3D\Cargo"]),
    left("Quixel / Megascans Bridge", &[r"{R}\Megascans Bridge", r"{R}\Bridge-Bifrost", r"{PF}\Bridge"], &["app:quixel", "app:megascans", r"dirapp:{PF}\Bridge", r"dirapp:{L}\Programs\Bridge"]),
    left("TikTok Effect House", &[r"{R}\EffectHouse", r"{L}\EffectHouse", r"{L}\effect_server"], &["app:effect house", r"dirapp:{L}\Programs\Effect House", r"dirapp:{PF}\Effect House"]),
    left("Overwolf", &[r"{PF86}\Overwolf", r"{L}\Overwolf"], &["app:overwolf", r"file:{PF86}\Overwolf\Overwolf.exe"]),
    left("LDPlayer", &[r"{PF}\ldplayer9box", r"{R}\XuanZhi", r"{R}\XuanZhi9", r"{R}\xzdown", r"{R}\xzdownloader", r"{R}\changzhi2", r"{R}\czdownloader"], &["app:ldplayer", r"dirapp:{ROOT}\LDPlayer\LDPlayer9"]),
    left("BlueStacks", &[r"{L}\BlueClient", r"{L}\Bluestacks", r"{L}\HD-Player", r"{R}\HD-Player"], &["app:bluestacks", r"dirapp:{PF}\BlueStacks_nxt"]),
    left("MuMu Player", &[r"{PF}\MuMu", r"{PF}\Microvirt", r"{PF}\NemuVbox", r"{L}\Microvirt"], &["app:mumu", r"dirapp:{PF}\Netease\MuMuPlayer*"]),
    left("Netmarble launcher", &[r"{PF}\Netmarble"], &["app:netmarble"]),
    left("Tableau", &[r"{L}\Tableau", r"{R}\Tableau Prep Builder*", r"{R}\Tableau", r"{PF}\Tableau"], &["app:tableau", r"file:{PF}\Tableau\Tableau *\bin\tableau.exe"]),
    left("OBS Studio", &[r"{R}\obs-studio", r"{PF}\obs-studio", r"{PD}\obs-studio"], &["app:obs studio", r"file:{PF}\obs-studio\bin\64bit\obs64.exe"]),
    left("LibreOffice", &[r"{PF}\LibreOffice", r"{R}\LibreOffice"], &["app:libreoffice", r"file:{PF}\LibreOffice\program\soffice.exe"]),
    left("GlobalProtect VPN", &[r"{L}\Palo Alto Networks", r"{PF}\Palo Alto Networks", r"{PD}\Palo Alto Networks"], &["app:globalprotect", r"file:{PF}\Palo Alto Networks\GlobalProtect\PanGPA.exe"]),
    left("Panopto Recorder", &[r"{ROOT}\PanoptoRecorder", r"{L}\Panopto,_Inc"], &["app:panopto"]),
    left("Voice.ai", &[r"{PF}\Voice.ai", r"{L}\Voice.ai"], &["app:voiceai", r"file:{PF}\Voice.ai\VoiceAI.exe"]),
    left("MongoDB Compass", &[r"{L}\MongoDBCompass", r"{R}\MongoDB Compass", r"{L}\mongodb"], &["app:mongodb compass", r"file:{L}\MongoDBCompass\MongoDBCompass.exe", r"dirapp:{L}\MongoDBCompass\app-*"]),
    left("EaseUS", &[r"{PF86}\EaseUS", r"{PD}\EaseUS", r"{R}\EaseUS VoiceWave"], &["app:easeus"]),
    left("FonePaw", &[r"{PF86}\FonePaw", r"{L}\FonePaw"], &["app:fonepaw"]),
    left("iMyFone", &[r"{PF86}\iMyFone", r"{PF86}\imyfone_down"], &["app:imyfone"]),
    left("Tenorshare iCareFone", &[r"{PF86}\Tenorshare", r"{R}\iCareFone Transfer*", r"{R}\TSMonitor"], &["app:tenorshare", "app:icarefone"]),
    left("WeGame", &[r"{PF86}\WeGame", r"{L}\WeGame", r"{R}\Tencent"], &["app:wegame"]),
    left("Battle.net", &[r"{PD}\Battle.net", r"{PD}\Battle.net_components", r"{PD}\Blizzard Entertainment", r"{L}\Blizzard Entertainment", r"{L}\Battle.net"], &["app:battlenet", r"file:{PF86}\Battle.net\Battle.net.exe"]),
    left("AVG", &[r"{PD}\AVG", r"{R}\AVG"], &["app:avg "]),
    left("DAEMON Tools", &[r"{PD}\Disc-Soft"], &["app:daemon tools"]),
    left("Voicemod", &[r"{PD}\Voicemod", r"{R}\Voicemod"], &["app:voicemod"]),
    left("EasyBCD", &[r"{PF86}\NeoSmart Technologies", r"{L}\NeoSmart_Technologies"], &["app:easybcd", "app:neosmart"]),
    left("Ubisoft Connect", &[r"{PF86}\Ubisoft", r"{PD}\Ubisoft", r"{L}\Ubisoft Game Launcher"], &["app:ubisoft", r"file:{PF86}\Ubisoft\Ubisoft Game Launcher\UbisoftConnect.exe"]),
    left("PDF-XChange", &[r"{PD}\PDF-XChange", r"{PD}\Tracker Software"], &["app:pdfxchange"]),
    left("Parsec", &[r"{PD}\ParsecPersistent", r"{R}\Parsec"], &["app:parsec", r"file:{PF}\Parsec\parsecd.exe"]),
    left("Hogwarts Legacy (graphics cache)", &[r"{PD}\Hogwarts Legacy"], &["game:hogwarts"]),
    left("FragPunk", &[r"{L}\FragPunk"], &["game:fragpunk"]),
    left("ARC Raiders", &[r"{L}\PioneerGame"], &["game:arc raiders", "game:arcraiders"]),
    left("PUBG and its anti-cheat", &[r"{L}\TslGame", r"{PF}\Common Files\PUBG", r"{PF}\Common Files\Wellbia.com", r"{L}\WELLBIA"], &["game:pubg", "game:battlegrounds"]),
    left("Fortnite", &[r"{L}\FortniteGame"], &["game:fortnite"]),
    left("Forza Horizon 5", &[r"{L}\ForzaHorizon5"], &["game:forzahorizon5", "game:forza horizon 5"]),
    left("Aim Lab", &[r"{LL}\Statespace"], &["game:aim lab", "game:aimlab"]),
    left("Marvel Rivals", &[r"{L}\MarvelRivals_Launcher", r"{R}\MarvelRivals_Launcher", r"{L}\Marvel"], &["game:marvel rivals", "game:marvelrivals"]),
    // ---------- Tier 2 ----------
    k(2, G_DEV, "Gradle libraries", "Used to build Android and Java apps. They download again on the next build.", &[r"+{U}\.gradle\caches", r"+{U}\.gradle\wrapper\dists"], &[]),
    k(2, G_DEV, "NuGet libraries", "Used to build .NET apps. They download again on the next build.", &[r"+{U}\.nuget\packages"], &[]),
    k(2, G_DEV, "Dart and Flutter libraries", "Used to build Flutter apps. They download again on the next build.", &[r"+{L}\Pub\Cache", r"+{L}\.dartServer"], &[]),
    k(2, G_DEV, "Playwright test browsers", "Browsers used to test websites. Run npx playwright install to get them back.", &[r"{L}\ms-playwright", r"{L}\ms-playwright-go"], &[]),
    k(2, G_DEV, "Maven libraries", "Used to build Java apps. They download again on the next build.", &[r"+{U}\.m2\repository"], &[]),
    k(2, G_DEV, "Cargo libraries", "Used to build Rust apps. They download again on the next build.", &[r"+{U}\.cargo\registry\cache", r"+{U}\.cargo\registry\src"], &[]),
    k(2, G_DEV, "Puppeteer test browsers", "Browsers used by test scripts. They download again when needed.", &[r"{U}\.cache\puppeteer"], &[]),
    k(2, G_VS, "Visual Studio setup files", "Setup files Visual Studio keeps. They download again if you repair or change it.", &[r"_{PD}\Microsoft\VisualStudio\Packages"], &[]),
    k(2, G_SPARE, "Spare Discord installer", "Installs Discord for new Windows users. Discord itself stays.", &[r"{PD}\SquirrelMachineInstalls"], &[]),
    k(2, G_WINOLD, "Windows.old", "Your previous version of Windows. After this you can't go back to it.", &[r"{ROOT}\Windows.old"], &[]),
    d("Neo4j databases", "Neo4j was removed, but your databases may still be in here.", &[r"{U}\.Neo4jDesktop2", r"{U}\.Neo4jDesktop"], &["app:neo4j", r"dirapp:{L}\Programs\neo4j-desktop"]),
    d("MongoDB data", "MongoDB was removed, but its database files are still here.", &[r"{PF}\MongoDB"], &["app:mongodb server", r"file:{PF}\MongoDB\Server\*\bin\mongod.exe"]),
    d("Minecraft worlds", "Minecraft isn't installed, but your worlds and saves are here.", &[r"{R}\.minecraft"], &["app:minecraft", "appx:microsoft.4297127d64ec6", r"file:{PF86}\Minecraft Launcher\MinecraftLauncher.exe"]),
    d("Hogwarts Legacy saves", "The game isn't installed, but your saves are here.", &[r"{L}\Hogwarts Legacy"], &["game:hogwarts"]),
    d("Palworld saves", "The game isn't installed, but your saves are here.", &[r"{L}\Pal"], &["game:palworld"]),
    d("Sekiro saves", "The game isn't installed, but your saves are here.", &[r"{R}\Sekiro"], &["game:sekiro"]),
    d("Spider-Man and Ratchet saves", "These games aren't installed, but your saves are here.", &[r"{R}\Insomniac Games"], &["game:spiderman", "game:ratchet"]),
    d("Ghost of Tsushima saves", "The game isn't installed, but your saves are here.", &[r"{R}\Sucker Punch Productions"], &["game:ghostoftsushima", "game:ghost of tsushima"]),
    d("Horizon saves", "Horizon games aren't installed, but your saves are here.", &[r"{R}\Guerrilla Games"], &["game:horizon"]),
    // ---------- Tier 3 ----------
    k(3, G_KITS, "Android SDK", "Tools for making Android apps. Only remove if you don't make them anymore.", &[r"{L}\Android\Sdk"], &[]),
    k(3, G_KITS, "Flutter SDK", "Tools for making Flutter apps. Only remove if you don't make them anymore.", &[r"{ROOT}\flutter", r"{ROOT}\src\flutter"], &[]),
    k(3, G_KITS, "Visual Studio Android tools", "Android tools added by Visual Studio. Only remove if you don't make Android apps.", &[r"{PF86}\Android"], &[]),
    k(3, G_KITS, "SDKMAN", "Java coding tools installed with SDKMAN.", &[r"{U}\.sdkman"], &[]),
];

/// Names that belong to Windows or are shared by many apps: never called a leftover.
static SYSTEM_NAMES: &[&str] = &[
    "microsoft", "windows", "windowsapps", "packages", "temp", "tmp", "programs", "commonfiles", "internetexplorer",
    "windowsdefender", "windowsdefenderadvancedthreatprotection", "windowsmail", "windowsmediaplayer", "windowsnt",
    "windowsphotoviewer", "windowssidebar", "windowspowershell", "modifiablewindowsapps", "referenceassemblies",
    "msbuild", "dotnet", "microsoftnet", "uninstallinformation", "packagecache", "ssh", "usoshared", "usoprivate",
    "softwaredistribution", "desktop", "documents", "startmenu", "templates", "applicationdata", "nvidia",
    "nvidiacorporation", "intel", "amd", "realtek", "google", "mozilla", "connecteddevicesplatform", "d3dscache",
    "crashdumps", "history", "temporaryinternetfiles", "virtualstore", "publishers", "comms", "placeholdertilelogofolder",
    "identitynexusintegration", "perflogs", "recovery", "users", "programfiles", "programfilesx86", "programdata",
    "inetpub", "onedrivetemp", "xboxgames", "systemvolumeinformation", "recyclebin", "configmsi", "documentsandsettings",
    "npm", "npmcache", "pip", "nuget", "yarn", "pnpm", "uv", "cargo", "rustup", "docker", "wsl", "nodejs", "git",
    "python", "java", "jetbrains", "vscode", "code", "cache", "config", "local", "dotnet", "android", "gradle", "m2",
    "nuget", "ipython", "jupyter", "conda", "matplotlib", "thumbnails", "continue", "copilot", "githubcopilot",
    "claude", "claudecli", "claudecode", "codex", "openai", "spacey", "regid199106commicrosoft", "whesvc",
    "fontconfig", "gtk30", "programsdata", "sophos", "package", "servicehub", "toastnotificationmanagercompat",
    "microsoftsdks", "windowskits", "sdks", "steam", "epic", "epicgames", "epicgameslauncher", "vulkanrt",
    "unrealenginelauncher", "electronicarts", "ea", "eagames", "eaanticheat", "eadesktop", "easyanticheat",
    "easyanticheateos", "riotgames", "riotclient", "rockstargames", "socialclub", "battleye", "gamesave",
];

/// Games whose save or cache folder is named after a code name, not the game.
static GAME_FOLDERS: &[(&str, &str)] = &[
    ("discovery", "thefinals"),
    ("b1", "blackmyth"),
    ("pioneergame", "arcraiders"),
    ("tslgame", "pubg"),
    ("pal", "palworld"),
    ("fortnitegame", "fortnite"),
    ("embark", "thefinals"),
];

fn is_system_name(name: &str) -> bool {
    let n = norm(name);
    n.starts_with("microsoft") || n.starts_with("windows") || SYSTEM_NAMES.contains(&n.as_str())
}

pub struct Out {
    pub items: Vec<Item>,
    claimed: HashSet<String>,
}

impl Out {
    fn claims(&self, path: &str) -> bool {
        let p = path.to_lowercase();
        self.claimed.iter().any(|c| *c == p || p.starts_with(&format!("{c}\\")) || c.starts_with(&format!("{p}\\")))
    }
}

fn item_id(group: &str, title: &str, first: &str) -> String {
    let h = xxhash_rust::xxh3::xxh3_64(format!("{group}|{title}|{}", first.to_lowercase()).as_bytes());
    format!("i{h:016x}")
}

impl Ctx<'_> {
    /// Makes the targets for one path pattern, sized from the scan.
    fn targets(&self, pattern: &str) -> Vec<Target> {
        let (contents, keep, pat) = match pattern.as_bytes().first() {
            Some(b'+') => (true, None, &pattern[1..]),
            Some(b'_') => (true, Some("_".to_string()), &pattern[1..]),
            _ => (false, None, pattern),
        };
        let Some(expanded) = self.places.expand(pat) else { return vec![] };
        glob(&expanded)
            .into_iter()
            .filter_map(|p| {
                let path = p.to_string_lossy().to_string();
                let mut size = self.idx.stat(&path)?.size;
                if let Some(prefix) = &keep {
                    // The kept names do not count toward what is freed.
                    if let Ok(rd) = fs::read_dir(&p) {
                        for e in rd.flatten() {
                            if e.file_name().to_string_lossy().starts_with(prefix.as_str()) {
                                size = size.saturating_sub(self.idx.stat(&e.path().to_string_lossy()).map(|s| s.size).unwrap_or(0));
                            }
                        }
                    }
                }
                Some(Target { path, size, contents_only: contents, keep_prefix: keep.clone() })
            })
            .collect()
    }

    fn newest(&self, targets: &[Target]) -> i64 {
        targets.iter().filter_map(|t| self.idx.stat(&t.path)).map(|s| s.newest).max().unwrap_or(0)
    }

    /// True when a proof shows the app (or game) is still on this PC.
    fn proves(&self, proof: &str) -> bool {
        let (kind, rest) = proof.split_once(':').unwrap_or((proof, ""));
        match kind {
            "app" => self.inv.has_app(rest),
            "appx" => self.inv.appx.iter().any(|a| a.contains(rest)),
            "game" => self.inv.has_game(rest),
            "unreal" => self.inv.unreal_installed,
            "file" => self.places.expand(rest).map(|p| !glob(&p).is_empty()).unwrap_or(false),
            "dirapp" => self.places.expand(rest).map(|p| glob(&p).iter().any(|d| has_program(d))).unwrap_or(false),
            _ => false,
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn push(&self, out: &mut Out, tier: u8, group: &str, title: &str, note: &str, targets: Vec<Target>, data: bool, action: Action, arg: Option<String>) {
        let targets: Vec<Target> = targets.into_iter().filter(|t| !out.claims(&t.path) && (t.size > 0 || action != Action::Delete)).collect();
        if targets.is_empty() {
            return;
        }
        let size: u64 = targets.iter().map(|t| t.size).sum();
        if size < MB && action == Action::Delete {
            return;
        }
        for t in &targets {
            out.claimed.insert(t.path.to_lowercase());
        }
        let needs_admin = !self.elevated
            && (matches!(action, Action::HibernateOff) || targets.iter().any(|t| self.places.protected(&t.path)));
        out.items.push(Item {
            id: item_id(group, title, &targets[0].path),
            tier,
            group: group.into(),
            title: title.into(),
            note: note.into(),
            newest: self.newest(&targets),
            size,
            targets,
            action,
            needs_admin,
            holds_data: data,
            arg,
        });
    }

    fn known(&self, out: &mut Out) {
        for r in KNOWN.iter().chain(MAC) {
            // Telling a removed app's leftovers apart needs the list of installed apps, which only
            // Windows has here, so a Mac never offers them.
            if cfg!(not(windows)) && (r.group == G_LEFT || r.group == G_DATA) {
                continue;
            }
            if r.unless.iter().any(|p| self.proves(p)) {
                continue;
            }
            let targets: Vec<Target> = r.paths.iter().flat_map(|p| self.targets(p)).collect();
            self.push(out, r.tier, r.group, r.title, r.note, targets, r.data, Action::Delete, None);
        }
    }

    /// Squirrel apps (Discord, Figma, Teams…) keep every old version beside the new one.
    fn old_versions(&self, out: &mut Out) {
        let Some(local) = &self.places.local else { return };
        let Ok(rd) = fs::read_dir(local) else { return };
        for app in rd.flatten() {
            let dir = app.path();
            if !dir.join("Update.exe").exists() {
                continue;
            }
            let mut versions: Vec<(Vec<u32>, String)> = fs::read_dir(&dir)
                .into_iter()
                .flatten()
                .flatten()
                .filter_map(|e| {
                    let name = e.file_name().to_string_lossy().to_string();
                    let v = name.strip_prefix("app-")?;
                    Some((version(v), e.path().to_string_lossy().to_string()))
                })
                .collect();
            if versions.len() < 2 {
                continue;
            }
            versions.sort();
            versions.pop(); // the newest stays
            let name = app.file_name().to_string_lossy().to_string();
            let targets: Vec<Target> = versions.iter().flat_map(|(_, p)| self.targets(p)).collect();
            let title = format!("Old versions of {name}");
            self.push(out, 1, G_OLDVER, &title, "You keep the newest version. These are older ones it replaced.", targets, false, Action::Delete, None);
        }
        // CapCut keeps each version under Apps\<version>.
        if let Some(apps) = self.places.expand(r"{L}\CapCut\Apps") {
            let mut versions: Vec<(Vec<u32>, String)> = fs::read_dir(&apps)
                .into_iter()
                .flatten()
                .flatten()
                .filter(|e| e.path().is_dir())
                .map(|e| (version(&e.file_name().to_string_lossy()), e.path().to_string_lossy().to_string()))
                .filter(|(v, _)| !v.is_empty())
                .collect();
            if versions.len() >= 2 {
                versions.sort();
                versions.pop();
                let targets = versions.iter().flat_map(|(_, p)| self.targets(p)).collect();
                self.push(out, 1, G_OLDVER, "Old versions of CapCut", "You keep the newest version. These are older ones it replaced.", targets, false, Action::Delete, None);
            }
        }
        // Copies of Squirrel installers kept for new Windows accounts: ProgramData\<user>\<app>.
        if let Some(mine) = self.places.expand(r"{PD}\{USERNAME}") {
            for e in fs::read_dir(&mine).into_iter().flatten().flatten() {
                if e.path().join("Update.exe").exists() || e.path().join("packages").exists() {
                    let name = e.file_name().to_string_lossy().to_string();
                    let title = format!("Spare {name} installer");
                    let targets = self.targets(&e.path().to_string_lossy());
                    self.push(out, 2, G_SPARE, &title, "A spare installer for new Windows users. The app itself stays.", targets, false, Action::Delete, None);
                }
            }
        }
    }

    /// Folders like "notion-updater" that hold the last installer an app downloaded.
    fn updater_downloads(&self, out: &mut Out) {
        let Some(local) = &self.places.local else { return };
        for e in fs::read_dir(local).into_iter().flatten().flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if let Some(app) = name.strip_suffix("-updater") {
                let title = format!("{app} update download");
                let targets = self.targets(&e.path().to_string_lossy());
                self.push(out, 1, G_UPD, &title, "An installer it downloaded for an update. It downloads again if needed.", targets, false, Action::Delete, None);
            }
        }
    }

    fn python_leftovers(&self, out: &mut Out) {
        let mut found = Vec::new();
        for pattern in [r"{ROOT}\Python*", r"{L}\Programs\Python\Python*"] {
            if let Some(p) = self.places.expand(pattern) {
                found.extend(glob(&p).into_iter().filter(|d| d.is_dir() && !d.join("python.exe").exists()));
            }
        }
        for dir in found {
            let name = dir.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
            let title = format!("{name} leftovers");
            let targets = self.targets(&dir.to_string_lossy());
            self.push(out, 1, G_LEFT, &title, "Leftover Python files. Python itself isn't here anymore.", targets, false, Action::Delete, None);
        }
    }

    fn recycle_bin(&self, out: &mut Out) {
        // Only a real drive ("C:\") has a Recycle Bin of its own; a test folder must never reach the real one.
        let root = self.places.root.to_string_lossy();
        #[cfg(windows)]
        if root.len() != 3 {
            return;
        }
        // On a Mac, only the start-up disk, where your Trash is.
        #[cfg(not(windows))]
        if root != "/" {
            return;
        }
        let size = super::win::recycle_bin_size(&root);
        if size >= MB {
            #[cfg(windows)]
            let path = format!("{}$Recycle.Bin", self.places.root.to_string_lossy());
            #[cfg(not(windows))]
            let path = self.places.user.as_ref().map(|u| u.join(".Trash").to_string_lossy().to_string()).unwrap_or_default();
            let t = Target { path, size, contents_only: true, keep_prefix: None };
            self.push(out, 1, G_BIN, "Recycle Bin", "Things you already deleted.", vec![t], false, Action::EmptyRecycleBin, None);
        }
    }

    fn browsers(&self, out: &mut Out) {
        const ROOTS: &[(&str, &str)] = &[
            (r"{L}\Google\Chrome\User Data", "Chrome"),
            (r"{L}\Microsoft\Edge\User Data", "Edge"),
            (r"{L}\BraveSoftware\Brave-Browser\User Data", "Brave"),
            (r"{L}\Vivaldi\User Data", "Vivaldi"),
            (r"{R}\Opera Software\Opera Stable", "Opera"),
            (r"{R}\Opera Software\Opera GX Stable", "Opera GX"),
        ];
        const PER_PROFILE: &[&str] = &["Cache", "Code Cache", "GPUCache", r"Service Worker\CacheStorage", r"Service Worker\ScriptCache", "DawnCache", "DawnGraphiteCache", "DawnWebGPUCache"];
        const SHARED: &[&str] = &["GrShaderCache", "ShaderCache", "component_crx_cache", "GraphiteDawnCache"];
        for (root, name) in ROOTS {
            let Some(base) = self.places.expand(root) else { continue };
            if !Path::new(&base).exists() {
                continue;
            }
            let mut targets = Vec::new();
            let mut profiles = vec![base.clone()];
            for e in fs::read_dir(&base).into_iter().flatten().flatten() {
                let n = e.file_name().to_string_lossy().to_string();
                if n == "Default" || n.starts_with("Profile ") || n.starts_with("_side_profiles") {
                    profiles.push(e.path().to_string_lossy().to_string());
                }
            }
            for p in &profiles {
                for sub in PER_PROFILE {
                    targets.extend(self.targets(&format!("+{p}\\{sub}")));
                }
            }
            for sub in SHARED {
                targets.extend(self.targets(&format!("+{base}\\{sub}")));
            }
            let title = format!("{name} temporary files");
            self.push(out, 2, G_BROWSER, &title, "Saved copies of websites. Sites may load a little slower once. You stay signed in.", targets, false, Action::Delete, None);
        }
    }

    /// Rust `target` folders (they carry a CACHEDIR.TAG) and old node_modules, found anywhere in the scan.
    fn build_folders(&self, out: &mut Out) {
        let mut cargo = Vec::new();
        let mut node = Vec::new();
        for entry in self.idx.dirs.iter() {
            let (path, stat) = (entry.key(), entry.value());
            if stat.size < 200 * MB {
                continue;
            }
            let name = path.rsplit('\\').next().unwrap_or_default();
            if (name == "target" || name.ends_with("-build") || name.ends_with("-target")) && Path::new(path).join("CACHEDIR.TAG").exists() {
                cargo.push(path.clone());
            } else if name == "node_modules" && !path[..path.len() - name.len()].contains("node_modules") && self.now - stat.newest > 30 * DAY {
                node.push(path.clone());
            }
        }
        for path in cargo {
            let real = real_case(&path);
            let name = Path::new(&real).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
            let parent = Path::new(&real).parent().and_then(|p| p.file_name()).map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
            let title = if name == "target" { format!("{parent} build files (Rust)") } else { format!("{name} build files (Rust)") };
            let targets = self.targets(&real);
            self.push(out, 2, G_BUILD, &title, "Files made when your code was built. The next build will take longer.", targets, false, Action::Delete, None);
        }
        for path in node {
            let real = real_case(&path);
            let project = Path::new(&real).parent().and_then(|p| p.file_name()).map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
            let title = format!("{project} code packages (node_modules)");
            let targets = self.targets(&real);
            self.push(out, 2, G_BUILD, &title, "From a project you haven't touched in a month. Running npm install brings them back.", targets, false, Action::Delete, None);
        }
    }

    /// Big shader and pipeline caches that games and tools keep for themselves.
    fn app_shader_caches(&self, out: &mut Out) {
        let bases: Vec<String> = [&self.places.local, &self.places.roaming, &self.places.locallow, &self.places.program_data]
            .iter()
            .filter_map(|p| p.as_ref().map(|p| p.to_string_lossy().to_lowercase()))
            .collect();
        let mut found = Vec::new();
        for entry in self.idx.dirs.iter() {
            let (path, stat) = (entry.key(), entry.value());
            if stat.size < 300 * MB {
                continue;
            }
            let name = path.rsplit('\\').next().unwrap_or_default();
            if !matches!(name, "shadercache" | "shaders" | "pipelines" | "shader_cache" | "pipelinecache" | "vkcache" | "dxcache" | "shadercaches") {
                continue;
            }
            if let Some(base) = bases.iter().find(|b| path.starts_with(&format!("{b}\\"))) {
                let app = path[base.len() + 1..].split('\\').next().unwrap_or_default().to_string();
                found.push((path.clone(), app));
            }
        }
        for (path, app) in found {
            let real = real_case(&path);
            let app_real = real_case(&real[..real.to_lowercase().find(&format!("\\{app}")).map(|i| i + app.len() + 1).unwrap_or(real.len())]);
            let label = Path::new(&app_real).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or(app);
            let leaf = Path::new(&real).file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
            let title = format!("{label} graphics cache ({leaf})");
            let targets = self.targets(&format!("+{real}"));
            self.push(out, 2, G_SHADER, &title, "Saved so it starts faster. It's made again next time, so the first start is slower.", targets, false, Action::Delete, None);
        }
    }

    fn model_caches(&self, out: &mut Out) {
        const MODELS: &[(&str, &str)] = &[
            (r"{U}\.cache\huggingface", "Hugging Face models"),
            (r"{U}\.cache\whisper", "Whisper speech models"),
            (r"{U}\.cache\torch", "PyTorch models"),
            (r"{U}\.ollama\models", "Ollama models"),
            (r"{U}\.lmstudio\models", "LM Studio models"),
            (r"{L}\*\hf_cache", "app's Hugging Face models"),
        ];
        for (pattern, label) in MODELS {
            for t in self.targets(pattern) {
                let newest = self.idx.stat(&t.path).map(|s| s.newest).unwrap_or(0);
                let owner = Path::new(&t.path).parent().and_then(|p| p.file_name()).map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
                let title = if label.starts_with("app's") { format!("{owner} models") } else { label.to_string() };
                let idle_days = (self.now - newest) / DAY;
                if idle_days > 60 {
                    let note = format!("Not used in {} months. They download again if needed.", idle_days / 30);
                    self.push(out, 2, G_MODELS, &title, &note, vec![t], false, Action::Delete, None);
                } else {
                    self.push(out, 3, G_MODELS_USE, &title, "You used these recently. If removed, they download again, which can take a while.", vec![t], false, Action::Delete, None);
                }
            }
        }
    }

    fn docker_and_wsl(&self, out: &mut Out) {
        for pattern in [r"{L}\Docker\wsl\disk\docker_data.vhdx", r"{L}\Docker\wsl\data\ext4.vhdx"] {
            for t in self.targets(pattern) {
                let arg = Some(t.path.clone());
                self.push(out, 3, G_DOCKER, "Unused Docker images", "Removes Docker images and containers you aren't using. Your saved data (volumes) stays.", vec![t], false, Action::DockerPrune, arg);
            }
        }
        for d in &self.inv.distros {
            if d.name.starts_with("docker-desktop") {
                continue;
            }
            let disk = d.disk.to_string_lossy().to_string();
            if !disk.to_lowercase().starts_with(&self.places.root.to_string_lossy().to_lowercase()) {
                continue;
            }
            let t = self.targets(&disk);
            let title = format!("{} (Linux system)", d.name);
            let note = format!("Deletes the Linux system “{}” and everything in it.", d.name);
            self.push(out, 3, G_WSL, &title, &note, t, false, Action::WslUnregister, Some(d.name.clone()));
        }
    }

    fn hibernation(&self, out: &mut Out) {
        let path = format!("{}hiberfil.sys", self.places.root.to_string_lossy());
        if let Ok(md) = fs::metadata(&path) {
            if md.len() > 0 && self.places.windows.is_some() {
                let t = Target { path, size: md.len(), contents_only: false, keep_prefix: None };
                self.push(out, 3, G_HIBER, "Hibernation file (hiberfil.sys)", "Turns off hibernation and Fast Startup to free this space.", vec![t], false, Action::HibernateOff, None);
            }
        }
    }

    fn downloads(&self, out: &mut Out) {
        let Some(dl) = &self.places.downloads else { return };
        const INSTALLER: &[&str] = &["exe", "msi", "msix", "msixbundle", "appx", "appxbundle", "dmg", "pkg"];
        let is_installer = |p: &Path| p.extension().map(|e| INSTALLER.contains(&e.to_string_lossy().to_lowercase().as_str())).unwrap_or(false);
        let mut level = vec![dl.clone()];
        for depth in 0..2 {
            let mut next = Vec::new();
            for dir in &level {
                for e in fs::read_dir(dir).into_iter().flatten().flatten() {
                    let p = e.path();
                    let Ok(md) = e.metadata() else { continue };
                    if md.is_dir() {
                        next.push(p);
                    } else if is_installer(&p) && md.len() >= 10 * MB {
                        let name = e.file_name().to_string_lossy().to_string();
                        let t = self.targets(&p.to_string_lossy());
                        self.push(out, 3, G_INSTALLERS, &name, "A setup file. You can download it again if you need it.", t, false, Action::Delete, None);
                    }
                }
            }
            if depth == 0 {
                level = next;
            }
        }
        // Big things at the top of Downloads that haven't changed in half a year.
        for e in fs::read_dir(dl).into_iter().flatten().flatten() {
            let p = e.path();
            if is_installer(&p) {
                continue;
            }
            let Some(stat) = self.idx.stat(&p.to_string_lossy()) else { continue };
            if stat.size >= 500 * MB && stat.newest > 0 && self.now - stat.newest > 180 * DAY {
                let name = e.file_name().to_string_lossy().to_string();
                let note = format!("Not changed in {} months.", (self.now - stat.newest) / DAY / 30);
                let t = self.targets(&p.to_string_lossy());
                self.push(out, 3, G_BIGOLD, &name, &note, t, false, Action::Delete, None);
            }
        }
    }

    fn ai_chat_scratch(&self, out: &mut Out) {
        let Some(p) = self.places.expand(r"{L}\*-Data\*\scratch-workspaces\*") else { return };
        let old: Vec<Target> = glob(&p)
            .into_iter()
            .filter_map(|d| {
                let s = self.idx.stat(&d.to_string_lossy())?;
                (self.now - s.newest > 7 * DAY).then(|| self.targets(&d.to_string_lossy()))
            })
            .flatten()
            .collect();
        self.push(out, 3, G_SCRATCH, "Old work folders", "Work folders from AI chat apps older than a week.", old, false, Action::Delete, None);
    }

    /// Folders in the usual app places whose names nothing on this PC uses.
    fn unlinked(&self, out: &mut Out) {
        let mut roots: Vec<(String, bool)> = Vec::new();
        for p in [&self.places.program_files, &self.places.program_files_x86, &self.places.program_data, &self.places.local, &self.places.roaming, &self.places.locallow].into_iter().flatten() {
            roots.push((p.to_string_lossy().to_string(), false));
        }
        if let Some(u) = &self.places.user {
            roots.push((u.to_string_lossy().to_string(), true));
        }
        for (root, dots_only) in roots {
            for e in fs::read_dir(&root).into_iter().flatten().flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                if dots_only && !name.starts_with('.') {
                    continue;
                }
                let path = e.path().to_string_lossy().to_string();
                if !e.path().is_dir() || is_system_name(&name) || out.claims(&path) {
                    continue;
                }
                let Some(stat) = self.idx.stat(&path) else { continue };
                if stat.size < 100 * MB || self.inv.linked(name.trim_start_matches('.'), &path) {
                    continue;
                }
                if GAME_FOLDERS.iter().any(|(folder, game)| norm(&name) == *folder && self.inv.has_game(game)) {
                    continue;
                }
                let when = super::fmt_month(stat.newest);
                let note = format!("No app on this PC uses this name. Last changed {when}.");
                let t = self.targets(&path);
                self.push(out, 3, G_UNLINKED, &name, &note, t, false, Action::Delete, None);
            }
        }
    }

    pub fn run(&self) -> Vec<Item> {
        let mut out = Out { items: Vec::new(), claimed: HashSet::new() };
        self.known(&mut out);
        self.old_versions(&mut out);
        self.updater_downloads(&mut out);
        self.python_leftovers(&mut out);
        self.recycle_bin(&mut out);
        self.browsers(&mut out);
        self.build_folders(&mut out);
        self.app_shader_caches(&mut out);
        self.model_caches(&mut out);
        self.docker_and_wsl(&mut out);
        self.hibernation(&mut out);
        self.downloads(&mut out);
        self.ai_chat_scratch(&mut out);
        self.unlinked(&mut out);
        out.items
    }
}

/// True when a folder holds a program of its own, not just an uninstaller.
fn has_program(dir: &Path) -> bool {
    fs::read_dir(dir).into_iter().flatten().flatten().any(|e| {
        let n = e.file_name().to_string_lossy().to_lowercase();
        n.ends_with(".exe") && !n.starts_with("unins") && n != "update.exe" && !n.contains("uninstall")
    })
}

/// "1.0.9273" sorts after "1.0.9003": compare as numbers, part by part.
fn version(v: &str) -> Vec<u32> {
    v.split(|c: char| !c.is_ascii_digit()).filter(|s| !s.is_empty()).filter_map(|s| s.parse().ok()).collect()
}

/// The index stores lowercase paths; show the user the real spelling.
fn real_case(lower: &str) -> String {
    let mut out = String::new();
    let mut parts = lower.split('\\');
    if let Some(first) = parts.next() {
        out.push_str(&first.to_uppercase());
    }
    for part in parts {
        let parent = format!("{out}\\");
        let found = fs::read_dir(&parent)
            .into_iter()
            .flatten()
            .flatten()
            .map(|e| e.file_name().to_string_lossy().to_string())
            .find(|n| n.to_lowercase() == part);
        out.push('\\');
        out.push_str(found.as_deref().unwrap_or(part));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions_sort_as_numbers() {
        let mut v = vec![version("1.0.9273"), version("1.0.9003"), version("1.0.10000")];
        v.sort();
        assert_eq!(v.last().unwrap(), &vec![1, 0, 10000]);
        assert!(version("9.8.0.4209") > version("7.5.0.3053"));
    }

    #[test]
    fn system_names_are_never_leftovers() {
        assert!(is_system_name("Microsoft Visual Studio"));
        assert!(is_system_name("WindowsApps"));
        assert!(is_system_name("Package Cache"));
        assert!(!is_system_name("Overwolf"));
    }
}
