// shot-poses.js — deterministic screenshot poses (?shot=1..4). Each pose sets
// up a dense, readable moment of the real game: the slipstream cover, a
// shortcut drift, the starting grid, and the finish with results.

import { SEG_LEN, MAX_SPEED, computePlaces } from './race-state.js';
import { spawnWindStreaks, spawnDriftSparks, spawnConfetti, updateParticles } from './particles.js';
import { playerScreenX, playerScreenY } from './render-road.js';

function placeRacer(state, index, dist, offset, speedRatio, sail) {
  const r = state.racers[index];
  r.dist = dist;
  r.prevDist = dist;
  r.offset = offset;
  r.speed = MAX_SPEED * speedRatio;
  r.sail = sail;
  r.steerVis = 0;
  r.yawVis = 0;
  return r;
}

export function applyShotPose(state, shot) {
  const track = state.track;
  const p = state.player;
  state.shotMode = shot;
  state.paused = false;
  state.message = '';
  state.messageTime = 0;

  if (shot === 1) {
    // COVER: lap 2 on the grandstand straight, tucked into MARINA's
    // slipstream with the sail full, item boxes and banners ahead.
    state.mode = 'race';
    state.raceTime = 52.47;
    const base = track.length + 58 * SEG_LEN;
    placeRacer(state, 0, base, 0.22, 0.93, 1);
    placeRacer(state, 1, base + 1150, -0.34, 0.92, 0.9);  // MARINA, drafting target
    placeRacer(state, 2, base + 2700, 0.66, 0.9, 0.95);   // BRUNO ahead right
    placeRacer(state, 3, base + 1780, -0.72, 0.91, 1);    // POPPY ahead left
    placeRacer(state, 4, base - 1900, -0.5, 0.9, 0.7);
    placeRacer(state, 5, base - 3300, 0.25, 0.88, 0.6);
    placeRacer(state, 6, base - 4800, -0.15, 0.87, 0.55);
    placeRacer(state, 7, base - 6400, 0.5, 0.85, 0.5);
    p.slip = 86;
    p.drafting = true;
    p.draftTarget = state.racers[1];
    p.item = 'chili';
    p.bestLap = 48.2;
    for (let i = 0; i < 11; i++) spawnWindStreaks(state, 0.95, 1 / 30);
  } else if (shot === 2) {
    // The lighthouse hairpin: drifting the dirt shortcut, orange sparks,
    // shield up, rivals on the road to the left.
    state.mode = 'race';
    state.raceTime = 97.83;
    const base = track.length * 2 + (track.hairpinStart + 72) * SEG_LEN;
    placeRacer(state, 0, base, 1.08, 0.8, 0.85);
    placeRacer(state, 1, base + 3450, -0.78, 0.78, 0.8);
    placeRacer(state, 2, base + 1750, 0.12, 0.76, 0.9);
    placeRacer(state, 3, base - 1500, 0.4, 0.82, 0.95);
    placeRacer(state, 4, base - 3100, -0.3, 0.8, 0.7);
    placeRacer(state, 5, base - 4700, 0.55, 0.78, 0.6);
    placeRacer(state, 6, base - 6200, -0.55, 0.76, 0.55);
    placeRacer(state, 7, base - 7900, 0.1, 0.74, 0.5);
    p.slip = 47;
    p.item = 'shield';
    p.shieldTime = 6;
    p.drifting = true;
    p.driftDir = 1;
    p.driftTime = 1.95;
    p.steerVis = 1;
    p.yawVis = 0.52;
    p.onShortcut = true;
    p.bestLap = 46.9;
    state.message = 'FINAL LAP!';
    state.messageTime = 2;
    for (let i = 0; i < 9; i++) {
      spawnDriftSparks(state, playerScreenX(state), playerScreenY(state) - 4, 2);
    }
  } else if (shot === 3) {
    // The grid: all eight sail-karts under the gantry, countdown running,
    // grandstands and the checkered line ahead.
    state.mode = 'countdown';
    state.countdown = 2.45;
    state.raceTime = 0;
    const order = [1, 2, 3, 4, 5, 6, 7]; // rivals on the grid ahead
    order.forEach((racerIdx, slot) => {
      placeRacer(state, racerIdx,
        -1400 - Math.floor(slot / 2) * 1100,
        slot % 2 === 0 ? -0.58 : 0.58, 0, 0.32);
    });
    placeRacer(state, 0, -6000, 0.08, 0, 0.32); // player last: whole grid visible
    p.slip = 0;
    p.item = null;
  } else if (shot === 4) {
    // The finish: crossing first under the gantry, confetti, results panel.
    state.mode = 'finished';
    state.raceTime = 138.42;
    const base = track.length * 3 - 3450;
    placeRacer(state, 0, base, -0.12, 0.88, 1);
    placeRacer(state, 1, base - 900, 0.62, 0.9, 0.95);
    placeRacer(state, 2, base - 2900, -0.5, 0.88, 0.8);
    placeRacer(state, 3, base - 4400, 0.2, 0.86, 0.7);
    placeRacer(state, 4, base - 5900, -0.25, 0.84, 0.62);
    placeRacer(state, 5, base - 7400, 0.55, 0.82, 0.55);
    placeRacer(state, 6, base - 9000, -0.55, 0.8, 0.5);
    placeRacer(state, 7, base - 10700, 0.05, 0.78, 0.45);
    p.slip = 64;
    p.boostTime = 1.1;
    p.boostPower = 0.45;
    p.finished = true;
    p.finishTime = 138.42;
    p.bestLap = 44.87;
    spawnConfetti(state, 190);
    updateParticles(state, 0.95); // let the confetti fall into frame
    for (let i = 0; i < 8; i++) spawnWindStreaks(state, 0.8, 1 / 30);
  }
  computePlaces(state);
  return state;
}
