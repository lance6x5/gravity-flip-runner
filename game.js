// Flipside: rendering, audio/visual effects and wiring to the Family Arcade kit.
// Pure rules live in ./logic.js; page chrome lives in ./shared/.
import config from './arcade.config.js';
import { bootArcade } from './shared/arcade.js';
import {
  H, CEIL_Y, FLOOR_Y, MID_Y, PS, PLAYER_X, SPIKE_H, STAR_R,
  createRun, stepRun, moverY
} from './logic.js';

const kit = bootArcade(config);
const { audio, fx, ui, scores } = kit;
const C = config.theme;
const canvas = document.getElementById('game');

let state = 'ready'; // ready | playing | dying | over
let run = createRun(ui.mode, seed());
let queue = [];
let dyingT = 0;
let readyT = 0;
let banner = { text: '', t: 0 };
let best = scores.getBest(ui.mode);
let flipY = 1; // vertical mirror of the runner: 1 on the floor, -1 on the ceiling (animated)
let rot = 0; // tumble when knocked out
let squash = 0;
let trailT = 0;
let bgT = 0;
let lastResult = null;

function seed() {
  return (Math.random() * 2 ** 32) >>> 0;
}

const engine = kit.createEngine({
  canvas,
  container: document.getElementById('stage'),
  height: H,
  minAspect: 1,
  maxAspect: 2,
  update,
  render
});

