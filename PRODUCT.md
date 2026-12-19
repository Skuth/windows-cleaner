# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Tauri 2 desktop app for Windows. Frontend: Next.js 16 (static export), React 19, Tailwind CSS 4, shadcn/ui, TanStack Table. Backend: Rust commands inside the Tauri process. Chosen by the owner.

## Users

Two audiences, served by one simple interface:

- Non-technical Windows PC users, mostly gamers, whose system drive is full. They do not know what a cache folder is and must not need to.
- Developers on Windows, whose package caches pile up. Developer items appear only when they exist on the machine.

## Product Purpose

Windows Cleaner frees space on the system drive by deleting only what Windows and apps rebuild on their own: shader caches, temporary files, logs, crash dumps, update leftovers, downloaded installers, app and browser caches, package caches. Success is a full C: getting tens of GB back in one pass, with nothing the user cares about lost and no app or game broken.

## Positioning

It shows, item by item, what each piece of junk is, how much it weighs and what changes after it is removed, then deletes only what was selected. It never closes a running program (open apps are skipped and reported) and never touches personal files.

## Operating Context

- Windows 10 and 11, system drive.
- Some items need administrator rights, so the app asks Windows for them as soon as it opens. If the user refuses, it still opens, with those items locked and an offer to restart elevated.
- Used occasionally, when the disk fills up, roughly every few weeks.
- Distributed as an installer from GitHub Releases, with auto update.
- Interface language: Brazilian Portuguese.

## Capabilities and Constraints

- Scan: measures every cleanable item; items that do not exist on the machine are hidden.
- Clean: deletes the selected items; files in use are skipped; folder shortcuts (junctions) are never followed; system and profile root folders are protected.
- Never deletes documents, downloads, installed games, saves, passwords, browser history or bookmarks, or restore points.
- Never stops or closes a process.
- Deleting always asks for confirmation; the Recycle Bin is opt-in.
- Windows component cleanup (DISM) runs only when Windows itself recommends it.
- The installer is not code-signed; Windows SmartScreen may warn on first run.

## Brand Commitments

- Name: Windows Cleaner.

## Evidence on Hand

- A real cleanup with the same rules freed 143 GB on one machine (18.6 GB free to 161.9 GB free), with a per-item breakdown.
- No testimonials, benchmarks or user counts exist. Do not invent any.

## Product Principles

1. Only what rebuilds itself gets deleted.
2. Say what each item is and what changes after removing it, in plain words.
3. Never interrupt the user's running programs.
4. Show real numbers: measured sizes before, measured space after.

## Accessibility & Inclusion

Every control reachable by keyboard with visible focus, and a tooltip on every control that describes the action it performs.
