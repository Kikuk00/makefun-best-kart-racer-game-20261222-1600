// items-and-hazards.js — item boxes and the roulette, the four items (Turbo
// Chili, Bubble Shield, Oil Slick, homing Seagull Striker), dropped slicks,
// and the spin-exactly-once hit rule.

import { ITEM_DEFS, SEG_LEN, clamp, showMessage } from './race-state.js';
import { spawnSpinStars, spawnParticle } from './particles.js';

const ITEM_KEYS = Object.keys(ITEM_DEFS);

// Trailing racers draw comeback items; the leader mostly draws defence.
export function drawItem(state, racer) {
  const place = racer.place;
  const weights = {
    chili: 26 + place * 3,
    shield: 30 - place * 1.5,
    oil: 30 - place * 2,
    gull: 6 + place * 4.5,
  };
  let total = 0;
  for (const k of ITEM_KEYS) total += Math.max(2, weights[k]);
  let roll = state.rng() * total;
  for (const k of ITEM_KEYS) {
    roll -= Math.max(2, weights[k]);
    if (roll <= 0) return k;
  }
  return 'chili';
}

// Driving through a floating item box starts the roulette (player) or hands
// the AI an item to use a few seconds later.
export function checkItemPickups(state, racer, prevDist) {
  if (racer.item || racer.rouletteTime > 0 || racer.finished) return;
  const from = Math.floor(prevDist / SEG_LEN);
  const to = Math.floor(racer.dist / SEG_LEN);
  for (let idx = from; idx <= to; idx++) {
    const seg = state.track.segments[((idx % state.track.segments.length) + state.track.segments.length) % state.track.segments.length];
    for (const box of seg.itemBoxes) {
      if (box.taken > 0) continue;
      if (Math.abs(racer.offset - box.offset) < 0.44) {
        box.taken = 6; // seconds until the box respawns
        if (racer.isPlayer) {
          racer.rouletteTime = 0.95;
          racer.rouletteShown = ITEM_KEYS[Math.floor(state.rng() * ITEM_KEYS.length)];
          state.audio?.pickup();
        } else {
          racer.item = drawItem(state, racer);
          racer.itemTimer = 1.5 + state.rng() * 3.5;
        }
        return;
      }
    }
  }
}

export function updateItemBoxes(state, dt) {
  for (const seg of state.track.segments) {
    for (const box of seg.itemBoxes) if (box.taken > 0) box.taken -= dt;
  }
}

// The roulette cycles icons, then settles on the drawn item.
export function updateRoulette(state, dt) {
  const p = state.player;
  if (p.rouletteTime <= 0) return;
  p.rouletteTime -= dt;
  if (Math.floor(state.time * 14) !== Math.floor((state.time - dt) * 14)) {
    p.rouletteShown = ITEM_KEYS[Math.floor(state.rng() * ITEM_KEYS.length)];
    state.audio?.rouletteTick();
  }
  if (p.rouletteTime <= 0) {
    p.item = drawItem(state, p);
    p.rouletteShown = null;
    state.audio?.itemReady();
    showMessage(state, ITEM_DEFS[p.item].label + ' — SPACE!', 1.6);
  }
}

export function useItem(state, racer) {
  if (!racer.item || racer.spinTime > 0) return false;
  const item = racer.item;
  racer.item = null;
  if (item === 'chili') {
    racer.boostTime = Math.max(racer.boostTime, 1.7);
    racer.boostPower = Math.max(racer.boostPower, 0.42);
    if (racer.isPlayer) { state.audio?.boost(); showMessage(state, 'TURBO CHILI!', 1.1); }
  } else if (item === 'shield') {
    racer.shieldTime = 9;
    if (racer.isPlayer) { state.audio?.shieldPop(); showMessage(state, 'BUBBLE SHIELD UP', 1.1); }
  } else if (item === 'oil') {
    state.hazards.push({ dist: racer.dist - 500, offset: racer.offset, owner: racer, age: 0 });
    if (racer.isPlayer) showMessage(state, 'OIL SLICK DROPPED', 1.1);
  } else if (item === 'gull') {
    const target = nearestRivalAhead(state, racer, 26000);
    state.gulls.push({ dist: racer.dist + 300, offset: racer.offset, owner: racer, target, age: 0 });
    state.audio?.gullCry();
    if (racer.isPlayer) showMessage(state, target ? 'SEAGULL AWAY — ' + target.def.name + '!' : 'SEAGULL AWAY!', 1.3);
  }
  return true;
}