const input = kit.createInput({
  element: canvas,
  keys: { flip: ['Space', 'Enter'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'] },
  toLogical: engine.toLogical,
  isBlocked: () => ui.isBlocking() || ui.paused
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
  fx.clear();
  input.clear();
  if (engine.paused) engine.resume();
}

function start() {
  if (state !== 'ready') reset();
  state = 'playing';
  audio.sfx.start();
  showBanner(ui.mode === 'pro' ? 'Pro Mode — go!' : 'Go!');
}

function showBanner(text) {
  banner = { text, t: 1.4 };
}

function endRun() {
  state = 'dying';
  dyingT = 0.9;
}

function finish() {
  state = 'over';
  const result = scores.submit(run.score, ui.mode);
  best = result.best;
  lastResult = result;
  if (result.isNew) {
    audio.sfx.highScore();
    fx.burst(engine.view.width / 2, H / 2, { count: 60, colors: [C.accent, C.accent2, C.accent3], speed: 420, life: 1.4, gravity: 200 });
  } else audio.sfx.gameOver();
  ui.showGameOver({
    score: run.score,
    best: result.best,
    isNew: result.isNew,
    details: [
      ['Distance', `${Math.floor(run.d / 40)} m`],
      ['Stars', run.stars]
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
  getState: () => ({ state, score: run.score, mode: ui.mode, lives: run.lives, distance: Math.round(run.d), stars: run.stars, best }),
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
      fx.burst(PLAYER_X + PS / 2, py, { count: 10, color: e.air ? C.accent3 : C.accent2, speed: 160, life: 0.4, gravity: 0, size: 4 });
    } else if (e.type === 'land') {
      squash = 1;
      const y = e.side === 'floor' ? FLOOR_Y : CEIL_Y;
      fx.burst(PLAYER_X + PS / 2, y, { count: 8, color: e.side === 'floor' ? C.accent2 : C.accent, speed: 120, life: 0.35, gravity: e.side === 'floor' ? 400 : -400, spread: Math.PI, angle: e.side === 'floor' ? -Math.PI / 2 : Math.PI / 2, size: 3, shape: 'square' });
    } else if (e.type === 'star') {
      const sx = e.x - run.d;
      audio.sfx.coin(1 + Math.min(e.streak, 10) * 0.06);
      fx.burst(sx, e.y, { count: 14, colors: [C.accent3, '#fff4b8'], speed: 200, life: 0.5, gravity: 0, size: 4 });
      fx.floatText(sx, e.y - 18, e.streak >= 3 ? `+10 ×${e.streak}` : '+10', { color: C.accent3, size: 18 });
    } else if (e.type === 'hit') {
      audio.sfx.hit();
      fx.shake(10, 0.35);
      fx.burst(PLAYER_X + PS / 2, py, { count: 26, colors: [C.accent, C.danger, '#ffffff'], speed: 300, life: 0.7, gravity: 0, size: 5, shape: 'square' });
      if (e.lives > 0) showBanner(e.lives === 1 ? 'Last life!' : `${e.lives} lives left`);
    } else if (e.type === 'dead') {
      endRun();
    } else if (e.type === 'speedup') {
      audio.sfx.levelUp();
      showBanner('Speed up!');
    }
  }
}

function update(dt) {
  bgT += dt;
  fx.update(dt);
  if (banner.t > 0) banner.t -= dt;
  squash = Math.max(0, squash - dt * 5);
  flipY += (run.g - flipY) * Math.min(1, dt * 16);

  if (state === 'ready') {
    readyT += dt;
    return;
  }
  if (state === 'playing') {
    const want = queue.shift() || null;
    onEvents(stepRun(run, dt, want, engine.view.width + 400));
    trailT -= dt;
    if (trailT <= 0 && run.grounded) {
      trailT = 0.05;
      const y = run.g === 1 ? FLOOR_Y - 3 : CEIL_Y + 3;
      fx.burst(PLAYER_X + 4, y, { count: 1, color: run.g === 1 ? C.accent2 : C.accent, speed: 40, life: 0.3, gravity: 0, size: 3, angle: Math.PI, spread: 0.6 });
    }
  } else if (state === 'dying') {
    run.vy += run.g * 1800 * dt;
    run.y += run.vy * dt;
    rot += dt * 9;
    dyingT -= dt;
    if (dyingT <= 0) finish();
  }
}

// ------------------------------------------------------------------ render

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function star(ctx, x, y, r, a) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const ang = a + (i * Math.PI) / 5 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
  }
  ctx.closePath();
}

function drawBackground(ctx, W, cam) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, C.bg);
  g.addColorStop(0.5, C.bg2);
  g.addColorStop(1, C.bg);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Far dots
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 40; i++) {
    const sx = (((i * 137.5 - cam * 0.08) % (W + 40)) + W + 40) % (W + 40) - 20;
    const sy = CEIL_Y + 20 + ((i * 71) % (FLOOR_Y - CEIL_Y - 40));
    const tw = 0.6 + 0.4 * Math.sin(bgT * 2 + i);
    ctx.globalAlpha = 0.25 + 0.35 * tw;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  // Mid-layer: slow drifting diamonds (parallax)
  ctx.strokeStyle = 'rgba(195,185,236,0.12)';
  ctx.lineWidth = 2;
  const spacing = 180;
  const off = (cam * 0.3) % spacing;
  for (let x = -off - spacing; x < W + spacing; x += spacing) {
    const cx = x + spacing / 2;
    ctx.beginPath();
    ctx.moveTo(cx, MID_Y - 60);
    ctx.lineTo(cx + 60, MID_Y);
    ctx.lineTo(cx, MID_Y + 60);
    ctx.lineTo(cx - 60, MID_Y);
    ctx.closePath();
    ctx.stroke();
  }
}

