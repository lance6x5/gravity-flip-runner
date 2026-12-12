// Flipside game-logic tests. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODES, PS, FLOOR_Y, CEIL_Y, PLAYER_X, SPIKE_W, STAR_POINTS, PX_PER_METER, RUNWAY, FLIP_TIME,
  createRng, speedFor, rampLevel, scoreFor, minClear, gapCovers, rectsOverlap, circleRectOverlap,
  spikeBox, createWorld, generateUntil, lanesBlockedAt, createRun, stepRun,
  createSwapGate, SWAP_GAP, causeText
} from '../logic.js';

const DT = 1 / 60;

test('rng is deterministic per seed', () => {
  const a = createRng(42);
  const b = createRng(42);
  const c = createRng(43);
  const sa = [a(), a(), a()];
  assert.deepEqual(sa, [b(), b(), b()]);
  assert.notDeepEqual(sa, [c(), c(), c()]);
  for (const v of sa) assert.ok(v >= 0 && v < 1);
});

test('speed: kid ramps smoothly and caps; pro ramps in steps and caps', () => {
  const k = MODES.kid;
  assert.equal(speedFor(k, 0), k.speed0);
  assert.ok(speedFor(k, 15000) > k.speed0 && speedFor(k, 15000) < k.speedMax);
  assert.equal(speedFor(k, 1e7), k.speedMax);
  const p = MODES.pro;
  assert.equal(speedFor(p, p.rampEvery - 1), p.speed0);
  assert.equal(speedFor(p, p.rampEvery), p.speed0 + p.rampStep);
  assert.equal(speedFor(p, 1e7), p.speedMax);
  assert.equal(rampLevel(k, 99999), 0);
  assert.equal(rampLevel(p, p.rampEvery * 2 + 1), 2);
  assert.ok(MODES.pro.speed0 > MODES.kid.speed0);
});

test('score = meters + stars x 10', () => {
  assert.equal(scoreFor(0, 0), 0);
  assert.equal(scoreFor(PX_PER_METER * 100 + 5, 3), 100 + 3 * STAR_POINTS);
  assert.equal(scoreFor(-50, 0), 0);
});

test('collision helpers', () => {
  assert.ok(rectsOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 9, y: 9, w: 5, h: 5 }));
  assert.ok(!rectsOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 5, h: 5 }));
  assert.ok(circleRectOverlap(15, 5, 6, { x: 0, y: 0, w: 10, h: 10 }));
  assert.ok(!circleRectOverlap(20, 5, 6, { x: 0, y: 0, w: 10, h: 10 }));
  assert.ok(gapCovers([{ x0: 100, x1: 200 }], 110, 190));
  assert.ok(!gapCovers([{ x0: 100, x1: 200 }], 90, 130), 'partly over solid ground is still supported');
  const fb = spikeBox({ side: 'floor', x: 0, w: SPIKE_W });
  assert.ok(fb.y + fb.h === FLOOR_Y && fb.w < SPIKE_W, 'forgiving floor hitbox');
  const cb = spikeBox({ side: 'ceil', x: 0, w: SPIKE_W });
  assert.equal(cb.y, CEIL_Y);
});

test('Kid mode has wider spacing, more lives and no movers', () => {
  assert.ok(minClear(MODES.kid, 300) > minClear(MODES.pro, 300));
  assert.equal(MODES.kid.lives, 3);
  assert.equal(MODES.pro.lives, 1);
  assert.equal(MODES.kid.movers, false);
  assert.equal(MODES.pro.movers, true);
});

