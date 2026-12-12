<p align="center"><img src="icons/logo.svg" alt="Flipside" width="420" /></p>

# Flipside

**Flip gravity. Dodge everything.** An endless gravity-flip runner for kids and grown-ups. Tap or press Space to swap between the floor and the ceiling, dodge spikes, holes and zappers, and grab the stars. The world is op-art, black and white with one signal red, and every flip turns it inside out.

A **Silverlight DevTech** project · © 2026 Silverlight DevTech. Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md).

More apps: https://lance6x5.github.io/

![Visits](https://abacus.jasoncameron.dev/get/lance6x5.github.io/gravity-flip-runner/shield)

_Repository: `gravity-flip-runner`. Game 1 of the Family Arcade._

**Play it:** https://lance6x5.github.io/gravity-flip-runner/

## How to play

Your runner never stops. Flip gravity to run on the floor or on the ceiling.

| | Keyboard | Touch / mouse |
| --- | --- | --- |
| Flip gravity | Space or Enter | Tap anywhere on the game / click (on an upright phone, the "Tap to flip" pad under the game works too) |
| Flip to the ceiling | ↑ or W | |
| Flip to the floor | ↓ or S | |
| Pause / resume | P or Esc | Pause button |

- **Score** = meters run + 10 points per star.
- **Kid Mode**: slower, more space between hazards, 3 lives, a short shield (with ghost bridges over holes) after every bump, and one mid-air flip per jump.
- **Pro Mode**: faster from the start, speed-ups every 80 m, moving zappers, 1 life, and flips only work while touching the floor or ceiling.
- Kid and Pro best scores are saved separately on your device. Switching modes starts a new run.
- A flip pressed just before you land still counts, and you can still flip for a split second after running off an edge.
- A checkered line marks your farthest run, and "New best!" appears the moment you pass your best score.
- Switching between Kid and Pro during a run asks first, because it ends the run.

How to Play opens automatically on your first visit and any time from the **?** button. The game pauses by itself when you switch tabs. Sound is synthesized in the browser; the mute button mutes every Family Arcade game on this site.

## Features

- Zero dependencies, no build step: plain HTML, CSS and ES modules, Canvas 2D graphics and Web Audio sound.
- Procedurally generated, always-solvable levels (tested across many random seeds).
- Fixed-timestep game loop, so the game runs at the same speed on 60 Hz and 120 Hz screens; crisp on high-DPI screens; the play field widens on landscape screens.
- Works offline after the first visit (great for car trips) and can be installed as an app: an **Install app** button appears in the header when your browser supports it (on iPhone/iPad it shows the Share > Add to Home Screen steps).
- Op-art look in light and dark (follows your device): stripes, checks and concentric shapes; hazards are always red. Fonts (Unbounded, Onest) are self-hosted in `fonts/` (see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)).
- Safe by design: flipping inverts the colours with a 150 ms wipe, but never more than once every 0.35 s (well under 3 flashes a second); the moving stripes are thin and faint.
- **Calm patterns** switch (Pause and How to Play): still stripes and steady colours. Always on with `prefers-reduced-motion`, which also means gentler shake and fewer particles.
- Kid-safe: no ads, no accounts, no links out except the homepage, feedback and license links.

## Run locally

No install needed. Serve the **parent** folder so relative paths are tested from a subfolder, just like on GitHub Pages:

```bash
cd ..            # the folder that contains gravity-flip-runner/
python -m http.server 8000
# open http://localhost:8000/gravity-flip-runner/
```

Tests (Node 22+, no npm packages):

```bash
node --test                                                       # logic + kit unit tests
node tests/smoke.mjs http://localhost:8000/gravity-flip-runner/   # headless Chrome/Edge smoke test
```

The smoke test checks for console errors, How to Play, keyboard/touch/mouse input, the Kid/Pro toggle (and its "end this run?" question), pause/resume, a forced game over with the high score saved, no page scroll at 375px and 1100px, and an offline reload through the service worker.

## Deployment

GitHub Pages serves the `main` branch root as-is (`.nojekyll` is present). Every path is relative, so the game works at `https://lance6x5.github.io/gravity-flip-runner/`. The service worker cache is named `familyArcade-gravity-flip-runner-v<version>`; bump `CACHE_VERSION` in `sw.js` with `version.js` on each release so players get the update.

## Project layout

