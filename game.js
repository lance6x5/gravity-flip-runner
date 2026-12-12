// Flipside: rendering, audio/visual effects and wiring to the Family Arcade kit.
// Pure rules live in ./logic.js; page chrome lives in ./shared/.
//
// The look is op-art: black and white with one signal red. Flipping gravity inverts the
// canvas palette with a 150 ms wipe that follows the runner. Safety rules for the pattern:
// at most one palette swap every 0.35 s (createSwapGate), field stripes are thin and faint,
// and Calm patterns (forced on with reduced motion) keeps the stripes still and never inverts.
import config from './arcade.config.js';
import { bootArcade } from './shared/arcade.js';
import { prefersReducedMotion } from './shared/fx.js';
import {
  H, CEIL_Y, FLOOR_Y, MID_Y, PS, PLAYER_X, SPIKE_H, STAR_R, PX_PER_METER,
  createRun, stepRun, moverY, createSwapGate, causeText, clamp
} from './logic.js';

const kit = bootArcade(config);
const { audio, fx, ui, scores, store } = kit;
const canvas = document.getElementById('game');
const stage = document.getElementById('stage');
const pad = document.getElementById('flip-pad');
const statusEl = document.getElementById('game-status');

const DISPLAY = '"Unbounded", "Onest", system-ui, sans-serif';
const UI_FONT = '"Onest", system-ui, -apple-system, "Segoe UI", sans-serif';
const WIPE = 0.15; // palette swap duration (s)

let state = 'ready'; // ready | playing | dying | over
let run = createRun(ui.mode, seed());
let queue = [];
let dyingT = 0;
let readyT = 0;
let banner = { text: '', t: 0, red: false };
let best = scores.getBest(ui.mode);
let bestAtStart = best;
let passedBest = false;
let bestDist = readBestDist(ui.mode);
let flipY = 1; // vertical mirror of the runner: 1 on the floor, -1 on the ceiling (animated)
let rot = 0; // tumble when knocked out
let squash = 0;
let bgT = 0;
let stripePhase = 0;
let ripples = [];
const gate = createSwapGate();
let wipe = null; // { t, up } while a palette swap is sweeping

// ------------------------------------------------------------------ colours

const T = { paper: '#f6f6f3', ink: '#0c0c0c', signal: '#d7140a', signalAlt: '#ff3b2f' };
function readTokens() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name, fb) => cs.getPropertyValue(name).trim() || fb;
  T.paper = v('--paper', T.paper);
  T.ink = v('--ink', T.ink);
  T.signal = v('--signal', T.signal);
  T.signalAlt = v('--signal-alt', T.signalAlt);
}
readTokens();
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', readTokens);

/** Palette 0: figure on ground as the page shows it. Palette 1: the flipped world. */
function palette(p) {
  return p === 0 ? { g: T.paper, f: T.ink, r: T.signal, rf: T.signalAlt } : { g: T.ink, f: T.paper, r: T.signalAlt, rf: T.signal };
}

// ------------------------------------------------------------------ calm patterns

let calm = ui.getOption('calm');
function refreshCalm() {
  ui.refreshOptions();
  calm = ui.getOption('calm');
  if (calm) {
    gate.reset(0);
    wipe = null;
    ripples = [];
  }
}
ui.onOptionChange(refreshCalm);
matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', refreshCalm);

// ------------------------------------------------------------------ setup

function seed() {
  return (Math.random() * 2 ** 32) >>> 0;
}