for (const mode of ['kid', 'pro']) {
  test(`${mode}: generated worlds are always solvable (never both lanes blocked; enough room to switch)`, () => {
    for (let seed = 1; seed <= 40; seed++) {
      const cfg = MODES[mode];
      const w = createWorld(cfg, seed);
      generateUntil(w, 40000, cfg.speedMax);
      // No hazards on the starting runway
      assert.ok(w.spikes.every((s) => s.x >= RUNWAY) && w.floorGaps.every((g) => g.x0 >= RUNWAY));
      let lastBlocked = null; // { side, x }
      const minSwitch = cfg.speed0 * FLIP_TIME; // conservative lower bound
      for (let x = 0; x < 40000; x += 4) {
        const b = lanesBlockedAt(w, x);
        assert.ok(!(b.floor && b.ceil), `both lanes blocked at x=${x} (seed ${seed})`);
        const side = b.floor ? 'floor' : b.ceil ? 'ceil' : null;
        if (side) {
          if (lastBlocked && lastBlocked.side !== side) {
            assert.ok(x - lastBlocked.x >= minSwitch, `not enough room to switch at x=${x} (seed ${seed})`);
          }
          lastBlocked = { side, x };
        }
      }
      if (mode === 'kid') assert.equal(w.movers.length, 0);
    }
  });
}

test('pro worlds include moving obstacles once underway', () => {
  const w = createWorld(MODES.pro, 7);
  generateUntil(w, 40000, MODES.pro.speed0);
  assert.ok(w.movers.length > 0);
});

test('flip moves the runner to the ceiling and lands', () => {
  const s = createRun('kid', 1);
  assert.equal(s.g, 1);
  const ev = stepRun(s, DT, 'toggle');
  assert.ok(ev.some((e) => e.type === 'flip' && e.up));
  let landed = false;
  for (let i = 0; i < 60 && !landed; i++) landed = stepRun(s, DT).some((e) => e.type === 'land' && e.side === 'ceil');
  assert.ok(landed);
  assert.equal(s.y, CEIL_Y);
  assert.equal(s.grounded, true);
  // Directional request to the side we're already on does nothing
  assert.ok(!stepRun(s, DT, 'up').some((e) => e.type === 'flip'));
  assert.ok(stepRun(s, DT, 'down').some((e) => e.type === 'flip' && !e.up));
});

test('mid-air flips: kid gets one, pro gets none (buffered until landing)', () => {
  const k = createRun('kid', 1);
  stepRun(k, DT, 'toggle');
  for (let i = 0; i < 10; i++) stepRun(k, DT);
  assert.ok(k.y < FLOOR_Y - PS - 40 && !k.grounded, 'mid-air');
  assert.ok(stepRun(k, DT, 'toggle').some((e) => e.type === 'flip' && e.air));
  assert.ok(!stepRun(k, DT, 'toggle').some((e) => e.type === 'flip'));

  const p = createRun('pro', 1);
  stepRun(p, DT, 'toggle');
  for (let i = 0; i < 5; i++) stepRun(p, DT);
  assert.ok(!stepRun(p, DT, 'toggle').some((e) => e.type === 'flip'), 'no air flip in pro');
  let flippedOnLanding = false;
  for (let i = 0; i < 40 && !flippedOnLanding; i++) flippedOnLanding = stepRun(p, DT).some((e) => e.type === 'flip');
  assert.ok(!flippedOnLanding || p.buffer === 0); // buffered press (0.15 s) may expire before landing on long flips
});

test('spike hit: kid loses a life and gets a shield; pro dies', () => {
  for (const mode of ['kid', 'pro']) {
    const s = createRun(mode, 3);
    s.world.spikes.push({ side: 'floor', x: s.d + PLAYER_X + 4, w: SPIKE_W });
    const ev = stepRun(s, DT);
    assert.ok(ev.some((e) => e.type === 'hit' && e.kind === 'spike'), mode);
    if (mode === 'kid') {
      assert.equal(s.lives, 2);
      assert.ok(s.invuln > 0 && s.alive);
      assert.ok(!stepRun(s, DT).some((e) => e.type === 'hit'), 'shielded');
    } else {
      assert.equal(s.alive, false);
      assert.ok(ev.some((e) => e.type === 'dead'));
    }
  }
});

