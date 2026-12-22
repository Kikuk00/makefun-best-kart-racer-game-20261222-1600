// ai-racers.js — the seven rival sail-karts: racing lines that lean into
// curves, braking for the hairpin, drafting each other to inflate their own
// sails, item use, hazard avoidance and mild rubber-banding so comebacks
// stay possible without the race ever feeling rigged.

import { MAX_SPEED, SEG_LEN, clamp } from './race-state.js';
import { findDraftTarget } from './kart-physics.js';
import { useItem, checkItemPickups, checkBoostPads } from './items-and-hazards.js';

function curveAhead(state, dist, segmentsAhead) {
  let sum = 0, count = 0;
  for (let i = 8; i < segmentsAhead; i += 4) {
    sum += state.track.segmentAt(dist + i * SEG_LEN).curve;
    count++;
  }
  return count ? sum / count : 0;
}

export function updateAiRacer(state, racer, dt) {
  const player = state.player;
  racer.prevDist = racer.dist;
  racer.boostTime = Math.max(0, racer.boostTime - dt);
  if (racer.boostTime === 0) racer.boostPower = 0;
  racer.spinTime = Math.max(0, racer.spinTime - dt);
  racer.invulnTime = Math.max(0, racer.invulnTime - dt);
  racer.shieldTime = Math.max(0, racer.shieldTime - dt);

  if (state.mode !== 'race' || racer.finished) {
    // On the grid and after finishing, rivals idle or cruise gently.
    const cruise = racer.finished ? MAX_SPEED * 0.45 : 0;
    racer.speed += clamp(cruise - racer.speed, -MAX_SPEED * dt, MAX_SPEED * 0.3 * dt);
    racer.dist += racer.speed * dt;
    racer.sail += (0.35 - racer.sail) * Math.min(1, dt * 2);
    return;
  }

  // --- pace: personality, curve braking, rubber-banding -------------------
  const curve = curveAhead(state, racer.dist, 44);
  let topSpeed = MAX_SPEED * racer.def.pace * (1 + racer.boostPower);
  topSpeed *= 1 - Math.min(Math.abs(curve) * 0.038, 0.34);
  const gapToPlayer = racer.dist - player.dist;
  if (gapToPlayer > 16000) topSpeed *= 0.965;        // leader eases off a touch
  else if (gapToPlayer < -16000) topSpeed *= 1.035;  // tail-ender finds pace
  if (racer.spinTime > 0) topSpeed = MAX_SPEED * 0.2;
  const seg = state.track.segmentAt(racer.dist);
  racer.offroad = Math.abs(racer.offset) > 1;
  if (racer.offroad) topSpeed = Math.min(topSpeed, MAX_SPEED * 0.5);

  const accel = MAX_SPEED * (racer.boostTime > 0 ? 0.42 : 0.24);
  if (racer.speed < topSpeed) racer.speed = Math.min(topSpeed, racer.speed + accel * dt);
  else racer.speed = Math.max(topSpeed, racer.speed - MAX_SPEED * 0.55 * dt);

  // --- racing line: inside of the coming curve, plus personality lane -----
  let targetOffset = clamp(-curve * 0.11 + racer.def.lane * 0.55, -0.8, 0.8);
  // Overtaking: if a kart is just ahead, swing to the emptier side.
  for (const other of state.racers) {
    if (other === racer) continue;
    const gap = other.dist - racer.dist;
    if (gap > 0 && gap < 1500 && Math.abs(other.offset - racer.offset) < 0.42) {
      targetOffset = clamp(other.offset + (racer.offset >= other.offset ? 0.62 : -0.62), -0.85, 0.85);
    }
  }
  // Steer around oil slicks the driver can see.
  for (const hz of state.hazards) {
    const gap = hz.dist - racer.dist;
    if (gap > 0 && gap < 2600 && Math.abs(hz.offset - racer.offset) < 0.45) {
      targetOffset = clamp(hz.offset + (racer.offset >= hz.offset ? 0.75 : -0.75), -0.85, 0.85);
    }
  }
  // Occasionally dive for an item box when empty-handed.
  if (!racer.item) {
    const ahead = state.track.segmentAt(racer.dist + 26 * SEG_LEN);
    if (ahead.itemBoxes.length && state.rng() < racer.def.aggro) {
      targetOffset = ahead.itemBoxes[1].offset + racer.def.lane * 0.3;
    }
  }
  const steerRate = 1.15 + Math.abs(curve) * 0.08;
  racer.offset += clamp(targetOffset - racer.offset, -steerRate * dt, steerRate * dt);
  racer.offset -= seg.curve * Math.pow(clamp(racer.speed / MAX_SPEED, 0, 1), 2) * 0.05 * dt;
  racer.offset = clamp(racer.offset, -1.5, 1.5);
  racer.steerVis += (clamp((targetOffset - racer.offset) * 2, -1, 1) - racer.steerVis) * Math.min(1, dt * 6);
  racer.yawVis += ((racer.spinTime > 0 ? Math.sin(state.time * 15 + racer.wobble) * 0.9
    : racer.steerVis * 0.34) - racer.yawVis) * Math.min(1, dt * 7);

  // --- rivals draft too: sails inflate, then they spend the gust ----------
  const draft = racer.spinTime <= 0 ? findDraftTarget(state, racer) : null;
  racer.drafting = !!draft;
  racer.draftTarget = draft ? draft.target : null;
  if (draft) racer.slip = clamp(racer.slip + (10 + draft.strength * 32) * dt, 0, 100);
  if (racer.slip > 88 && racer.boostTime <= 0 && Math.abs(curve) < 3.4) {
    racer.boostTime = 1.9;
    racer.boostPower = 0.44;
    racer.slip = 0;
  }
  const sailTarget = racer.drafting ? 1 : racer.boostTime > 0 ? 0.95 : 0.35 + clamp(racer.speed / MAX_SPEED, 0, 1) * 0.3;
  racer.sail += (sailTarget - racer.sail) * Math.min(1, dt * 3);

  // --- items ---------------------------------------------------------------
  if (racer.item) {
    racer.itemTimer -= dt;
    if (racer.itemTimer <= 0 && racer.spinTime <= 0) useItem(state, racer);
  }

  racer.dist += racer.speed * dt;
  if (racer.speed > 0) {
    checkItemPickups(state, racer, racer.prevDist);
    checkBoostPads(state, racer, racer.prevDist);
  }
}

export function updateAllAi(state, dt) {
  for (const racer of state.racers) {
    if (!racer.isPlayer) updateAiRacer(state, racer, dt);
  }
}
