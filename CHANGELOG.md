# Changelog

All notable changes to Flipside are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-11

### Changed

- A new look: Flipside is now op-art, black and white with one signal red. The world is built from stripes, checks and concentric shapes, and it follows your device's light or dark setting.
- Flipping gravity flips the colours too: the whole game inverts (black becomes white) in a quick wipe that follows your runner. To stay comfortable, the colours swap at most about three times a second however fast you tap.
- The stripes in the background get tighter as you speed up, so you can feel your speed.
- Hazards are bold red shapes: spikes are nested triangles, zappers are red bullseyes, and holes are hatched in red. Stars are black-and-white stars, so red always means danger.
- New type: Unbounded for the score and headings, Onest for everything else. Both ship with the game, so it still works offline.
- The score, stars and lives sit on their own plates, so a hole in the ceiling can no longer hide them.
- How to Play opens with three illustrated steps (Flip, Dodge, Grab) and keeps "Let's play!" in reach while you scroll.
- The game-over screen tells you what got you (a spike, a hole or a zapper), how far you are from your best, and how many flips you made. Beating your best shows a ring burst and the score in red.
- New icons and logo in the same black, white and red.

### Added

- On a phone held upright, the space under the game is now a big "Tap to flip" pad in easy thumb reach. Tapping anywhere in the game area flips.
- A checkered line marks where your farthest run ended, and the game cheers "New best!" the moment you pass your best score.
- Calm patterns (in Pause and How to Play): keeps the stripes still and the colours steady when you flip. It is always on when your device asks for reduced motion.
- Tapping Kid or Pro during a run now asks first, so a stray tap no longer throws your run away.
- Screen readers hear when a run starts, when you lose a life, speed up or set a new best.

### Fixed

- The game-over screen no longer shows a stray "null" line.

## [1.0.0] - 2026-11-27

### Added

- Flipside, an endless gravity-flip runner: tap, click or press Space to flip between the floor and the ceiling; ↑/W and ↓/S flip to a chosen side. Dodge spikes, holes and (in Pro Mode) moving zappers, and collect glowing stars. Score = meters run + 10 per star.
- Kid Mode (slower speed, wider spacing between hazards, 3 lives, a 2-second glowing shield with ghost bridges after every bump, one mid-air flip) and Pro Mode (faster, stepped speed-ups every 80 m, moving zappers, 1 life, flips only from a surface). The mode is remembered, and Kid and Pro best scores are saved separately.
- Procedurally generated levels that are always solvable (unit-tested across many seeds), with a forgiving flip buffer and coyote time.
- How to Play dialog (shown on first visit, any time via "?"), pause/resume with P, Esc or the pause button, auto-pause when the tab is hidden, and a game-over screen with score, best score, a "New high score!" celebration and Play again.
- Synthesized retro sound effects and jingles (Web Audio, no audio files) with a global mute shared by all Family Arcade games; particles, screen shake and squash effects that respect `prefers-reduced-motion`.
- Fixed-timestep loop (same speed at 60/120/144 Hz), crisp high-DPI canvas that adapts its width to the screen, touch-friendly 48px controls, no page scroll or pinch-zoom inside the game.
- "Install app" button in the header, shown only when the browser can install the game (or with Add to Home Screen instructions on iPhone/iPad), hidden once installed.
- Installable, offline-capable PWA with a hand-written service worker (`familyArcade-gravity-flip-runner-v1.0.0`) that only ever deletes its own old caches and never touches the visit counter request.
- Branding: Flipside logo and mark (a runner flipping from the floor to the ceiling), favicon, SVG + PNG PWA icons, neon magenta/cyan/gold palette.
- In-app Feedback menu (footer and pause menu) that opens pre-filled GitHub issue forms, issue templates, and CONTRIBUTING.md with the triage flow.
- Anonymous visit counter in the footer via [Abacus](https://github.com/JasonLovesDoggo/abacus): one hit per browser session, no game data, skipped on localhost and with Do Not Track / Global Privacy Control.
- Studio credit in the footer (Silverlight DevTech mark, copyright, license link and "More apps" link to https://lance6x5.github.io/), a "More games" link in the header, `LICENSE.md` (PolyForm Noncommercial 1.0.0), README License and Trademarks sections.
- The reusable Family Arcade kit in `shared/` (audio, scores, input, ui, fx, engine, feedback, visits, bootstrap), configured per game by `arcade.config.js`.
- Plain-Node tests (`node --test`) for game logic and the kit, plus a dependency-free headless-browser smoke test (`tests/smoke.mjs`).

[Unreleased]: https://github.com/lance6x5/gravity-flip-runner/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/lance6x5/gravity-flip-runner/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/lance6x5/gravity-flip-runner/releases/tag/v1.0.0