function drawSlabs(ctx, W, cam) {
  const ghost = run.invuln > 0;
  const drawSlab = (y0, y1, edgeY, gaps, edgeColor) => {
    // segments between gaps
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
    for (const [a, b] of segs) {
      const sx = a - cam;
      const w = b - a;
      ctx.fillStyle = C.surface;
      ctx.fillRect(sx, y0, w, y1 - y0);
      // chevron stripes
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, y0, w, y1 - y0);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 10;
      const step = 40;
      for (let wx = Math.floor(a / step) * step - step * 2; wx < b + step; wx += step) {
        const xx = wx - cam;
        ctx.beginPath();
        ctx.moveTo(xx, y0);
        ctx.lineTo(xx + (y1 - y0), y1);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = edgeColor;
      ctx.fillRect(sx, edgeY - 2, w, 4);
    }
    // Gaps: warning edges, ghost bridges during the shield
    for (const gp of gaps) {
      if (gp.x1 < cam - 10 || gp.x0 > end) continue;
      const sx = gp.x0 - cam;
      const w = gp.x1 - gp.x0;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(sx, y0, w, y1 - y0);
      ctx.fillStyle = C.danger;
      ctx.fillRect(sx - 3, Math.min(y0, y1), 3, Math.abs(y1 - y0));
      ctx.fillRect(sx + w, Math.min(y0, y1), 3, Math.abs(y1 - y0));
      if (ghost) {
        ctx.save();
        ctx.setLineDash([8, 8]);
        ctx.strokeStyle = edgeColor;
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sx, edgeY);
        ctx.lineTo(sx + w, edgeY);
        ctx.stroke();
        ctx.restore();
      }
    }
  };
  drawSlab(0, CEIL_Y, CEIL_Y, run.world.ceilGaps, C.accent);
  drawSlab(FLOOR_Y, H, FLOOR_Y, run.world.floorGaps, C.accent2);
}

