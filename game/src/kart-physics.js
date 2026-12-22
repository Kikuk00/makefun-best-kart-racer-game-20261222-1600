// kart-physics.js — how the player's sail-kart drives: acceleration, braking,
// steering against centrifugal force, off-road slowdown, the dirt shortcut,
// drifting for a mini-turbo, and the core mechanic — drafting a rival to
// inflate the sail and store slipstream wind, spent on a gust boost.

import { MAX_SPEED, clamp, showMessage } from './race-state.js';
import { checkItemPickups, checkBoostPads, hitRacer } from './items-and-hazards.js';
import { spawnWindStreaks, spawnDriftSparks, spawnDust, spawnExhaust } from './particles.js';

export const PLAYER_SCREEN_X = 640;
export const PLAYER_SCREEN_Y = 648;

// Find the rival whose slipstream the player is sitting in, if any: close
// ahead and roughly in line. Closer and straighter means faster charging.
export function findDraftTarget(state, racer) {
  let best = null, bestScore = 0;
  for (const other of state.racers) {
    if (other === racer) continue;
    const gap = other.dist - racer.dist;
    if (gap < 320 || gap > 2700) continue;
    const lateral = Math.abs(other.offset - racer.offset);
    if (lateral > 0.48) continue;
    const score = (1 - gap / 2700) * (1 - lateral / 0.48);
    if (score > bestScore) { bestScore = score; best = other; }
  }
  return best ? { target: best, strength: bestScore } : null;
}

// Spend stored slipstream wind on a gust: a full meter is a long slingshot.
export function spendSlipstream(state) {
  const p = state.player;
  if (state.mode !== 'race' || p.spinTime > 0) return false;
  if (p.slip < 20) {
    showMessage(state, 'DRAFT A RIVAL TO FILL THE SAIL', 1.4);
    return false;
  }
  const charge = p.slip / 100;
  p.boostTime = Math.max(p.boostTime, 0.55 + charge * 2.1);
  p.boostPower = Math.max(p.boostPower, 0.3 + charge * 0.28);
  p.slip = 0;
  state.fovKick = 1;
  state.audio?.gust();
  showMessage(state, charge > 0.85 ? 'FULL GUST — SLINGSHOT!' : 'GUST!', 1.2);
  return true;
}

