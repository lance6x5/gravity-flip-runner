// Per-game configuration for the Family Arcade kit (shared/*.js reads only this object).
import { VERSION } from './version.js';
import { prefersReducedMotion } from './shared/fx.js';

// How to Play step icons: drawn SVG, 2.5 stroke on a 32 grid, coloured by CSS (currentColor).
const ICON = (body) => `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">${body}</svg>`;

export default {
  id: 'gravity-flip-runner', // repo/folder name; storage prefix becomes familyArcade:gravity-flip-runner:
  brand: 'Flipside',
  tagline: 'Flip gravity. Dodge everything.',
  version: VERSION,
  repo: 'lance6x5/gravity-flip-runner', // feedback links + license link
  counter: { owner: 'lance6x5' }, // visit counter key: lance6x5.github.io/gravity-flip-runner (false to disable)
  // Colours live in style.base.css as light and dark tokens (prefers-color-scheme); game.js reads
  // them from CSS so the canvas always matches the page. Nothing to override here.
  theme: {},
  fxFont: '"Unbounded", "Onest", system-ui, sans-serif',
  options: [
    {
      id: 'calm',
      label: 'Calm patterns',
      hint: 'Keeps the stripes still and the colours steady when you flip.',
      forcedOn: () => prefersReducedMotion(),
      forcedHint: 'Always on: your device asks for reduced motion.'
    }
  ],
  howToPlay: {
    goal: 'Your runner never stops. Flip gravity to run on the floor or the ceiling.',
    steps: [
      ['Flip', 'Tap, click or press Space.', ICON('<rect x="5" y="20" width="8" height="8" fill="currentColor"/><rect x="19" y="4" width="8" height="8" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M9 16c0-6 4-9 9-9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square"/><path d="M14.5 3.5 18 7l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square"/>')],
      ['Dodge', 'Spikes, holes and zappers.', ICON('<path d="M4 27 16 5l12 22z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="miter"/><path d="M11 23.5 16 14l5 9.5z" fill="currentColor"/>')],
      ['Grab', 'Stars are 10 points each.', ICON('<path d="M16 3.5l3.6 8 8.4.8-6.3 5.7 1.8 8.5L16 22.2l-7.5 4.3 1.8-8.5L4 12.3l8.4-.8z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="miter"/><path d="M16 11.5l1.5 3.2 3.4.4-2.6 2.3.8 3.4-3.1-1.8-3.1 1.8.8-3.4-2.6-2.3 3.4-.4z" fill="currentColor"/>')]
    ],
    keyboard: [
      ['Space / Enter', 'Flip gravity'],
      ['↑ or W', 'Flip to the ceiling'],
      ['↓ or S', 'Flip to the floor'],
      ['P / Esc', 'Pause']
    ],
    touch: [
      ['Tap the game', 'Flip gravity (on a phone, the pad under the game works too)'],
      ['Pause button', 'Pause']
    ],
    kid: 'Slower, more space between hazards, 3 lives, and a short shield after every bump. You can also flip once in mid-air.',
    pro: 'Faster from the start, speed-ups every 80 m, moving zappers, and just 1 life. Flips only work while you touch the floor or ceiling.',
    tips: [
      'Every meter is 1 point. The checkered line marks your farthest run.',
      'Look ahead: stars usually show the safe side.',
      'Tap a little early: a flip pressed just before you land still counts.'
    ]
  }
};