| Path | What it is |
| --- | --- |
| `index.html`, `style.css` | The game page and its game-specific styles (brand mark, flip pad) |
| `game.js` | Rendering, effects and wiring to the kit |
| `logic.js` | Pure game rules: world generation, physics, collisions, scoring (unit-tested) |
| `arcade.config.js` | Per-game kit configuration (id, brand, version, repo, options such as Calm patterns, How to Play text) |
| `version.js` | The version shown in the footer and pause menu |
| `shared/` | The **Family Arcade kit**: `arcade.js` (bootstrap), `install.js` + `install.css` (Install app button), `audio.js`, `scores.js`, `input.js`, `ui.js`, `fx.js`, `engine.js`, `feedback.js`, `visits.js` |
| `style.base.css` | Kit base styles, colour tokens (light and dark) and `@font-face` rules |
| `fonts/` | Self-hosted Unbounded and Onest (woff2, Latin); hashes and licence in `THIRD-PARTY-NOTICES.md` |
| `sw.js`, `manifest.json`, `icons/` | PWA files |
| `tests/` | `logic.test.mjs`, `kit.test.mjs`, `helpers.mjs`, `smoke.mjs` |

### Adding another game with the kit

The kit is game-agnostic: a new game copies `shared/`, `style.base.css`, `sw.js`, `tests/kit.test.mjs`, `tests/helpers.mjs` and `tests/smoke.mjs` unchanged (apart from `sw.js`'s id/version/file list), writes its own `arcade.config.js`, `game.js` and `logic.js`, and calls:

```js
import config from './arcade.config.js';
import { bootArcade } from './shared/arcade.js';

const kit = bootArcade(config); // theme, header, dialogs, footer, feedback, Install app button, service worker, visit counter
const engine = kit.createEngine({ canvas, container, height: 480, minAspect: 4 / 3, maxAspect: 16 / 9, update, render });
const input = kit.createInput({ element: canvas, keys: { left: ['ArrowLeft'] }, toLogical: engine.toLogical, isBlocked: () => kit.ui.isBlocking() });
kit.ui.bind({ canPause, onPause, onResume, onRestart, onModeChange });
kit.ui.showGameOver({ score, ...kit.scores.submit(score, kit.ui.mode), onPlayAgain });
kit.expose({ getState, forceGameOver }); // used by tests/smoke.mjs
```

## Privacy & analytics

Your scores and settings stay on your device (browser storage, keys starting with `familyArcade:`). There's no backend, no accounts and no ads.

The only outside request is an anonymous visit counter, shown in the footer:

- One anonymous page-load count per browser session, via the open-source [Abacus](https://github.com/JasonLovesDoggo/abacus) counter. Later loads in the same session only read the total.
- The request is always the same fixed URL (`/hit/lance6x5.github.io/gravity-flip-runner`). It **never** includes scores, settings or anything about how you play. It is sent without cookies or credentials and with `referrerPolicy: no-referrer`. No cookies are set and no personal data is stored.
- [Do Not Track](https://developer.mozilla.org/docs/Web/HTTP/Headers/DNT) and [Global Privacy Control](https://globalprivacycontrol.org/) are respected (nothing is counted), and local development is never counted.
- Like any web request, the call reveals your IP address to the counter service.
- The count is approximate (it includes bots and is not unique visitors) and public (see the badge above).
- The page's Content Security Policy only allows connections to the site itself and the counter, and the service worker never caches or intercepts the counter request.

## Feedback & issues

Found a bug or have an idea? Use the **Feedback** menu in the game footer or pause menu, or go to the [Issues page](https://github.com/lance6x5/gravity-flip-runner/issues):

- [Report a bug](https://github.com/lance6x5/gravity-flip-runner/issues/new?template=bug_report.yml)
- [Request a feature](https://github.com/lance6x5/gravity-flip-runner/issues/new?template=feature_request.yml)

The in-app links open a pre-filled GitHub issue form. They include only the game version and your browser, never your scores. A free GitHub account is required. See [CONTRIBUTING.md](CONTRIBUTING.md) for how issues are triaged.

## Versioning

Flipside follows [Semantic Versioning](https://semver.org/):

- **MAJOR**: a breaking change to saved data (e.g. stored scores or settings need migration or are reset).
- **MINOR**: new features (new hazards, modes, options).
- **PATCH**: bug fixes.

The current version is shown in the footer and the pause menu ("Flipside v1.0.0"). All changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License

Flipside is **source-available**, not open source in the OSI sense. It is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md) (SPDX: `PolyForm-Noncommercial-1.0.0`).

- **Free for noncommercial use:** personal, educational, research, nonprofit and other noncommercial use is allowed under the license terms.
- **Commercial use needs a separate license:** this includes selling it, hosting it as a paid service, or using it inside a business product. Commercial licenses are available from Silverlight DevTech; to ask, open a [GitHub issue on this repo](https://github.com/lance6x5/gravity-flip-runner/issues).
- **Redistribution:** anyone who shares a copy must keep [LICENSE.md](LICENSE.md) and its `Required Notice:` line.

There are no third-party dependencies; all code, art and sound are original.

## Trademarks

Flipside and its logo are trademarks of Silverlight DevTech. The license covers the code only, not the names or logos, so forks must use a different name and logo.
