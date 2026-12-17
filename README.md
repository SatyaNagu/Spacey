# Spacey

See your drive as an orbit, tick what goes, and get the space back.

Spacey reads a whole drive and shows it as an orbit. The inner ring is what the drive holds: free space, the three tiers of things you can free, duplicate copies, and what Spacey keeps (Windows, your apps, your files). The ring around it is each finding, and the thin outer ring is every single thing inside a finding. Point at any part and the centre says what it is. Tick what you want gone in the list beside the orbit, or click a slice of the ring; ticked things are pulled out of orbit in amber. Then hold the button to free the space. Afterwards Spacey tells you how much it expected to free, how much it freed, and what stayed and why, with the fix beside each leftover.

## The three tiers

| Tier | What is in it | What deleting costs |
| --- | --- | --- |
| **1 · Safe to delete** | Graphics card caches, temporary files, crash reports, old versions of apps, old installers, and files that removed apps left behind | Nothing you made. Temporary files come back on their own |
| **2 · Safe, with a small cost** | Coding libraries and build files, browser temporary files, AI models you haven't used in a while, Visual Studio setup files, and leftovers that may have your saves | Something downloads again or opens slower once, or saves you may still want (marked) |
| **3 · You decide** | Docker images, Linux on Windows, coding kits, AI models you use, setup files and old files in Downloads, the hibernation file, folders no app seems to use | Things you might still use |

Each tier is a numbered list, biggest first. Open a tier in the list (the orbit zooms into it) and tick findings, or open a finding to tick single things inside it. You can also click a slice of the ring, drag the amber hand round from the free space to take the safest things first, or type the numbers the way you would write them in a message: `1: 2-9  3: 1, 4  c: 1-3`.

Every PC gets the same Spacey: each effect is built so the graphics card (or, without one, the processor) only moves and fades pictures drawn once, so even a low-end PC plays it all smoothly.

**Duplicate files** are found by size, then by each file's first and last 64 KB, then by the whole file, so nothing is called a duplicate unless every byte matches. Whole duplicated folders are found too. One copy stays; the others go to the Recycle Bin, so you can get them back.

## What it will not touch

- Anything a running program is using right now. It is kept, and the report names the program.
- Files inside a project (git, `package.json`, `Cargo.toml` and the like) when looking for copies, and the same file kept under two names in one folder.
- Windows' own folders, `Windows\Installer`, `WinSxS`, and the package caches installers need to update or uninstall.
- Visual Studio's install records (`_Instances`) when its package cache is cleared.
- The newest version of an app when its old versions are cleared.

An app counts as uninstalled only when nothing proves it is still here: its installer entry, its program file, a running copy, a Windows service, a Steam, Epic or Xbox game folder, or a tool on the PATH.

## Finishing as administrator

Spacey runs as you. Anything Windows only lets an administrator delete is listed in the report under **Needs admin permission**. **Finish with admin permission** starts a second copy of Spacey through PowerShell with *Run as administrator*; Windows asks you first. That copy frees only what is left from your picks, with the same rules, and reports back. You can also paste the command shown into Terminal (Admin) yourself and press **I've done it**.

Docker's disk file only shrinks in that administrator pass, with Docker Desktop closed.

## Building

You need Node.js 22, Rust (stable, MSVC) and the WebView2 runtime.

```powershell
npm install
npm run tauri dev      # the desktop app, with the real engine
npm run dev            # the screen alone in a browser, on a made-up drive
npm run tauri build    # the Windows installer (MSI)
```

Checks:

```powershell
npm run check:picks                 # typed picks are read the way people write them
cd src-tauri; cargo test --lib      # the engine: deleting, keeping, locked files, copies
```

`spacey --dump <root> <out.json>` scans without a window and writes what it found, for testing the rules on a real drive. Nothing is deleted.

## Layout

```
src/                 the one screen (React)
  components/Core    the core sample: layers, surface line, hold to free up
  components/Strip   the numbered tiers and copies
  components/Report  expected, cleared, not cleared, and the fixes
  demo.ts            a made-up drive for working in a browser
  pick.ts            reads typed picks
src-tauri/src/engine
  walk.rs            reads the drive in parallel
  inventory.rs       what is installed and running
  rules.rs           sorts everything into tiers
  dupes.rs           finds copies
  clean.rs           deletes, and says why anything stayed
  elevate.rs         the administrator pass
```
