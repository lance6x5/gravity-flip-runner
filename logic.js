// Flipside: pure game logic (no DOM). World generation, physics, collisions and scoring.
// Everything here runs in plain Node for tests (tests/logic.test.mjs).

export const H = 480; // logical height
export const CEIL_Y = 70; // ceiling surface (bottom edge of the ceiling slab)
export const FLOOR_Y = 410; // floor surface (top edge of the floor slab)
export const MID_Y = (CEIL_Y + FLOOR_Y) / 2;
export const PS = 34; // player box size
export const PLAYER_X = 140; // player's screen x
export const GRAV = 2600; // px/s^2 toward the current "down"
export const VMAX = 1100;
export const FLIP_KICK = 140; // initial speed after a flip
export const FLIP_TIME = Math.sqrt((2 * (FLOOR_Y - CEIL_Y - PS)) / GRAV); // ~0.49 s to cross
export const SPIKE_W = 28;
export const SPIKE_H = 24;
export const STAR_R = 11;
export const MOVER_R = 16;
export const PX_PER_METER = 40;
export const STAR_POINTS = 10;
export const COYOTE = 0.08;
export const BUFFER = 0.15;
export const RUNWAY = 900; // hazard-free start

export const MODES = {
  kid: {
    speed0: 220, speedMax: 320, rampEvery: 0, rampStep: 0,
    lives: 3, grace: 2.2, spacing: 1.6, react: 0.9,
    movers: false, airFlips: 1, gapMin: 70, gapMax: 120, spikeMax: 2
  },
  pro: {
    speed0: 320, speedMax: 600, rampEvery: 3200, rampStep: 35,
    lives: 1, grace: 1.0, spacing: 1.0, react: 0.45,
    movers: true, airFlips: 0, gapMin: 100, gapMax: 210, spikeMax: 4
  }
};

/** Seeded PRNG (mulberry32) so runs are reproducible in tests. */
export function createRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Scroll speed (px/s) at a distance. Kid: gentle smooth ramp. Pro: stepped speed ramps. */
export function speedFor(cfg, d) {
  if (cfg.rampEvery) return Math.min(cfg.speedMax, cfg.speed0 + cfg.rampStep * Math.floor(Math.max(0, d) / cfg.rampEvery));
  return cfg.speed0 + (cfg.speedMax - cfg.speed0) * clamp(d / 30000, 0, 1);
}

/** Ramp level (0, 1, 2, ...) for Pro speed-ups. */
export function rampLevel(cfg, d) {
  if (!cfg.rampEvery) return 0;
  const maxLevel = Math.ceil((cfg.speedMax - cfg.speed0) / cfg.rampStep);
  return Math.min(maxLevel, Math.floor(Math.max(0, d) / cfg.rampEvery));
}

export function scoreFor(d, stars) {
  return Math.floor(Math.max(0, d) / PX_PER_METER) + stars * STAR_POINTS;
}

/** Minimum clear distance after a hazard so the player can always switch sides in time. */
export function minClear(cfg, speed) {
  return speed * (FLIP_TIME + cfg.react) * cfg.spacing + PS;
}

/** Does any gap fully cover the span [x0, x1]? (Partial overlap still supports the player.) */
export function gapCovers(gaps, x0, x1) {
  for (const g of gaps) if (g.x0 <= x0 && g.x1 >= x1) return true;
  return false;
}

