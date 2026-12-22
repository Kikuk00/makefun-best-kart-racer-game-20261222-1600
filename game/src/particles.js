// particles.js — screen-space juice: slipstream wind streaks, drift sparks,
// off-road dust, exhaust puffs, spin stars and finish confetti.

import { VIEW_W, VIEW_H, clamp } from './race-state.js';

export function spawnParticle(state, p) {
  if (state.particles.length > 420) state.particles.splice(0, 40);
  state.particles.push({ life: 0, maxLife: 0.6, vx: 0, vy: 0, size: 4, color: '#fff', kind: 'dot', ...p });
}

// Wind streaks converging on the player while drafting or gusting: the
// visible signature of the slipstream mechanic.
export function spawnWindStreaks(state, strength, dt) {
  const count = Math.round(strength * 42 * dt) + (strength > 0.85 && state.rng() < 0.6 ? 1 : 0);
  for (let i = 0; i < count; i++) {
    const side = state.rng() < 0.5 ? -1 : 1;
    const y = VIEW_H * 0.28 + state.rng() * VIEW_H * 0.5;
    spawnParticle(state, {
      kind: 'streak',
      x: VIEW_W / 2 + side * (180 + state.rng() * 420),
      y,
      vx: -side * (500 + strength * 700),
      vy: (y - VIEW_H * 0.62) * 0.55,
      maxLife: 0.42, size: 2 + strength * 3,
      color: strength > 0.85 ? '#bdf3ff' : '#eafcff',
    });
  }
}

export function spawnDriftSparks(state, x, y, tier) {
  const colors = ['#7fe3ff', '#ffd23f', '#ff8c2e'];
  for (let i = 0; i < 5; i++) {
    spawnParticle(state, {
      kind: 'spark', x: x + (state.rng() - 0.5) * 130, y: y + state.rng() * 14,
      vx: (state.rng() - 0.5) * 420, vy: -60 - state.rng() * 220,
      maxLife: 0.38, size: 3 + state.rng() * 4, color: colors[clamp(tier, 0, 2)],
    });
  }
}

export function spawnDust(state, x, y, amount = 3) {
  for (let i = 0; i < amount; i++) {
    spawnParticle(state, {
      kind: 'puff', x: x + (state.rng() - 0.5) * 150, y: y + state.rng() * 10,
      vx: (state.rng() - 0.5) * 160, vy: -40 - state.rng() * 90,
      maxLife: 0.7, size: 10 + state.rng() * 16, color: 'rgba(214,178,120,0.55)',
    });
  }
}

export function spawnExhaust(state, x, y, boosting) {
  spawnParticle(state, {
    kind: 'puff', x: x + (state.rng() - 0.5) * 70, y,
    vx: (state.rng() - 0.5) * 60, vy: 90 + state.rng() * 60,
    maxLife: boosting ? 0.3 : 0.55, size: boosting ? 12 : 8,
    color: boosting ? 'rgba(140,220,255,0.6)' : 'rgba(230,230,230,0.4)',
  });
}

export function spawnSpinStars(state, x, y) {
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    spawnParticle(state, {
      kind: 'star', x: x + Math.cos(a) * 60, y: y - 90 + Math.sin(a) * 22,
      vx: Math.cos(a) * 130, vy: -30, maxLife: 0.8, size: 7, color: '#ffd23f',
    });
  }
}

export function spawnConfetti(state, amount = 160) {
  const colors = ['#e63b2e', '#ffd23f', '#2e6fe6', '#37b24d', '#e64fa0', '#7fe3ff'];
  for (let i = 0; i < amount; i++) {
    spawnParticle(state, {
      kind: 'confetti',
      x: state.rng() * VIEW_W, y: -30 - state.rng() * 260,
      vx: (state.rng() - 0.5) * 130, vy: 150 + state.rng() * 210,
      maxLife: 2.6 + state.rng(), size: 6 + state.rng() * 7,
      color: colors[Math.floor(state.rng() * colors.length)],
      spin: state.rng() * Math.PI * 2,
    });
  }
}

export function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'spark') p.vy += 900 * dt;
    if (p.kind === 'confetti') { p.vx += Math.sin(state.time * 6 + (p.spin || 0)) * 60 * dt; }
    if (p.kind === 'puff') p.size += 26 * dt;
  }
  state.particles = state.particles.filter((p) => p.life < p.maxLife);
}

export function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const t = 1 - p.life / p.maxLife;
    ctx.save();
    ctx.globalAlpha = clamp(t * 1.4, 0, 1) * (p.kind === 'streak' ? 0.55 : 1);
    ctx.fillStyle = p.color;
    ctx.strokeStyle = p.color;
    if (p.kind === 'streak') {
      ctx.lineWidth = p.size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.055, p.y - p.vy * 0.055);
      ctx.stroke();
    } else if (p.kind === 'confetti') {
      ctx.translate(p.x, p.y);
      ctx.rotate((p.spin || 0) + state.time * 5);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    } else if (p.kind === 'star') {
      drawStar(ctx, p.x, p.y, p.size);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.kind === 'puff' ? 1 : t), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawStar(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
