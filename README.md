<div align="center">

<img src="docs/banner.png" alt="Spacey: see your drive as an orbit, get the space back. A ring of findings around 78.2 GB free, labelled Graphics card caches, Leftovers from removed apps, Coding libraries and more, with 238 GB that can be freed" />

# Spacey

**See your drive as an orbit, tick what goes, and get the space back.**

A Windows desktop app that reads a whole drive, sorts everything you can free into three tiers you can trust,
and frees it only when you hold the button. Then it tells you exactly what it freed, and why anything stayed.

[![MIT licence](https://img.shields.io/github/license/SatyaNagu/Spacey?color=ffa24a&labelColor=181320)](LICENSE)
[![Windows desktop app](https://img.shields.io/badge/Windows-desktop%20app-b4a5ff?labelColor=181320)](#run-it-yourself)
[![Built with Tauri and Rust](https://img.shields.io/badge/built%20with-Tauri%20%C2%B7%20Rust%20%C2%B7%20React-ff4f7b?labelColor=181320)](#how-it-is-built)
[![Works offline](https://img.shields.io/badge/works-offline-7aa2ff?labelColor=181320)](#what-it-will-not-touch)

</div>

<!--
  WEBSITE LINK
  When the site is live, replace the two "launching soon" lines below with the link, for example:
  [![Open Spacey](https://img.shields.io/badge/SPACEY-spacey.example.com-ffa24a?style=for-the-badge&labelColor=181320)](https://spacey.example.com)
  > **[Get Spacey →](https://spacey.example.com)**
-->

<div align="center">

[![Website: launching soon](https://img.shields.io/badge/WEBSITE-LAUNCHING%20SOON-ffa24a?style=for-the-badge&labelColor=181320)](#website)

</div>

> [!IMPORTANT]
> ### Website
> **Spacey's website is launching soon,** with the download and a guide to getting your space back.
>
> Until then, build it on your own computer: see [Run it yourself](#run-it-yourself).

<div align="center">

[Watch the demo](#demo) · [A clean, step by step](#a-clean-step-by-step) · [The three tiers](#the-three-tiers) · [Run it yourself](#run-it-yourself)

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
