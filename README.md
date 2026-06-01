# IM Pomodoro by Projects

A focus timer organized around **projects and tasks**, with per-task time targets, a personal
rest-rhythm indicator, priorities, notes, and a drill-down time report. Pure **vanilla HTML/CSS/JS** —
no frameworks, no build step, all data stored in the browser's `localStorage`.

**Live demo:** https://1centerprise-im.github.io/pomodoro-by-projects/

## Features

- **Projects & tasks** — group tasks under projects, archive projects, drag-and-drop reordering.
- **Big timer (count-up)** — shows time accrued on the current task vs its target; the ring fills
  toward the target and turns red once exceeded.
- **Rest indicator** — an independent "time until break" countdown based on Work Duration; it tracks
  your cumulative work and is *not* reset when you switch tasks.
- **Targets in minutes** — plan/fact progress bar per task and per project.
- **Priorities (1 / 2 / 3)** — colored badges, optional sort, and a "Priorities" overview window
  across all projects.
- **Notes** per task with safe clickable links (separate view / edit modes).
- **Reports** — drill-down (projects → tasks → details) with a period switch
  (Today / Week / Month / All time) and a weekly bar chart.
- **Two generated sounds** via the Web Audio API (no audio files) with an on/off toggle.
- **Backup / restore** (`.json`) and export (`.md`, `.csv`).

## Run locally

No build step required. Either:

- open `index.html` directly in a browser, **or**
- serve the folder: `python -m http.server 3333` → <http://localhost:3333>

## Tech

Vanilla JavaScript (IIFE modules), CSS custom properties, `localStorage`.
Dark theme, Inter for text + monospace for numbers.
