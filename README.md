# Strata

See your drive in layers, pick what goes, and get the space back.

Strata reads a whole drive and shows it as a core sample. What can go sits in three coloured layers on top of the rock that stays (Windows, your apps, your files), with free space as the clear air above. Pick a layer and the surface line drops to where it will settle; hold the button on that line to free up the space. Afterwards Strata tells you how much it expected to free, how much it freed, and what stayed and why, with the fix beside each leftover.

## The three tiers

| Tier | What is in it | What deleting costs |
| --- | --- | --- |
| **1 · Safe to delete** | Graphics card caches, temporary files, crash reports, old versions of apps, old installers, and files that removed apps left behind | Nothing you made. Temporary files come back on their own |
| **2 · Safe, with a small cost** | Coding libraries and build files, browser temporary files, AI models you haven't used in a while, Visual Studio setup files, and leftovers that may have your saves | Something downloads again or opens slower once, or saves you may still want (marked) |
| **3 · You decide** | Docker images, Linux on Windows, coding kits, AI models you use, setup files and old files in Downloads, the hibernation file, folders no app seems to use | Things you might still use |

Each tier is a numbered list, biggest first. Press a row, press a layer of the core, or type the numbers the way you would write them in a message: `1: 2-9  3: 1, 4  c: 1-3`.

**Duplicate files** are found by size, then by each file's first and last 64 KB, then by the whole file, so nothing is called a duplicate unless every byte matches. Whole duplicated folders are found too. One copy stays; the others go to the Recycle Bin, so you can get them back.

## What it will not touch

- Anything a running program is using right now. It is kept, and the report names the program.
- Files inside a project (git, `package.json`, `Cargo.toml` and the like) when looking for copies, and the same file kept under two names in one folder.
- Windows' own folders, `Windows\Installer`, `WinSxS`, and the package caches installers need to update or uninstall.
- Visual Studio's install records (`_Instances`) when its package cache is cleared.
- The newest version of an app when its old versions are cleared.

An app counts as uninstalled only when nothing proves it is still here: its installer entry, its program file, a running copy, a Windows service, a Steam, Epic or Xbox game folder, or a tool on the PATH.

## Finishing as administrator

Strata runs as you. Anything Windows only lets an administrator delete is listed in the report under **Needs admin permission**. **Finish with admin permission** starts a second copy of Strata through PowerShell with *Run as administrator*; Windows asks you first. That copy frees only what is left from your picks, with the same rules, and reports back. You can also paste the command shown into Terminal (Admin) yourself and press **I've done it**.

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

`strata --dump <root> <out.json>` scans without a window and writes what it found, for testing the rules on a real drive. Nothing is deleted.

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