export function updatePlayer(state, input, dt) {
  const p = state.player;
  const track = state.track;
  const seg = track.segmentAt(p.dist);
  const speedRatio = clamp(p.speed / MAX_SPEED, 0, 1.5);
  p.prevDist = p.dist;

  // --- timers ------------------------------------------------------------
  p.boostTime = Math.max(0, p.boostTime - dt);
  if (p.boostTime === 0) p.boostPower = 0;
  p.spinTime = Math.max(0, p.spinTime - dt);
  p.invulnTime = Math.max(0, p.invulnTime - dt);
  p.shieldTime = Math.max(0, p.shieldTime - dt);

  // --- surface: road, shortcut dirt, or slow grass ------------------------
  p.onShortcut = seg.shortcut === 1 && p.offset > 0.98 && p.offset < 1.66;
  p.offroad = Math.abs(p.offset) > 1 && !p.onShortcut;

  // --- steering, centrifugal force, drift --------------------------------
  const steer = state.mode === 'race' && p.spinTime <= 0 ? input.steerAxis() : 0;
  const wantDrift = input.drift && steer !== 0 && speedRatio > 0.42 && p.spinTime <= 0;
  if (wantDrift && !p.drifting) { p.drifting = true; p.driftDir = steer; p.driftTime = 0; }
  if (p.drifting) {
    if (!input.drift || speedRatio < 0.3) {
      // Release: a held drift pays out as a mini-turbo.
      if (p.driftTime > 0.75) {
        p.boostTime = Math.max(p.boostTime, p.driftTime > 1.7 ? 1.15 : 0.7);
        p.boostPower = Math.max(p.boostPower, 0.36);
        state.audio?.boost();
        showMessage(state, 'DRIFT BOOST!', 0.9);
      }
      p.drifting = false;
      p.driftTime = 0;
    } else {
      p.driftTime += dt;
      const tier = p.driftTime > 1.7 ? 2 : p.driftTime > 0.75 ? 1 : 0;
      spawnDriftSparks(state, PLAYER_SCREEN_X, PLAYER_SCREEN_Y - 6, tier);
    }
  }
  const steerRate = (p.drifting ? 2.5 : 1.95) * clamp(speedRatio * 1.6, 0, 1);
  p.offset += steer * steerRate * dt;
  if (p.drifting) p.offset += p.driftDir * 0.55 * dt; // the slide carries you wide
  p.offset -= seg.curve * speedRatio * speedRatio * 0.085 * dt; // centrifugal push
  p.offset = clamp(p.offset, -2.3, 2.3);
  p.steerVis += (steer - p.steerVis) * Math.min(1, dt * 10);
  const targetYaw = p.spinTime > 0 ? Math.sin(state.time * 16) * 0.9
    : p.drifting ? p.driftDir * 0.52 : steer * 0.3;
  p.yawVis += (targetYaw - p.yawVis) * Math.min(1, dt * 8);

  // --- speed --------------------------------------------------------------
  let topSpeed = MAX_SPEED * (1 + p.boostPower);
  if (p.offroad && p.boostTime <= 0) topSpeed = MAX_SPEED * 0.44;
  if (p.spinTime > 0) topSpeed = MAX_SPEED * 0.22;
  const accel = MAX_SPEED / 4.2;
  if (state.mode === 'race' && p.spinTime <= 0 && input.up) {
    p.speed += accel * (p.boostTime > 0 ? 1.9 : 1) * dt;
  } else if (p.boostTime > 0) {
    p.speed += accel * 1.6 * dt;
  } else {
    p.speed -= MAX_SPEED * 0.16 * dt; // engine braking / coast
  }
  if (state.mode === 'race' && input.down) {
    p.speed -= (p.speed > 0 ? MAX_SPEED * 0.85 : MAX_SPEED * 0.3) * dt;
  }
  if (p.drifting) p.speed -= MAX_SPEED * 0.05 * dt;
  p.speed = clamp(p.speed, -MAX_SPEED * 0.18, topSpeed);
  if (p.speed > topSpeed) p.speed = Math.max(topSpeed, p.speed - MAX_SPEED * 0.5 * dt);

  // --- the slipstream: draft to inflate the sail --------------------------
  const draft = p.spinTime <= 0 && speedRatio > 0.35 ? findDraftTarget(state, p) : null;
  p.drafting = !!draft;
  p.draftTarget = draft ? draft.target : null;
  if (draft) {
    const wasFull = p.slip >= 100;
    p.slip = clamp(p.slip + (11 + draft.strength * 35) * dt, 0, 100);
    spawnWindStreaks(state, 0.35 + draft.strength * 0.65, dt);
    if (!wasFull && p.slip >= 100) {
      showMessage(state, 'SAIL FULL — SHIFT FOR THE GUST!', 1.8);
      state.audio?.itemReady();
    }
  } else if (p.boostTime > 0) {
    spawnWindStreaks(state, 0.9, dt);
  }
  const sailTarget = p.drafting ? 1 : p.boostTime > 0 ? 0.95 : 0.3 + speedRatio * 0.3;
  p.sail += (sailTarget - p.sail) * Math.min(1, dt * 3.2);

  // --- move, collide, pick things up --------------------------------------
  p.dist += p.speed * dt;
  collideWithRivals(state, p, dt);
  if (p.speed > 0) {
    checkItemPickups(state, p, p.prevDist);
    checkBoostPads(state, p, p.prevDist);
  }
  if (p.offroad && speedRatio > 0.25) {
    spawnDust(state, PLAYER_SCREEN_X, PLAYER_SCREEN_Y, 3);
    state.shake = Math.max(state.shake, 2.5);
  }
  if (speedRatio > 0.1 && state.rng() < 0.5) {
    spawnExhaust(state, PLAYER_SCREEN_X, PLAYER_SCREEN_Y - 34, p.boostTime > 0);
  }
  state.skyOffset += seg.curve * speedRatio * dt * 0.0016;
  state.hillOffset += seg.curve * speedRatio * dt * 0.004;
}

// Bumping a rival shoves both karts and scrubs speed; it never spins anyone.
export function collideWithRivals(state, racer, dt) {
  for (const other of state.racers) {
    if (other === racer) continue;
    const gap = other.dist - racer.dist;
    if (Math.abs(gap) > 340) continue;
    const lateral = racer.offset - other.offset;
    if (Math.abs(lateral) > 0.34) continue;
    const push = (0.34 - Math.abs(lateral)) * (lateral >= 0 ? 1 : -1);
    racer.offset = clamp(racer.offset + push * 2.4 * dt * 8, -2.3, 2.3);
    other.offset = clamp(other.offset - push * 1.2 * dt * 8, -1.6, 1.6);
    if (gap > 0 && racer.speed > other.speed) {
      racer.speed = other.speed + (racer.speed - other.speed) * 0.35;
      if (racer.isPlayer && Math.abs(racer.speed) > 2000) {
        state.audio?.bump();
        state.shake = Math.max(state.shake, 4);
      }
    }
  }
}

export { hitRacer };
