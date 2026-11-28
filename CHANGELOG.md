# Changelog

All notable changes to Flipside are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

[Unreleased]: https://github.com/lance6x5/gravity-flip-runner/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/lance6x5/gravity-flip-runner/releases/tag/v1.0.0
