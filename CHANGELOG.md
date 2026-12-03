# Changelog

Every release of the Codex skin, newest first. Versions follow [semantic versioning](https://semver.org):
a **patch** (1.4.1) fixes something, a **minor** (1.5.0) adds something, and a **major** (2.0.0) needs you
to do something by hand, such as re-running the setup.

The skin's menu (the palette button at the bottom of the rail) shows the version you run, and the
entries below when an update is waiting.

## 1.5.0 (2026-12-03)

- **Pixel field**: a new hardware-instrument look in light and dark. Instrument black or daylight
  aluminium, Geist, Geist Mono and Doto (embedded, so they work offline), and one LED amber that
  only lights what is alive or chosen: running work, the open project and thread, a selected
  answer, or a warning that needs attention.
- **LED field**: an animated, softly terraced dot-matrix background running off the main thread
  in a Web Worker (`OffscreenCanvas`), edge-to-edge behind the window (including beside and below
  the composer, with a dynamic masked scroll fade for messages). Valleys stay at a faint resting
  LED glow instead of dead black, upper ridges warm to amber (stronger while threads run), the
  chat column stays calm with a wide smooth feather behind text, and the field pauses when the
  window is hidden or motion is reduced.
- **LED working loop & active waiting threads**: a 3×3 dot loop replaces the spinning rings in
  rows, the rail and the running-threads list. Threads waiting on active subthreads or background
  tasks now count as active (slower LED beat + "waiting" label) and are included in working badges.
- **Thread rows**: full-width titles on line one, with project, branch, PR diff and agent status
  on a compact mono line underneath. Hovering "Settle" overlays the end of the title cleanly
  instead of cropping it at rest.
- **Questions & answers**: pending questions now render with a mono header, stronger question
  hierarchy, distinctly bordered option tiles with amber selection state and shortcut keycaps, and
  proper sizing for labelled submit buttons (`Next` / `Submit`). Answered questions in the
  timeline render as scannable Q&A cards with an amber-edged answer strip.
- **Status & reconnecting banners**: environment connection notices (reconnecting, offline,
  updates, usage limits) are now solid `10px` instrument cards with a left status rail, pixel
  separator, and bordered action buttons instead of translucent pills.
- **Quieter rail**: projects, running work and Settings only. The skin menu appears in the rail
  only when an update waits; right-click Settings to open it any time (including the Dark / Light
  toggle).
- **In-chat renders & details panel**: in-chat renders sit directly in the thread under a mono
  caption and inherit the theme's tokens; the right-hand details panel is a flat card with mono
  section labels.
- **Updater agent & fixes**: the local updater agent falls back across ports `47391`, `46127`,
  and `48213` if one is taken; `auto-apply.sh` restarts the agent after skin updates; Stop & steer
  follows T3's updated message markup; fixed white T3 wordmark/toggle contrast on the light title
  bar.

## 1.4.1 (2026-11-08)

- **Stop & steer**: the button no longer overlaps the "Steer" label when you hover it. It now
  shares the label's row instead of being placed by measuring.

## 1.4.0 (2026-11-08)

- **Versions and changelog**: the skin now has a version number and this changelog. The skin menu
  shows the version you run and, when an update is waiting, its version and what's new in it.

## 1.3.0 (2026-11-08)

- **Stop & steer** (macOS): a message steered into a running turn waits for the current command to
  end. The new button next to its "Steer" label stops that shell command, so your message lands now
  and the turn goes on. Jobs started detached keep running.

## 1.2.0 (2026-11-08)

- **Skin updates from the rail**: a palette button at the bottom of the rail shows whether the skin
  is up to date, and "Update & restart" pulls the new version, applies it and restarts T3 Code.
- **Working threads**: the list of running threads opens them in the desktop app too.

## 1.1.2 (2026-11-07)

- **Dark mode fixes**: the rail's shadow follows the panel's rounded corners, the collapsed rail has
  no stray line, and the working badges are smaller.

## 1.1.1 (2026-11-07)

- **Windows fixes**: the skin is applied where Windows builds keep the UI, and backups always match
  the installed build, since nightlies share a version number.
- **Windows diagnostics**: `diagnose.ps1` prints what the scripts see.

## 1.1.0 (2026-11-07)

- **Codex depth**: one raised card with Codex's measured edge and shadow, and hairline panel edges
  on Retina screens.
- **Title bar**: the logo sits right after the sidebar toggle.
- **Windows**: T3's UI page is found in any build.

## 1.0.0 (2026-11-07)

- **First release**: the Codex look for T3 Code on macOS and Windows, with apply, restore, and
  auto-apply after every T3 Code update.
