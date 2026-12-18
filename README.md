<div align="center">

<img src="docs/banner.png" alt="Spacey: see your drive as an orbit, get the space back. A ring of findings around 78.2 GB free, labelled Graphics card caches, Leftovers from removed apps, Coding libraries and more, with 238 GB that can be freed" />

# Spacey

**See your drive as an orbit, tick what goes, and get the space back.**

A desktop app for Windows and macOS that reads a whole drive, sorts everything you can free into three tiers you can trust,
and frees it only when you hold the button. Then it tells you exactly what it freed, and why anything stayed.

[![MIT licence](https://img.shields.io/github/license/SatyaNagu/Spacey?color=ffa24a&labelColor=181320)](LICENSE)
[![Windows and macOS](https://img.shields.io/badge/runs%20on-Windows%20%7C%20macOS-b4a5ff?labelColor=181320)](#download)
[![Built with Tauri and Rust](https://img.shields.io/badge/built%20with-Tauri%20%C2%B7%20Rust%20%C2%B7%20React-ff4f7b?labelColor=181320)](#how-it-is-built)
[![Works offline](https://img.shields.io/badge/works-offline-7aa2ff?labelColor=181320)](#what-it-will-not-touch)

</div>

<div align="center">

[![Download for Windows](https://img.shields.io/badge/DOWNLOAD-WINDOWS-ffa24a?style=for-the-badge&labelColor=181320)](https://github.com/SatyaNagu/Spacey/releases/download/v0.3.0/Spacey_0.3.0_x64_en-US.msi)
[![Download for macOS](https://img.shields.io/badge/DOWNLOAD-MACOS-b4a5ff?style=for-the-badge&labelColor=181320)](https://github.com/SatyaNagu/Spacey/releases/download/v0.3.0/Spacey_0.3.0_universal.dmg)

</div>

> [!IMPORTANT]
> ### Download
> **Get Spacey free from GitHub:** [**github.com/SatyaNagu/Spacey/releases**](https://github.com/SatyaNagu/Spacey/releases/latest)
>
> | Platform | File | Works on |
> | --- | --- | --- |
> | **Windows** | [Spacey_0.3.0_x64_en-US.msi](https://github.com/SatyaNagu/Spacey/releases/download/v0.3.0/Spacey_0.3.0_x64_en-US.msi) | Windows 10 and 11, 64-bit |
> | **macOS** | [Spacey_0.3.0_universal.dmg](https://github.com/SatyaNagu/Spacey/releases/download/v0.3.0/Spacey_0.3.0_universal.dmg) | macOS 12 or newer, Apple Silicon and Intel |
>
> **Windows:** run the `.msi`. It is not code-signed yet, so Windows may show "Windows protected your PC": choose **More info**, then **Run anyway**.
> **macOS:** open the `.dmg` and drag Spacey into Applications. It is not notarised by Apple yet, so the first time, go to **System Settings → Privacy & Security** and choose **Open Anyway**.
>
> Or build it yourself: see [Run it yourself](#run-it-yourself).

<div align="center">

[Watch the demo](#demo) · [A clean, step by step](#a-clean-step-by-step) · [The three tiers](#the-three-tiers) · [Download](https://github.com/SatyaNagu/Spacey/releases/latest) · [Run it yourself](#run-it-yourself)

<img src="docs/home.png" alt="The Spacey window after a scan: an orbit with 78.2 GB free in the centre, findings around it such as Graphics card caches 46.1 GB and Leftovers from removed apps 21.2 GB, and a panel saying 238 GB can be freed on C:, split into Safe to delete, Safe with a small cost, You decide and Duplicate files" />

</div>

## Demo

<div align="center">
<img src="docs/demo.gif" alt="A whole clean in the Spacey window: the scan sweeps like a radar, the orbit fills with findings, Safe to delete is opened and every finding ticked, which pulls them out of orbit in amber, then the button is held and the report shows 101 GB freed" />
</div>

The same clip in better quality, as a video: [docs/demo.mp4](docs/demo.mp4). It runs on Spacey's made-up demo drive, so no real files appear and nothing was deleted.

## What it is

Spacey reads a whole drive and shows it as an orbit.

- **The inner ring** is what the drive holds: free space, the three tiers of things you can free, duplicate copies, and what Spacey keeps (Windows, your apps, your files).
- **The ring around it** is each finding, such as graphics card caches or leftovers from removed apps.
- **The thin outer ring** is every single thing inside a finding.

Point at any part and the centre says what it is. Tick what you want gone in the list beside the orbit, or click a slice of the ring; ticked things are pulled out of orbit in amber. Then hold the button to free the space. Afterwards Spacey tells you how much it expected to free, how much it freed, and what stayed and why, with the fix beside each leftover.

Everything happens on your own computer. Spacey has no account, sends nothing anywhere, and deletes nothing until you hold the button.

## A clean, step by step

<table>
  <tr>
    <td width="50%"><img src="docs/steps/01-start.png" alt="Spacey before a scan: a dial showing 78.2 GB free on C: with a Scan C: button, and the three tiers explained on the right" /><br /><b>1 · Pick a drive and scan.</b> The drive switch at the top shows how much each drive has free. Nothing is touched by a scan.</td>
    <td width="50%"><img src="docs/steps/02-scanning.png" alt="The scan in progress: a radar beam sweeping round the dial with blips, and a live count of what has been read" /><br /><b>2 · It sweeps like a radar.</b> A beam turns with blips for what it finds and a live count, and the results are painted in behind it.</td>
  </tr>
  <tr>
    <td><img src="docs/steps/04-pointing.png" alt="Pointing at the Graphics card caches slice: the centre of the orbit now reads Graphics card caches, 46.1 GB" /><br /><b>3 · Point at anything.</b> The centre says what a slice is and how big it is.</td>
    <td><img src="docs/steps/05-tier.png" alt="The Safe to delete tier opened: the ring zooms into it, and the list shows nine numbered findings, biggest first, each with a tick box" /><br /><b>4 · Open a tier.</b> The ring zooms into it, and the list shows its findings as a numbered list, biggest first.</td>
  </tr>
  <tr>
    <td><img src="docs/steps/06-ticked.png" alt="Every finding in Safe to delete ticked: the ring turns amber and the button now reads Hold to delete 108 GB" /><br /><b>5 · Tick what goes.</b> Ticked findings are pulled out of orbit in amber, and the button shows how much you will free.</td>
    <td><img src="docs/steps/07-inside.png" alt="A finding opened to show the single things inside it, each with its size, what it is and where it lives" /><br /><b>6 · Look inside.</b> Open a finding to tick single things in it, each with its size, what it is and where it lives.</td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/steps/10-report.png" alt="The report after freeing: 101 GB freed of 111 GB expected, free space up from 78.2 GB to 179 GB, a Needs admin permission section with Finish with admin permission, and an Open in another app section naming the program that has files open" /><br /><b>7 · Hold to free, then read the report.</b> Expected against freed, what went to the Recycle Bin, and everything that stayed, grouped by why, with the fix beside each: <b>Finish with admin permission</b>, or the name of the program that has the files open.</td>
  </tr>
</table>

## The three tiers

| Tier | What is in it | What deleting costs |
| --- | --- | --- |
| **1 · Safe to delete** | Graphics card caches, temporary files, crash reports, old versions of apps, old installers, and files that removed apps left behind | Nothing you made. Temporary files come back on their own |
| **2 · Safe, with a small cost** | Coding libraries and build files, browser temporary files, AI models you haven't used in a while, Visual Studio setup files, and leftovers that may have your saves | Something downloads again or opens slower once, or saves you may still want (marked) |
| **3 · You decide** | Docker images, Linux on Windows, coding kits, AI models you use, setup files and old files in Downloads, the hibernation file, folders no app seems to use | Things you might still use |

Each tier is a numbered list, biggest first. There are four ways to choose:

- **Tick in the list.** Open a tier (the orbit zooms into it) and tick findings, or open a finding to tick single things inside it.
- **Click the ring.** A slice of the ring ticks that finding.
- **Drag the amber hand** round from the free space: it takes the safest things first.
- **Type the numbers** the way you would write them in a message: `1: 2-9  3: 1, 4  c: 1-3`.

**Duplicate files** are found by size, then by each file's first and last 64 KB, then by the whole file, so nothing is called a duplicate unless every byte matches. Whole duplicated folders are found too. One copy stays; the others go to the Recycle Bin (the Trash on a Mac), so you can get them back.

## What it will not touch

- Anything a running program is using right now. It is kept, and the report names the program.
- Files inside a project (git, `package.json`, `Cargo.toml` and the like) when looking for copies, and the same file kept under two names in one folder.
- Windows' own folders, `Windows\Installer`, `WinSxS`, and the package caches installers need to update or uninstall.
- Visual Studio's install records (`_Instances`) when its package cache is cleared.
- The newest version of an app when its old versions are cleared.

An app counts as uninstalled only when nothing proves it is still here: its installer entry, its program file, a running copy, a Windows service, a Steam, Epic or Xbox game folder, or a tool on the PATH.

## On a Mac

The Mac version reads the start-up disk and any other drive under `/Volumes`, and has rules of its own:

| Tier | What it finds on a Mac |
| --- | --- |
| **1 · Safe to delete** | App logs and crash reports, Homebrew, npm, pip, Yarn and CocoaPods downloads, Spotify streaming files, VS Code, Discord, Slack and Teams caches, Mail attachments you opened, the Trash |
| **2 · Safe, with a small cost** | Browser caches (Safari, Chrome, Firefox, Edge, Brave), Xcode build files and device support files, simulator caches, other apps' caches, coding libraries |
| **3 · You decide** | iPhone and iPad backups, Xcode archives, iOS simulators, Docker's disk, setup files (`.dmg`, `.pkg`) and big old files in Downloads |

It never touches the system's own folders (`/System`, `/Library`, `/Applications`, `/usr`), and it does not look for leftovers of removed apps yet, because that needs a check of what is installed that only the Windows version has so far. Duplicates are looked for in your home folder, outside `~/Library`. The administrator pass below is Windows only; on a Mac, the report tells you to move those files to the Trash in Finder, which asks for your password.

The Mac version is built and tested on GitHub's Mac machines on every change.

## Finishing as administrator (Windows)

Spacey runs as you. Anything Windows only lets an administrator delete is listed in the report under **Needs admin permission**. **Finish with admin permission** starts a second copy of Spacey through PowerShell with *Run as administrator*; Windows asks you first. That copy frees only what is left from your picks, with the same rules, and reports back. You can also paste the command shown into Terminal (Admin) yourself and press **I've done it**.

Docker's disk file only shrinks in that administrator pass, with Docker Desktop closed.

## Smooth on every PC

Every PC gets the same Spacey. Each effect is built so the graphics card (or, without one, the processor) only moves and fades pictures drawn once: the radar beam is drawn a single time and only turned, and the results reveal turns layers instead of repainting the ring. So even a low-end PC plays it all smoothly, and an idle Spacey costs almost nothing.

## Run it yourself

You need [Node.js](https://nodejs.org) 22 and [Rust](https://rustup.rs) (stable). On Windows, also the MSVC build tools and the WebView2 runtime, which comes with Windows 11. On a Mac, the Xcode Command Line Tools (`xcode-select --install`).

```powershell
git clone https://github.com/SatyaNagu/Spacey.git
cd Spacey
npm install
```

```powershell
npm run tauri dev      # the desktop app, with the real engine
npm run dev            # the screen alone in a browser, on a made-up drive
npm run tauri build    # the installer for the system you are on
```

On Windows the installer is written to `src-tauri/target/release/bundle/msi/`; for a universal Mac app run `npm run tauri build -- --target universal-apple-darwin --bundles app,dmg`. It is not code-signed yet, so Windows may show a "Windows protected your PC" notice: choose **More info**, then **Run anyway**.

`npm run dev` is the safe way to look around: the page runs on a made-up demo drive and has no way to touch a disk.

### Checks

```powershell
npm run check:picks                 # typed picks are read the way people write them
cd src-tauri; cargo test --lib      # the engine: deleting, keeping, locked files, copies
```

`spacey --dump <root> <out.json>` scans without a window and writes what it found, for testing the rules on a real drive. Nothing is deleted.

## How it is built

| Part | Made with |
| --- | --- |
| Desktop shell | [Tauri 2](https://tauri.app) |
| The engine: reading, sorting, deleting | Rust |
| The screen | React 19 and TypeScript, bundled by Vite |
| The orbit | SVG for the ring, a canvas for the radar beam |
| Downloads | MSI for Windows, a universal DMG for macOS, built by GitHub Actions when a version tag is pushed |
| Type | Unbounded and Figtree, bundled so it works offline |

A few things worth knowing about how it works:

- **The drive is read in parallel.** `walk.rs` reads every folder at once across the processor's cores and keeps a size and a newest date for each folder, so the rules can ask "how big" and "how old" without reading again.
- **What is installed is checked, not guessed.** `inventory.rs` gathers installer entries, program files, running programs, Windows services, game launcher folders and tools on the PATH, so leftovers are only called leftovers when nothing proves the app is still here.
- **Rules sort, they don't delete.** `rules.rs` turns the reading into findings in the three tiers, each with what it is, what deleting it costs and where it lives.
- **Duplicates are proven.** `dupes.rs` narrows down by size, then the first and last 64 KB, then the whole file.
- **Deleting reports back.** `clean.rs` deletes only what you ticked, sends extra copies to the Recycle Bin (or the Trash), and records why anything stayed: in use, needs admin, or protected.
- **The admin pass is a second copy.** `elevate.rs` starts Spacey again with *Run as administrator* to finish only what is left.
- **The screen can't touch a disk on its own.** In a browser it runs on `demo.ts`, a made-up drive, which is how the pictures on this page were made.

## Project layout

```text
src/
  orbit/             the one screen: the ring, the panel, the legend, the radar
  components/        the drive switch, the logo, the report, the hold button, the version mark
  next/              the state of a clean, and the freed-up screen
  demo.ts            a made-up drive for working in a browser
  pick.ts            reads typed picks
src-tauri/src/engine
  walk.rs            reads the drive in parallel
  inventory.rs       what is installed and running
  rules.rs           sorts everything into tiers
  dupes.rs           finds copies
  clean.rs           deletes, and says why anything stayed
  elevate.rs         the administrator pass
logos/               the Spacey logo, drawn in code
docs/                pictures and the demo used on this page
```

## Credits

Designed and built by [**SatyaNagu**](https://github.com/SatyaNagu).

Unbounded and Figtree are open fonts under the SIL Open Font Licence.

## Licence

Released under the [MIT Licence](LICENSE). You are free to use, change and share it, as long as the copyright notice stays with it.