export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function circleRectOverlap(cx, cy, r, rect) {
  const nx = clamp(cx, rect.x, rect.x + rect.w);
  const ny = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

/** Forgiving spike hitbox (smaller than the drawn triangle). */
export function spikeBox(s) {
  const inset = 6;
  return s.side === 'floor'
    ? { x: s.x + inset, y: FLOOR_Y - SPIKE_H + 8, w: s.w - inset * 2, h: SPIKE_H - 8 }
    : { x: s.x + inset, y: CEIL_Y, w: s.w - inset * 2, h: SPIKE_H - 8 };
}

export function moverY(m, t) {
  const amp = (FLOOR_Y - CEIL_Y) / 2 - MOVER_R;
  return MID_Y + amp * Math.sin(m.phase + (t * Math.PI * 2) / m.period);
}

export const laneY = (side) => (side === 'floor' ? FLOOR_Y - PS / 2 : CEIL_Y + PS / 2);
const other = (side) => (side === 'floor' ? 'ceil' : 'floor');

// ---------------------------------------------------------------- world generation

export function createWorld(cfg, seed = 1) {
  return { cfg, rng: createRng(seed), genX: RUNWAY, floorGaps: [], ceilGaps: [], spikes: [], movers: [], stars: [], chunks: 0 };
}

function addStarLine(w, x0, x1, side, max = 5) {
  const n = clamp(Math.floor((x1 - x0) / 46), 1, max);
  const step = (x1 - x0) / n;
  for (let i = 0; i < n; i++) w.stars.push({ x: x0 + step * (i + 0.5), y: laneY(side), taken: false });
}

/** Append one random chunk at w.genX. `speed` is the scroll speed expected when the player gets there. */
export function generateChunk(w, speed) {
  const { cfg, rng } = w;
  const diff = clamp(w.genX / 24000, 0, 1);
  const clear = minClear(cfg, speed);
  const side = rng() < 0.5 ? 'floor' : 'ceil';
  const r = rng();
  const x = w.genX;
  w.chunks++;
  let kind;
  if (cfg.movers && diff > 0.12 && r < 0.16) kind = 'mover';
  else if (r < 0.42) kind = 'spikes';
  else if (r < 0.72) kind = 'gap';
  else if (r < 0.86) kind = 'arc';
  else kind = 'rest';

  if (kind === 'spikes') {
    const maxN = Math.max(1, Math.round(1 + (cfg.spikeMax - 1) * Math.min(1, diff * 1.5 + rng() * 0.5)));
    const n = 1 + Math.floor(rng() * maxN);
    for (let i = 0; i < n; i++) w.spikes.push({ side, x: x + i * SPIKE_W, w: SPIKE_W });
    const end = x + n * SPIKE_W;
    if (rng() < 0.7) addStarLine(w, x - 20, end + 20, other(side), 4);
    w.genX = end + clear;
  } else if (kind === 'gap') {
    const width = Math.round(cfg.gapMin + (cfg.gapMax - cfg.gapMin) * clamp(diff + rng() * 0.4, 0, 1));
    (side === 'floor' ? w.floorGaps : w.ceilGaps).push({ x0: x, x1: x + width });
    if (rng() < 0.6) addStarLine(w, x, x + width, other(side), 4);
    w.genX = x + width + clear;
  } else if (kind === 'mover') {
    const period = 1.7 + rng() * 0.8;
    w.movers.push({ x: x + MOVER_R, r: MOVER_R, period, phase: rng() * Math.PI * 2 });
    w.genX = x + MOVER_R * 2 + clear;
  } else if (kind === 'arc') {
    // A sweep of stars from one lane to the other: collect them by flipping mid-run.
    const len = Math.max(220, clear);
    const n = 6;
    const from = laneY(side);
    const to = laneY(other(side));
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const e = t * t * (3 - 2 * t);
      w.stars.push({ x: x + len * t, y: from + (to - from) * e, taken: false });
    }
    w.genX = x + len + clear * 0.5;
  } else {
    const len = clear * 0.6;
    if (rng() < 0.5) addStarLine(w, x, x + len, side, 5);
    w.genX = x + len;
  }
  return kind;
}

/** Generate until genX reaches `untilX`. */
export function generateUntil(w, untilX, speed) {
  let guard = 0;
  while (w.genX < untilX && guard++ < 200) generateChunk(w, speed);
}

/** Drop items fully behind `x`. */
export function pruneWorld(w, x) {
  const keep = (arr, end) => {
    let i = 0;
    while (i < arr.length && end(arr[i]) < x) i++;
    if (i) arr.splice(0, i);
  };
  keep(w.floorGaps, (g) => g.x1);
  keep(w.ceilGaps, (g) => g.x1);
  keep(w.spikes, (s) => s.x + s.w);
  keep(w.movers, (m) => m.x + m.r);
  w.stars = w.stars.filter((s) => s.x + STAR_R >= x && !s.taken);
}