test('falling into a gap costs a life (kid respawns on a ghost bridge)', () => {
  const s = createRun('kid', 5);
  s.world.floorGaps.push({ x0: s.d + PLAYER_X - 10, x1: s.d + PLAYER_X + 400 });
  let hitEv = null;
  for (let i = 0; i < 30 && !hitEv; i++) hitEv = stepRun(s, DT).find((e) => e.type === 'hit');
  assert.equal(hitEv?.kind, 'fall');
  assert.equal(s.lives, 2);
  assert.equal(s.y, FLOOR_Y - PS);
  for (let i = 0; i < 30; i++) assert.ok(!stepRun(s, DT).some((e) => e.type === 'hit'));
});

test('collecting a star adds to stars and score', () => {
  const s = createRun('kid', 9);
  s.world.stars.push({ x: s.d + PLAYER_X + PS / 2 + 4, y: FLOOR_Y - PS / 2, taken: false });
  const ev = stepRun(s, DT);
  assert.ok(ev.some((e) => e.type === 'star'));
  assert.equal(s.stars, 1);
  assert.ok(s.score >= STAR_POINTS);
});

test('a run with no input eventually ends in pro; distance grows', () => {
  const s = createRun('pro', 11);
  let t = 0;
  while (s.alive && t < 120) {
    stepRun(s, DT);
    t += DT;
  }
  assert.equal(s.alive, false);
  assert.ok(s.d > RUNWAY - PLAYER_X);
});

test('a simple bot that flips away from hazards survives a long kid run', () => {
  const s = createRun('kid', 21);
  for (let i = 0; i < 60 * 60 && s.alive; i++) {
    // Look ahead for the nearest static hazard on our side.
    const x = s.d + PLAYER_X;
    let want = null;
    for (let ax = x; ax < x + s.speed * 0.9; ax += 8) {
      const b = lanesBlockedAt(s.world, ax);
      if ((s.g === 1 && b.floor) || (s.g === -1 && b.ceil)) {
        want = 'toggle';
        break;
      }
    }
    stepRun(s, DT, want && s.grounded ? want : null);
  }
  assert.ok(s.lives >= 1 && s.d > 10000, `bot reached ${Math.round(s.d)} px with ${s.lives} lives`);
});

test('the run remembers what hit it, in plain words for the game-over screen', () => {
  const s = createRun('pro', 3);
  assert.equal(s.lastHit, null);
  s.d = RUNWAY + 200;
  s.world.spikes.push({ side: 'floor', x: s.d + PLAYER_X + 4, w: SPIKE_W });
  for (let i = 0; i < 5 && s.alive; i++) stepRun(s, DT);
  assert.equal(s.alive, false);
  assert.equal(s.lastHit, 'spike');
  assert.equal(causeText('spike'), 'A spike got you.');
  assert.equal(causeText('fall'), 'You fell through a hole.');
  assert.equal(causeText('mover'), 'A zapper got you.');
  assert.equal(causeText(null), 'Run over.');
});

test('palette swaps are rate-limited well under 3 flashes per second', () => {
  const gate = createSwapGate();
  // Mash flips 20 times a second for 3 seconds.
  let want = 0;
  const times = [];
  for (let i = 0; i < 180; i++) {
    if (i % 3 === 0) want = 1 - want;
    if (gate.step(DT, want)) times.push(i * DT);
  }
  for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= SWAP_GAP - 1e-9, 'gap between swaps');
  // A flash is a pair of opposing swaps (dark then light): at most ~1.5 flashes per second.
  assert.ok(times.length / 2 / 3 < 2, `${times.length} swaps in 3 s`);
  // A single flip swaps at once (no input lag on the palette when you are not mashing).
  const g2 = createSwapGate();
  assert.equal(g2.step(DT, 1), true);
  assert.equal(g2.shown, 1);
  g2.reset();
  assert.equal(g2.shown, 0);
});
