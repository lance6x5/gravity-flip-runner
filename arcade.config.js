// Per-game configuration for the Family Arcade kit (shared/*.js reads only this object).
import { VERSION } from './version.js';

export default {
  id: 'gravity-flip-runner', // repo/folder name; storage prefix becomes familyArcade:gravity-flip-runner:
  brand: 'Flipside',
  tagline: 'Flip gravity. Dodge everything.',
  version: VERSION,
  repo: 'lance6x5/gravity-flip-runner', // feedback links + license link
  counter: { owner: 'lance6x5' }, // visit counter key: lance6x5.github.io/gravity-flip-runner (false to disable)
  theme: {
    bg: '#120d2e',
    bg2: '#1f1552',
    surface: '#2a1d68',
    text: '#f7f4ff',
    muted: '#c3b9ec',
    accent: '#ff3ea5', // magenta
    accent2: '#23e5ff', // cyan
    accent3: '#ffd23f', // star gold
    danger: '#ff5a5f'
  },
  howToPlay: {
    goal: 'Your little runner never stops! Flip gravity to run on the floor or the ceiling. Dodge spikes, holes and zappers, and grab the glowing stars. Run far to score big.',
    keyboard: [
      ['Space / Enter', 'Flip gravity'],
      ['↑ or W', 'Flip to the ceiling'],
      ['↓ or S', 'Flip to the floor'],
      ['P / Esc', 'Pause']
    ],
    touch: [
      ['Tap anywhere on the game', 'Flip gravity'],
      ['Click (mouse)', 'Flip gravity'],
      ['Pause button', 'Pause']
    ],
    kid: 'Slower speed, more space between hazards, 3 lives, and a short glowing shield after every bump. You can also flip once in mid-air.',
    pro: 'Faster from the start, speed-ups every 80 m, moving zappers, and just 1 life. Flips only work while you are touching the floor or ceiling.',
    tips: [
      'Stars are worth 10 points each. Every meter you run is 1 point.',
      'Look ahead: stars usually show the safe side.',
      'Tap a little early: a flip pressed just before you land still counts.'
    ]
  }
};