/** Static lane blocking at x (gaps + spikes; movers are time-based). For solvability checks. */
export function lanesBlockedAt(w, x) {
  const inGap = (gaps) => gaps.some((g) => g.x0 <= x && g.x1 >= x);
  const spike = (side) => w.spikes.some((s) => s.side === side && s.x <= x && s.x + s.w >= x);
  return { floor: inGap(w.floorGaps) || spike('floor'), ceil: inGap(w.ceilGaps) || spike('ceil') };
}

// ---------------------------------------------------------------- run simulation

export function createRun(mode = 'kid', seed = Date.now() >>> 0) {
  const cfg = MODES[mode] || MODES.kid;
  const world = createWorld(cfg, seed);
  return {
    mode, cfg, world,
    t: 0, d: 0, speed: cfg.speed0, ramp: 0,
    y: FLOOR_Y - PS, vy: 0, g: 1, grounded: true, coyote: 0, buffer: 0, bufferDir: null,
    airFlips: cfg.airFlips, lives: cfg.lives, invuln: 0,
    stars: 0, streak: 0, streakT: 0, alive: true, score: 0, flips: 0, lastHit: null
  };
}

export const playerBox = (s) => ({ x: s.d + PLAYER_X, y: s.y, w: PS, h: PS });

function supported(s, side) {
  if (s.invuln > 0) return true; // ghost bridges during the grace period
  const x = s.d + PLAYER_X;
  return !gapCovers(side === 'floor' ? s.world.floorGaps : s.world.ceilGaps, x + 6, x + PS - 6);
}

/** Wants: 'toggle' | 'up' (to ceiling) | 'down' (to floor). Returns true if a flip happened. */
function tryFlip(s, want, events) {
  if (want === 'up' && s.g === -1) return false;
  if (want === 'down' && s.g === 1) return false;
  const onSurface = s.grounded || s.coyote > 0;
  if (!onSurface && s.airFlips <= 0) {
    s.buffer = BUFFER;
    s.bufferDir = want;
    return false;
  }
  if (!onSurface) s.airFlips--;
  s.g = -s.g;
  s.vy = s.g * FLIP_KICK;
  s.grounded = false;
  s.coyote = 0;
  s.buffer = 0;
  s.flips++;
  events.push({ type: 'flip', up: s.g === -1, air: !onSurface });
  return true;
}

function hit(s, kind, events) {
  s.lives--;
  s.lastHit = kind;
  s.streak = 0;
  events.push({ type: 'hit', kind, lives: s.lives });
  if (s.lives <= 0) {
    s.alive = false;
    events.push({ type: 'dead', kind });
    return;
  }
  s.invuln = s.cfg.grace;
  if (kind === 'fall') {
    s.y = s.g === 1 ? FLOOR_Y - PS : CEIL_Y;
    s.vy = 0;
    s.grounded = true;
  }
}

/**
 * Advance one fixed step.
 * @param {ReturnType<typeof createRun>} s
 * @param {number} dt
 * @param {null|'toggle'|'up'|'down'} want flip request this step
 * @param {number} [ahead] how far ahead of the camera to generate
 * @returns {Array<{type: string}>} events for audio/visual effects
 */