function readBestDist(mode) {
  const n = Number(store.get(`bestDist:${mode}`, '0'));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function say(text) {
  if (!statusEl) return;
  statusEl.textContent = '';
  setTimeout(() => (statusEl.textContent = text), 30);
}

const engine = kit.createEngine({
  canvas,
  container: document.getElementById('screen-sizer'),
  height: H,
  minAspect: 1,
  maxAspect: 2,
  update,
  render
});

// The whole stage takes input, so the phone pad under the game flips too.
const input = kit.createInput({
  element: stage,
  keys: { flip: ['Space', 'Enter'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'] },
  toLogical: engine.toLogical,
  isBlocked: () => ui.isBlocking() || ui.paused
});

let padTimer = 0;
pad?.addEventListener('pointerdown', () => {
  if (ui.isBlocking() || ui.paused) return;
  pad.classList.add('is-pressed');
  clearTimeout(padTimer);
  padTimer = setTimeout(() => pad.classList.remove('is-pressed'), 150);
});

function request(want) {
  if (state === 'ready') {
    start();
    return;
  }
  if (state !== 'playing') return;
  if (queue.length < 2) queue.push(want);
}
input.on('flip', () => request('toggle'));
input.on('up', () => request('up'));
input.on('down', () => request('down'));
input.on('pointerdown', () => request('toggle'));

function reset() {
  run = createRun(ui.mode, seed());
  queue = [];
  state = 'ready';
  readyT = 0;
  rot = 0;
  flipY = 1;
  banner.t = 0;
  best = scores.getBest(ui.mode);
  bestAtStart = best;
  passedBest = false;
  bestDist = readBestDist(ui.mode);
  ripples = [];
  gate.reset(0);
  wipe = null;
  fx.clear();
  input.clear();
  if (engine.paused) engine.resume();
}

function start() {
  if (state !== 'ready') reset();
  state = 'playing';
  audio.sfx.start();
  showBanner(ui.mode === 'pro' ? 'Pro Mode. Go!' : 'Go!');
  say(ui.mode === 'pro' ? 'Run started. Pro Mode, 1 life.' : 'Run started. Kid Mode, 3 lives.');
}

function showBanner(text, red = false) {
  banner = { text, t: 1.3, red };
}

function endRun() {
  state = 'dying';
  dyingT = 0.9;
}

function finish() {
  state = 'over';
  const result = scores.submit(run.score, ui.mode);
  best = result.best;
  if (run.d > bestDist) {
    bestDist = Math.round(run.d);
    store.set(`bestDist:${ui.mode}`, bestDist);
  }
  if (result.isNew) {
    audio.sfx.highScore();
    fx.burst(engine.view.width / 2, H / 2, { count: 48, colors: ['fig', 'red'], speed: 380, life: 1.2, gravity: 160, shape: 'square', size: 6 });
  } else audio.sfx.gameOver();
  const notes = [causeText(run.lastHit)];
  if (result.isNew && result.previous) notes.push(`You beat your old best of ${result.previous}.`);
  else if (result.isNew) notes.push('Your first best score in this mode.');
  else if (result.best !== null && result.best > run.score) notes.push(`${result.best - run.score} points short of your best.`);
  ui.showGameOver({
    score: run.score,
    best: result.best,
    isNew: result.isNew,
    notes,
    details: [
      ['Distance', `${Math.floor(run.d / PX_PER_METER)} m`],
      ['Stars', run.stars],
      ['Flips', run.flips]
    ],
    onPlayAgain: () => {
      reset();
      start();
    }
  });
}

ui.bind({
  canPause: () => state === 'playing',
  onPause: () => {
    engine.pause();
    input.clear();
    queue = [];
  },
  onResume: () => {
    engine.resume();
    showBanner('Go!');
  },
  onRestart: () => reset(),
  onModeChange: () => {
    ui.hideGameOver();
    reset();
  }
});

kit.expose({
  getState: () => ({ state, score: run.score, mode: ui.mode, lives: run.lives, distance: Math.round(run.d), stars: run.stars, best, palette: gate.shown, calm }),
  forceGameOver: () => {
    if (state === 'ready') start();
    if (state !== 'playing') return false;
    run.alive = false;
    finish();
    return true;
  }
});

// ------------------------------------------------------------------ update

function onEvents(events) {
  const py = run.y + PS / 2;
  for (const e of events) {
    if (e.type === 'flip') {
      audio.sfx.flip(e.up);
      if (!calm) ripples.push({ x: PLAYER_X + PS / 2, y: py, t: 0 });
    } else if (e.type === 'land') {
      squash = 1;
      const y = e.side === 'floor' ? FLOOR_Y : CEIL_Y;
      fx.burst(PLAYER_X + PS / 2, y, { count: 6, color: 'fig', speed: 110, life: 0.3, gravity: e.side === 'floor' ? 400 : -400, spread: Math.PI, angle: e.side === 'floor' ? -Math.PI / 2 : Math.PI / 2, size: 4, shape: 'square' });
    } else if (e.type === 'star') {
      const sx = e.x - run.d;
      audio.sfx.coin(1 + Math.min(e.streak, 10) * 0.06);
      fx.burst(sx, e.y, { count: 10, color: 'fig', speed: 180, life: 0.45, gravity: 0, size: 4, shape: 'square' });
      fx.floatText(sx, e.y - 20, e.streak >= 3 ? `+10 ×${e.streak}` : '+10', { color: 'fig', size: 18 });
    } else if (e.type === 'hit') {
      audio.sfx.hit();
      fx.shake(calm ? 3 : 9, 0.3);
      fx.burst(PLAYER_X + PS / 2, py, { count: 22, colors: ['red', 'fig'], speed: 280, life: 0.6, gravity: 0, size: 5, shape: 'square' });
      if (e.lives > 0) {
        const msg = e.lives === 1 ? 'Last life!' : `${e.lives} lives left`;
        showBanner(msg, true);
        say(`Hit. ${msg}`);
      }
    } else if (e.type === 'dead') {
      endRun();
    } else if (e.type === 'speedup') {
      audio.sfx.levelUp();
      showBanner('Speed up!');
      say('Speed up.');
    }
  }
}

function speedNorm() {
  return clamp((run.speed - 200) / 400, 0, 1);
}

/** Stripe period in px: the faster you run, the tighter the stripes. */
function stripePeriod() {
  return 56 - 34 * speedNorm();
}

function update(dt) {
  bgT += dt;
  fx.update(dt);
  if (banner.t > 0) banner.t -= dt;
  squash = Math.max(0, squash - dt * 5);
  flipY += (run.g - flipY) * Math.min(1, dt * 16);
  for (const r of ripples) r.t += dt;
  ripples = ripples.filter((r) => r.t < 0.35);

  // Palette: follow gravity, rate-limited by the swap gate.
  const want = !calm && (state === 'playing' || state === 'dying') && run.g === -1 ? 1 : 0;
  if (gate.step(dt, want)) wipe = { t: 0, up: gate.shown === 1 };
  if (wipe) {
    wipe.t += dt;
    if (wipe.t >= WIPE) wipe = null;
  }

  if (state === 'ready') {
    readyT += dt; // the field stays still behind the title rings (no moving moire)
    return;
  }
  if (state === 'playing') {
    const w = queue.shift() || null;
    onEvents(stepRun(run, dt, w, engine.view.width + 400));
    if (!calm) stripePhase += (run.speed * 0.35 * dt) / stripePeriod();
    if (!passedBest && bestAtStart && run.score > bestAtStart) {
      passedBest = true;
      audio.sfx.levelUp();
      showBanner('New best!', true);
      say('New best score!');
    }
  } else if (state === 'dying') {
    run.vy += run.g * 1800 * dt;
    run.y += run.vy * dt;
    rot += dt * 9;
    dyingT -= dt;
    if (dyingT <= 0) finish();
  }
}

// ------------------------------------------------------------------ render helpers

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function starPath(ctx, x, y, r, a) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.46 : r;
    const ang = a + (i * Math.PI) / 5 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
  }
  ctx.closePath();
}

// ------------------------------------------------------------------ world layers

function drawField(ctx, W, P) {
  rect(ctx, -20, -20, W + 40, H + 40, P.g); // oversized so screen shake never shows an edge
  // Thin, faint vertical stripes: their frequency is the speedometer.
  const period = stripePeriod();
  const frac = stripePhase - Math.floor(stripePhase);
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = P.f;
  for (let x = -frac * period; x < W; x += period) ctx.fillRect(Math.round(x), CEIL_Y, 2, FLOOR_Y - CEIL_Y);
  ctx.globalAlpha = 1;
}

function drawReadyBackdrop(ctx, W, P) {
  // Still concentric rings behind the title: the hypnotic beat, without motion.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, CEIL_Y, W, FLOOR_Y - CEIL_Y);
  ctx.clip();
  ctx.strokeStyle = P.f;
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 2;
  const cx = W / 2;
  const cy = MID_Y - 10;
  for (let r = 18; r < W; r += 16) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function slabSegments(gaps, cam, W) {
  let x = cam - 10;
  const end = cam + W + 10;
  const segs = [];
  for (const gp of gaps) {
    if (gp.x1 < x) continue;
    if (gp.x0 > end) break;
    if (gp.x0 > x) segs.push([x, gp.x0]);
    x = Math.max(x, gp.x1);
  }
  if (x < end) segs.push([x, end]);
  return segs;
}

function drawSlabs(ctx, W, cam, P) {
  const ghost = run.invuln > 0;
  const slab = (y0, y1, edgeY, gaps, railY) => {
    for (const [a, b] of slabSegments(gaps, cam, W)) {
      const sx = a - cam;
      const w = b - a;
      rect(ctx, sx, y0, w, y1 - y0, P.f);
      if (!calm) {
        // Checker rail along the running edge, locked to the world.
        ctx.save();
        ctx.beginPath();
        ctx.rect(sx, railY, w, 8);
        ctx.clip();
        ctx.fillStyle = P.g;
        for (let wx = Math.floor(a / 32) * 32; wx < b; wx += 32) ctx.fillRect(wx - cam, railY, 16, 8);
        ctx.restore();
      }
    }
    const end = cam + W + 10;
    for (const gp of gaps) {
      if (gp.x1 < cam - 10 || gp.x0 > end) continue;
      const sx = gp.x0 - cam;
      const w = gp.x1 - gp.x0;
      // A hole: red hatching between red posts.
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, y0, w, y1 - y0);
      ctx.clip();
      ctx.strokeStyle = P.r;
      ctx.lineWidth = 3;
      for (let hx = sx - (y1 - y0); hx < sx + w; hx += 12) {
        ctx.beginPath();
        ctx.moveTo(hx, y1);
        ctx.lineTo(hx + (y1 - y0), y0);
        ctx.stroke();
      }
      ctx.restore();
      rect(ctx, sx - 4, y0, 4, y1 - y0, P.r);
      rect(ctx, sx + w, y0, 4, y1 - y0, P.r);
      if (ghost) {
        ctx.save();
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = P.f;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(sx, edgeY);
        ctx.lineTo(sx + w, edgeY);
        ctx.stroke();
        ctx.restore();
      }
    }
  };
  slab(-20, CEIL_Y, CEIL_Y, run.world.ceilGaps, CEIL_Y - 14);
  slab(FLOOR_Y, H + 20, FLOOR_Y, run.world.floorGaps, FLOOR_Y + 6);
}

function drawBestLine(ctx, W, cam, P) {
  if (!bestDist || state === 'over') return;
  const sx = bestDist + PLAYER_X + PS - cam;
  if (sx < -20 || sx > W + 20) return;
  const sq = 8;
  for (let y = CEIL_Y, i = 0; y < FLOOR_Y; y += sq, i++) {
    rect(ctx, sx, y, sq, Math.min(sq, FLOOR_Y - y), i % 2 ? P.g : P.f);
    rect(ctx, sx + sq, y, sq, Math.min(sq, FLOOR_Y - y), i % 2 ? P.f : P.g);
  }
  ctx.strokeStyle = P.f;
  ctx.lineWidth = 2;
  ctx.strokeRect(sx, CEIL_Y, sq * 2, FLOOR_Y - CEIL_Y);
  // Flag label hanging under the ceiling.
  ctx.font = `700 13px ${UI_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const label = 'FARTHEST';
  const lw = ctx.measureText(label).width + 12;
  rect(ctx, sx + sq * 2, CEIL_Y + 6, lw, 22, P.f);
  ctx.fillStyle = P.g;
  ctx.fillText(label, sx + sq * 2 + 6, CEIL_Y + 17.5);
}

function drawHazards(ctx, W, cam, P) {
  for (const s of run.world.spikes) {
    const sx = s.x - cam;
    if (sx > W + 40 || sx + s.w < -40) continue;
    const base = s.side === 'floor' ? FLOOR_Y : CEIL_Y;
    const dir = s.side === 'floor' ? -1 : 1;
    // Concentric triangles: red, ground, red.
    const tri = (inset, h, color) => {
      ctx.beginPath();
      ctx.moveTo(sx + inset, base);
      ctx.lineTo(sx + s.w / 2, base + dir * h);
      ctx.lineTo(sx + s.w - inset, base);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };
    tri(1, SPIKE_H, P.r);
    tri(7, SPIKE_H - 11, P.g);
    tri(10.5, SPIKE_H - 17, P.r);
  }
  for (const m of run.world.movers) {
    const sx = m.x - cam;
    if (sx > W + 40 || sx < -40) continue;
    const y = moverY(m, run.t);
    ctx.save();
    ctx.strokeStyle = P.f;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(sx, CEIL_Y);
    ctx.lineTo(sx, FLOOR_Y);
    ctx.stroke();
    ctx.restore();
    // Zapper: a red bullseye.
    for (const [k, color] of [[1, P.r], [0.7, P.g], [0.42, P.r], [0.16, P.g]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sx, y, m.r * k, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawStars(ctx, W, cam, P) {
  const spin = calm ? 0 : bgT * 1.2;
  for (const s of run.world.stars) {
    if (s.taken) continue;
    const sx = s.x - cam;
    if (sx > W + 30 || sx < -30) continue;
    const a = spin + s.x * 0.01;
    ctx.fillStyle = P.f;
    starPath(ctx, sx, s.y, STAR_R + 3, a);
    ctx.fill();
    ctx.fillStyle = P.g;
    starPath(ctx, sx, s.y, (STAR_R + 3) * 0.6, a);
    ctx.fill();
    ctx.fillStyle = P.f;
    starPath(ctx, sx, s.y, (STAR_R + 3) * 0.28, a);
    ctx.fill();
  }
}

function drawRipples(ctx, P) {
  ctx.save();
  ctx.strokeStyle = P.f;
  ctx.lineWidth = 3;
  for (const r of ripples) {
    const k = r.t / 0.35;
    ctx.globalAlpha = 1 - k;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(r.x, r.y, 22 + k * 120 + i * 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPlayer(ctx, P) {
  const x = PLAYER_X;
  const bob = state === 'ready' && !calm ? Math.abs(Math.sin(readyT * 4)) * 6 : 0;
  const y = state === 'ready' ? FLOOR_Y - PS - bob : run.y;
  const cx = x + PS / 2;
  const cy = y + PS / 2;
  if (run.invuln > 0) {
    // Shield: two concentric square outlines.
    ctx.save();
    ctx.strokeStyle = P.f;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = calm ? 0.8 : 0.6 + 0.3 * Math.sin(bgT * 4);
    ctx.strokeRect(cx - PS * 0.8, cy - PS * 0.8, PS * 1.6, PS * 1.6);
    ctx.strokeRect(cx - PS, cy - PS, PS * 2, PS * 2);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  const sq = squash * 0.18;
  ctx.scale(1 + sq, (1 - sq) * (flipY < 0 ? -1 : 1) * Math.max(0.35, Math.abs(flipY)));
  rect(ctx, -PS / 2, -PS / 2, PS, PS, P.f);
  // "Up" stripe, visor and eyes.
  rect(ctx, -PS / 2 + 4, -PS / 2 + 4, PS - 8, 3, P.g);
  rect(ctx, -PS / 2 + 6, -5, PS - 9, 13, P.g);
  const blink = Math.sin(bgT * 1.3) > 0.985 ? 0.3 : 1;
  rect(ctx, 3, -2, 4, 7 * blink, P.f);
  rect(ctx, 10, -2, 4, 7 * blink, P.f);
  ctx.restore();
}

function drawHud(ctx, W, P) {
  // HUD plates sit on the ceiling slab, so holes in the ceiling never swallow them.
  ctx.textBaseline = 'middle';
  ctx.font = `800 28px ${DISPLAY}`;
  ctx.textAlign = 'left';
  const scoreText = String(run.score);
  const sw = Math.max(ctx.measureText(scoreText).width, 60);
  const lives = run.cfg.lives;
  const leftW = Math.max(sw + 32, 40 + 36 + lives * 18 + 8);
  rect(ctx, 0, 0, leftW, CEIL_Y, P.f);
  ctx.fillStyle = P.g;
  ctx.fillText(scoreText, 14, 24);
  // stars
  ctx.fillStyle = P.g;
  starPath(ctx, 22, 52, 8, 0);
  ctx.fill();
  ctx.font = `700 15px ${UI_FONT}`;
  ctx.fillText(String(run.stars), 35, 53);
  // lives: filled squares left, outlines lost
  for (let i = 0; i < lives; i++) {
    const hx = 68 + i * 18;
    if (i < run.lives) rect(ctx, hx, 46, 12, 12, P.g);
    else {
      ctx.strokeStyle = P.g;
      ctx.lineWidth = 2;
      ctx.strokeRect(hx + 1, 47, 10, 10);
    }
  }
  // right plate: mode + best, distance
  const beat = passedBest;
  const modeLabel = ui.mode === 'pro' ? 'PRO' : 'KID';
  const bestLabel = beat ? `${modeLabel} · NEW BEST` : `${modeLabel} · BEST ${best ?? 0}`;
  ctx.font = `700 14px ${UI_FONT}`;
  const bw = ctx.measureText(bestLabel).width;
  ctx.font = `800 20px ${DISPLAY}`;
  const distText = `${Math.floor(run.d / PX_PER_METER)} m`;
  const dw = ctx.measureText(distText).width;
  const rightW = Math.max(bw, dw) + 28;
  rect(ctx, W - rightW, 0, rightW, CEIL_Y, P.f);
  ctx.textAlign = 'right';
  ctx.font = `700 14px ${UI_FONT}`;
  ctx.fillStyle = beat ? P.rf : P.g;
  ctx.fillText(bestLabel, W - 14, 22);
  ctx.font = `800 20px ${DISPLAY}`;
  ctx.fillStyle = P.g;
  ctx.fillText(distText, W - 14, 49);
}

function plate(ctx, cx, cy, w, h, P) {
  rect(ctx, cx - w / 2, cy - h / 2, w, h, P.g);
  ctx.strokeStyle = P.f;
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
}

function drawReady(ctx, W, P) {
  const narrow = W < 640;
  const cx = W / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${narrow ? 40 : 54}px ${DISPLAY}`;
  const title = config.brand;
  const tw = ctx.measureText(title).width;
  const prompt = narrow ? 'Tap or press Space to start' : 'Tap, click or press Space to start';
  ctx.font = `700 ${narrow ? 17 : 19}px ${UI_FONT}`;
  const pw = ctx.measureText(prompt).width;
  const w = Math.min(W - 32, Math.max(tw, pw) + 56);
  const top = MID_Y - (narrow ? 86 : 96);
  const h = narrow ? 158 : 178;
  plate(ctx, cx, top + h / 2, w, h, P);
  ctx.fillStyle = P.f;
  ctx.font = `800 ${narrow ? 40 : 54}px ${DISPLAY}`;
  ctx.fillText(title, cx, top + (narrow ? 44 : 50));
  ctx.font = `700 ${narrow ? 17 : 19}px ${UI_FONT}`;
  ctx.fillText(prompt, cx, top + (narrow ? 94 : 108));
  ctx.font = `400 ${narrow ? 15 : 16}px ${UI_FONT}`;
  const sub = ui.mode === 'pro' ? 'Pro Mode · 1 life' : 'Kid Mode · 3 lives';
  ctx.fillText(best ? `${sub} · best ${best}` : sub, cx, top + (narrow ? 124 : 142));
}

function drawBanner(ctx, W, P) {
  ctx.globalAlpha = Math.min(1, banner.t * 3);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 26px ${DISPLAY}`;
  const w = ctx.measureText(banner.text).width + 40;
  const y = CEIL_Y + 48;
  plate(ctx, W / 2, y, w, 48, P);
  ctx.fillStyle = banner.red ? P.r : P.f;
  ctx.fillText(banner.text, W / 2, y + 1);
  ctx.globalAlpha = 1;
}

function drawScene(ctx, W, p) {
  const P = palette(p);
  const cam = run.d;
  const o = fx.shakeOffset();
  ctx.save();
  ctx.translate(o.x, o.y);
  drawField(ctx, W, P);
  if (state === 'ready') drawReadyBackdrop(ctx, W, P);
  drawSlabs(ctx, W, cam, P);
  drawStars(ctx, W, cam, P);
  drawHazards(ctx, W, cam, P);
  drawBestLine(ctx, W, cam, P);
  drawRipples(ctx, P);
  drawPlayer(ctx, P);
  fx.draw(ctx, (c) => (c === 'fig' ? P.f : c === 'red' ? P.r : c === 'ground' ? P.g : c));
  ctx.restore();
  drawHud(ctx, W, P);
  if (state === 'ready') drawReady(ctx, W, P);
  else if (banner.t > 0) drawBanner(ctx, W, P);
}

function render(ctx, view) {
  const W = view.width;
  if (!wipe) {
    drawScene(ctx, W, gate.shown);
    return;
  }
  // Mid-swap: the old palette underneath, the new one sweeping in behind the runner.
  const k = 1 - Math.pow(1 - Math.min(1, wipe.t / WIPE), 3);
  drawScene(ctx, W, 1 - gate.shown);
  ctx.save();
  ctx.beginPath();
  if (wipe.up) ctx.rect(0, H * (1 - k), W, H * k + 1);
  else ctx.rect(0, 0, W, H * k);
  ctx.clip();
  drawScene(ctx, W, gate.shown);
  ctx.restore();
}

if (prefersReducedMotion()) refreshCalm();
engine.start();