export function nearestRivalAhead(state, racer, maxGap) {
  let best = null, bestGap = maxGap;
  for (const other of state.racers) {
    if (other === racer || other.finished) continue;
    const gap = other.dist - racer.dist;
    if (gap > 250 && gap < bestGap) { best = other; bestGap = gap; }
  }
  return best;
}

// A hit spins a kart exactly once: shield eats it, otherwise one spin and a
// short invulnerability window so chain-hits cannot stun-lock anyone.
export function hitRacer(state, racer, sourceLabel) {
  if (racer.spinTime > 0 || racer.invulnTime > 0 || racer.finished) return false;
  if (racer.shieldTime > 0) {
    racer.shieldTime = 0;
    racer.invulnTime = 1.6;
    if (racer.isPlayer) { state.audio?.shieldPop(); showMessage(state, 'SHIELD BLOCKED IT!', 1.4); }
    return true;
  }
  racer.spinTime = 1.15;
  racer.invulnTime = 2.4;
  racer.drifting = false;
  racer.driftTime = 0;
  if (racer.isPlayer) {
    state.audio?.spin();
    state.shake = Math.max(state.shake, 9);
    showMessage(state, sourceLabel || 'SPUN OUT!', 1.5);
    spawnSpinStars(state, 640, 560);
  }
  return true;
}

export function updateHazards(state, dt) {
  for (const hz of state.hazards) {
    hz.age += dt;
    for (const racer of state.racers) {
      if (racer === hz.owner && hz.age < 2.5) continue;
      if (racer.prevDist < hz.dist && racer.dist >= hz.dist &&
          Math.abs(racer.offset - hz.offset) < 0.34) {
        if (hitRacer(state, racer, 'OIL SLICK!')) hz.age = 999;
      }
    }
  }
  state.hazards = state.hazards.filter((hz) => hz.age < 26);
}

export function updateGulls(state, dt) {
  for (const gull of state.gulls) {
    gull.age += dt;
    gull.dist += 13800 * dt;
    if (gull.target && !gull.target.finished) {
      gull.offset += clamp(gull.target.offset - gull.offset, -1.6 * dt, 1.6 * dt);
      if (gull.dist >= gull.target.dist - 150) {
        hitRacer(state, gull.target, 'SEAGULL STRIKE!');
        gull.age = 999;
      }
    }
    if (gull.age > 4.5) gull.age = 999;
  }
  state.gulls = state.gulls.filter((g) => g.age < 900);
}

// Boost pads painted on the road: crossing one on its lane fires a boost.
export function checkBoostPads(state, racer, prevDist) {
  const from = Math.floor(prevDist / SEG_LEN);
  const to = Math.floor(racer.dist / SEG_LEN);
  for (let idx = from; idx <= to; idx++) {
    const seg = state.track.segments[((idx % state.track.segments.length) + state.track.segments.length) % state.track.segments.length];
    if (seg.boostPad !== 0 && Math.abs(racer.offset - seg.boostPad) < 0.42) {
      if (racer.boostTime < 0.35) {
        racer.boostTime = 0.85;
        racer.boostPower = Math.max(racer.boostPower, 0.4);
        if (racer.isPlayer) { state.audio?.boost(); showMessage(state, 'BOOST PAD!', 0.9); }
      }
      return;
    }
  }
}

export function spawnItemSparkle(state, x, y) {
  spawnParticle(state, {
    kind: 'star', x, y, vx: (state.rng() - 0.5) * 90, vy: -50 - state.rng() * 60,
    maxLife: 0.6, size: 6, color: '#fff7ae',
  });
}
