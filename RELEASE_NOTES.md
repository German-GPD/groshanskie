# GitHub Release notes

This file contains the release descriptions intended for the GitHub Releases page.

## v2.0.0 — Major campaign update

**Target commit:** `42e3610b397b324422c902e7deef9a1931f2a165`

### Highlights
- Added the 2026–2027 school-year campaign with 176 playable dates, five waves per standard level, monthly difficulty progression and the four special boss dates.
- Added holiday-aware campaign scheduling and a shared gymnasium campaign map.
- Added Santa with three phases and the Screamer, plus expanded special attacks for campaign bosses.
- Improved horde collision recovery, spawn placement, boss initialization and arena bounds.
- Added campaign testing controls to FULL CONTROL.
- Expanded automated syntax, smoke, campaign and zombie checks.

### Notes
- GitHub Actions validation and GitHub Pages deployment passed for the target commit.
- This is a static browser game. Progress remains local to the browser; there is no cloud account synchronization.
- Automated checks are not a substitute for a manual playthrough on desktop and mobile.
- Some previously discussed content remains unfinished; see the project issue list and current changelog.

## v1.0.0 — First public release

**Proposed baseline commit:** `02eaf3617c89f4b860c5186875bfcbb686483661`

### Highlights
- First public top-down 3D survival game built with Three.js.
- Survival and boss modes, multiple maps and difficulty settings.
- Playable roster, weapons, supply crates, missions, progression and local save data.
- Keyboard, mouse and touch controls.

### Notes
- The original account system used public client-side account data and was not secure.
- The current codebase has removed public test credentials and disabled server-style login; guest play is the supported safe path until a backend exists.
- Progress is stored locally in the browser and is not synchronized across devices.
- Three.js is loaded from a CDN, so an internet connection is required.