export function stepRun(s, dt, want = null, ahead = 1600) {
  const events = [];
  if (!s.alive) return events;
  s.t += dt;
  s.speed = speedFor(s.cfg, s.d);
  s.d += s.speed * dt;
  const lvl = rampLevel(s.cfg, s.d);
  if (lvl > s.ramp) {
    s.ramp = lvl;
    events.push({ type: 'speedup', level: lvl });
  }
  generateUntil(s.world, s.d + ahead, speedFor(s.cfg, s.d + ahead));

  if (want) tryFlip(s, want, events);

  // Physics
  s.vy = clamp(s.vy + s.g * GRAV * dt, -VMAX, VMAX);
  s.y += s.vy * dt;
  const wasGrounded = s.grounded;
  const side = s.g === 1 ? 'floor' : 'ceil';
  const atSurface = s.g === 1 ? s.y >= FLOOR_Y - PS : s.y <= CEIL_Y;
  if (atSurface && supported(s, side)) {
    s.y = s.g === 1 ? FLOOR_Y - PS : CEIL_Y;
    s.vy = 0;
    if (!s.grounded) events.push({ type: 'land', side });
    s.grounded = true;
    s.airFlips = s.cfg.airFlips;
    if (s.buffer > 0) tryFlip(s, s.bufferDir || 'toggle', events);
  } else {
    s.grounded = false;
    if (wasGrounded && !s.grounded) s.coyote = COYOTE;
    const sunk = s.g === 1 ? s.y > FLOOR_Y - PS / 2 : s.y < CEIL_Y - PS / 2;
    if (sunk) hit(s, 'fall', events);
  }
  s.coyote = Math.max(0, s.coyote - dt);
  s.buffer = Math.max(0, s.buffer - dt);
  s.invuln = Math.max(0, s.invuln - dt);
  s.streakT = Math.max(0, s.streakT - dt);
  if (s.streakT === 0) s.streak = 0;

  // Hazards
  if (s.alive && s.invuln <= 0) {
    const box = playerBox(s);
    const inner = { x: box.x + 3, y: box.y + 3, w: box.w - 6, h: box.h - 6 };
    let hitKind = null;
    for (const sp of s.world.spikes) {
      if (sp.x > inner.x + inner.w) break;
      if (rectsOverlap(inner, spikeBox(sp))) {
        hitKind = 'spike';
        break;
      }
    }
    if (!hitKind) {
      for (const m of s.world.movers) {
        if (Math.abs(m.x - (box.x + PS / 2)) > 80) continue;
        if (circleRectOverlap(m.x, moverY(m, s.t), m.r - 2, inner)) {
          hitKind = 'mover';
          break;
        }
      }
    }
    if (hitKind) hit(s, hitKind, events);
  }

  // Stars
  if (s.alive) {
    const box = playerBox(s);
    for (const st of s.world.stars) {
      if (st.taken) continue;
      if (st.x - STAR_R > box.x + box.w + 6 || st.x + STAR_R < box.x - 6) continue;
      if (circleRectOverlap(st.x, st.y, STAR_R + 6, box)) {
        st.taken = true;
        s.stars++;
        s.streak++;
        s.streakT = 1.2;
        events.push({ type: 'star', x: st.x, y: st.y, streak: s.streak });
      }
    }
  }

  s.score = scoreFor(s.d, s.stars);
  pruneWorld(s.world, s.d - 200);
  return events;
}

// ---------------------------------------------------------------- palette flash gate

/** Shortest gap between two full-field palette swaps: keeps flashes well under 3 per second. */
export const SWAP_GAP = 0.35;

/**
 * Rate-limits the gravity palette swap. `want` is the palette the gravity asks for (0 or 1);
 * the shown palette changes only when SWAP_GAP seconds have passed since the last change,
 * so even frantic flipping never produces more than one swap every 0.35 s (< 1.5 flashes/s).
 * Pure, so it can be unit-tested; call step(dt, want) every tick.
 */
export function createSwapGate(gap = SWAP_GAP) {
  const g = { shown: 0, since: gap, swaps: 0 };
  g.step = (dt, want) => {
    g.since += dt;
    if (want !== g.shown && g.since >= gap) {
      g.shown = want;
      g.since = 0;
      g.swaps++;
      return true;
    }
    return false;
  };
  g.reset = (to = 0) => {
    g.shown = to;
    g.since = gap;
  };
  return g;
}

/** Plain-language cause for the game-over screen. */
export function causeText(kind) {
  if (kind === 'spike') return 'A spike got you.';
  if (kind === 'fall') return 'You fell through a hole.';
  if (kind === 'mover') return 'A zapper got you.';
  return 'Run over.';
}