function drawHazards(ctx, W, cam) {
  for (const s of run.world.spikes) {
    const sx = s.x - cam;
    if (sx > W + 40 || sx + s.w < -40) continue;
    const base = s.side === 'floor' ? FLOOR_Y : CEIL_Y;
    const tip = s.side === 'floor' ? FLOOR_Y - SPIKE_H : CEIL_Y + SPIKE_H;
    ctx.beginPath();
    ctx.moveTo(sx + 2, base);
    ctx.lineTo(sx + s.w / 2, tip);
    ctx.lineTo(sx + s.w - 2, base);
    ctx.closePath();
    ctx.fillStyle = C.danger;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sx + s.w / 2, tip);
    ctx.lineTo(sx + s.w - 2, base);
    ctx.lineTo(sx + s.w / 2, base);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fill();
  }
  for (const m of run.world.movers) {
    const sx = m.x - cam;
    if (sx > W + 40 || sx < -40) continue;
    const y = moverY(m, run.t);
    ctx.strokeStyle = 'rgba(255,90,95,0.25)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(sx, CEIL_Y);
    ctx.lineTo(sx, FLOOR_Y);
    ctx.stroke();
    ctx.setLineDash([]);
    const glow = ctx.createRadialGradient(sx, y, 2, sx, y, m.r * 2.2);
    glow.addColorStop(0, 'rgba(255,90,95,0.55)');
    glow.addColorStop(1, 'rgba(255,90,95,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - m.r * 2.2, y - m.r * 2.2, m.r * 4.4, m.r * 4.4);
    ctx.fillStyle = C.danger;
    ctx.beginPath();
    ctx.arc(sx, y, m.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const a = run.t * 6;
    for (let i = 0; i < 3; i++) {
      const ang = a + (i * Math.PI * 2) / 3;
      ctx.moveTo(sx + Math.cos(ang) * 4, y + Math.sin(ang) * 4);
      ctx.lineTo(sx + Math.cos(ang) * (m.r - 3), y + Math.sin(ang) * (m.r - 3));
    }
    ctx.stroke();
  }
}

function drawStars(ctx, W, cam) {
  for (const s of run.world.stars) {
    if (s.taken) continue;
    const sx = s.x - cam;
    if (sx > W + 30 || sx < -30) continue;
    const pulse = 1 + 0.12 * Math.sin(bgT * 5 + s.x * 0.05);
    const glow = ctx.createRadialGradient(sx, s.y, 1, sx, s.y, STAR_R * 2.4);
    glow.addColorStop(0, 'rgba(255,210,63,0.6)');
    glow.addColorStop(1, 'rgba(255,210,63,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - STAR_R * 2.4, s.y - STAR_R * 2.4, STAR_R * 4.8, STAR_R * 4.8);
    ctx.fillStyle = C.accent3;
    star(ctx, sx, s.y, STAR_R * pulse, bgT * 1.5);
    ctx.fill();
  }
}

function drawPlayer(ctx) {
  const x = PLAYER_X;
  const y = state === 'ready' ? FLOOR_Y - PS - Math.abs(Math.sin(readyT * 4)) * 6 : run.y;
  const cx = x + PS / 2;
  const cy = y + PS / 2;
  if (run.invuln > 0) {
    ctx.strokeStyle = C.accent3;
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(bgT * 8);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, PS * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  const sq = squash * 0.18;
  ctx.scale(1 + sq, (1 - sq) * (flipY < 0 ? -1 : 1) * Math.max(0.35, Math.abs(flipY)));
  // body
  ctx.fillStyle = C.accent2;
  roundRect(ctx, -PS / 2, -PS / 2, PS, PS, 9);
  ctx.fill();
  // top stripe (shows which way is "up" for the runner)
  ctx.fillStyle = C.accent;
  roundRect(ctx, -PS / 2, -PS / 2, PS, 9, 6);
  ctx.fill();
  // visor
  ctx.fillStyle = '#141033';
  roundRect(ctx, -PS / 2 + 6, -5, PS - 8, 13, 6);
  ctx.fill();
  // eyes (looking forward)
  ctx.fillStyle = '#ffffff';
  const blink = Math.sin(bgT * 1.3) > 0.985 ? 0.3 : 1;
  ctx.fillRect(3, -2, 4, 7 * blink);
  ctx.fillRect(10, -2, 4, 7 * blink);
  ctx.restore();
}

function drawHud(ctx, W) {
  ctx.textBaseline = 'middle';
  ctx.font = '800 22px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = C.text;
  ctx.fillText(String(run.score), 16, 24);
  // stars
  ctx.fillStyle = C.accent3;
  star(ctx, 22, 52, 8, 0);
  ctx.fill();
  ctx.fillStyle = C.text;
  ctx.font = '700 16px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(String(run.stars), 36, 53);
  // lives
  for (let i = 0; i < run.cfg.lives; i++) {
    const hx = 86 + i * 22;
    ctx.fillStyle = i < run.lives ? C.accent : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(hx, 57);
    ctx.bezierCurveTo(hx - 10, 49, hx - 7, 41, hx, 46);
    ctx.bezierCurveTo(hx + 7, 41, hx + 10, 49, hx, 57);
    ctx.fill();
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = C.muted;
  ctx.font = '700 14px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`${ui.mode === 'pro' ? 'PRO' : 'KID'} · BEST ${best ?? 0}`, W - 16, 24);
  ctx.fillText(`${Math.floor(run.d / 40)} m`, W - 16, 50);
}

function drawCenterText(ctx, W, text, y, size, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(18,13,46,0.85)';
  ctx.strokeText(text, W / 2, y);
  ctx.fillStyle = color;
  ctx.fillText(text, W / 2, y);
  ctx.globalAlpha = 1;
}

function render(ctx, view) {
  const W = view.width;
  const cam = run.d;
  const o = fx.shakeOffset();
  ctx.save();
  ctx.translate(o.x, o.y);
  drawBackground(ctx, W, cam + bgT * (state === 'ready' ? 40 : 0));
  drawSlabs(ctx, W, cam);
  drawStars(ctx, W, cam);
  drawHazards(ctx, W, cam);
  drawPlayer(ctx);
  fx.draw(ctx);
  ctx.restore();
  drawHud(ctx, W);
  if (state === 'ready') {
    const narrow = W < 640;
    drawCenterText(ctx, W, config.brand, MID_Y - 50, narrow ? 44 : 56, C.accent2);
    drawCenterText(ctx, W, narrow ? 'Tap or press Space' : 'Tap, click or press Space to start', MID_Y + 10, narrow ? 22 : 26, C.text, 0.75 + 0.25 * Math.sin(readyT * 4));
    drawCenterText(ctx, W, ui.mode === 'pro' ? 'Pro Mode · 1 life' : 'Kid Mode · 3 lives', MID_Y + 50, 18, C.muted);
  } else if (banner.t > 0) {
    drawCenterText(ctx, W, banner.text, MID_Y, 36, C.accent3, Math.min(1, banner.t * 2));
  }
}

engine.start();
