// race-state.js — shared constants, the eight sail-kart racers, and the
// factory that builds a fresh race state for TAILWIND GP.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const SEG_LEN = 200;          // world units per road segment
export const RUMBLE = 3;             // segments per rumble-strip colour band
export const ROAD_W = 2100;          // half the road width, world units
export const CAM_H = 1180;           // camera height above the road
export const CAM_DEPTH = 0.84;       // projection depth (field of view)
export const PLAYER_Z = CAM_H * CAM_DEPTH; // camera-to-player-kart distance
export const DRAW_DIST = 170;        // segments drawn ahead of the camera
export const MAX_SPEED = 9800;       // world units per second, flat out
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 8;

// Distinct kart + sail colours so every rival reads at a glance, plus a
// driving personality: base pace, preferred lane and item aggression.
export const RACER_DEFS = [
  { name: 'YOU',    body: '#e63b2e', sail: '#ffd23f', suit: '#20304d', pace: 1.0,   lane: 0.0,  aggro: 0.5 },
  { name: 'MARINA', body: '#1f9d8f', sail: '#ffffff', suit: '#0d4f47', pace: 0.982, lane: -0.35, aggro: 0.8 },
  { name: 'BRUNO',  body: '#2e6fe6', sail: '#ffb03a', suit: '#12294f', pace: 0.976, lane: 0.4,  aggro: 0.6 },
  { name: 'POPPY',  body: '#e64fa0', sail: '#7fe3ff', suit: '#5c1740', pace: 0.971, lane: -0.1, aggro: 0.9 },
  { name: 'KAI',    body: '#37b24d', sail: '#fff3b0', suit: '#14532a', pace: 0.966, lane: 0.55, aggro: 0.5 },
  { name: 'ZARA',   body: '#7b4fe6', sail: '#ff8fab', suit: '#2c1660', pace: 0.960, lane: -0.55, aggro: 0.7 },
  { name: 'OTTO',   body: '#f08c1e', sail: '#2e6fe6', suit: '#5c3208', pace: 0.954, lane: 0.15, aggro: 0.4 },
  { name: 'LUNA',   body: '#f2f2f2', sail: '#e63b2e', suit: '#333a45', pace: 0.949, lane: -0.25, aggro: 0.65 },
];

export const ITEM_DEFS = {
  chili:  { label: 'TURBO CHILI', icon: 'chili',  blurb: 'instant boost' },
  shield: { label: 'BUBBLE SHIELD', icon: 'shield', blurb: 'blocks one hit' },
  oil:    { label: 'OIL SLICK', icon: 'oil', blurb: 'drop it behind you' },
  gull:   { label: 'SEAGULL STRIKER', icon: 'gull', blurb: 'homes on the kart ahead' },
};

// Small seeded PRNG so screenshot poses and item draws are deterministic.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function easeInOut(a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); }
export function overlap(x1, w1, x2, w2, pct = 1) {
  const half = pct / 2;
  return !(x1 + w1 * half < x2 - w2 * half || x1 - w1 * half > x2 + w2 * half);
}
export function ordinal(n) {
  return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
}
export function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
}

// One racer: the player (index 0) and seven AI rivals share this shape.
export function makeRacer(def, index) {
  const row = Math.floor(index / 2);
  const col = index % 2 === 0 ? -0.42 : 0.42;
  return {
    def, index, isPlayer: index === 0,
    dist: -900 - row * 780,          // grid slots behind the start line
    offset: col,                     // lateral position, -1..1 = road edges
    speed: 0, steerVis: 0, yawVis: 0,
    sail: 0.25,                      // 0 = limp sail, 1 = fully billowing
    slip: 0,                         // stored slipstream wind, 0..100
    drafting: false, draftTarget: null,
    boostTime: 0, boostPower: 0,
    driftTime: 0, drifting: false, driftDir: 0,
    spinTime: 0, invulnTime: 0, shieldTime: 0,
    item: null, rouletteTime: 0, rouletteShown: null,
    itemTimer: 6 + index * 2.7,      // AI item cadence
    lap: 1, lapStart: 0, bestLap: Infinity, lastLap: 0,
    finished: false, finishTime: 0, place: index + 1,
    wobble: index * 1.37,            // per-kart animation phase
    offroad: false, onShortcut: false,
  };
}

// The whole mutable race. Rendering and physics read/write this one object.
export function createRace(track, seed) {
  const racers = RACER_DEFS.map((def, i) => makeRacer(def, i));
  // Player starts sixth: two rivals behind, five sails to draft up front.
  const gridOrder = [1, 2, 3, 4, 5, 0, 6, 7];
  gridOrder.forEach((racerIdx, slot) => {
    const r = racers[racerIdx];
    r.dist = -1750 - Math.floor(slot / 2) * 800;
    r.offset = slot % 2 === 0 ? -0.42 : 0.42;
  });
  return {
    track, racers, player: racers[0],
    rng: makeRng(seed),
    mode: 'menu',                    // menu | countdown | race | finished
    paused: false, showHelp: false, muted: false,
    time: 0, raceTime: 0, countdown: 3.999, lastCountShown: 4,
    message: '', messageTime: 0,
    skyOffset: 0, hillOffset: 0, shake: 0, fovKick: 0,
    hazards: [],                     // dropped oil slicks {dist, offset, owner, age}
    gulls: [],                       // homing seagulls {dist, offset, owner, target}
    particles: [],
    uiButtons: [],
    confettiDone: false,
    finalLapAnnounced: false,
    shotMode: 0,
  };
}

export function showMessage(state, text, seconds = 2.2) {
  state.message = text;
  state.messageTime = seconds;
}

// Standings: finished racers by finish time, the rest by distance covered.
export function computePlaces(state) {
  const sorted = [...state.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
  sorted.forEach((r, i) => { r.place = i + 1; });
  return sorted;
}

export function lapOf(state, racer) {
  const lap = Math.floor(racer.dist / state.track.length) + 1;
  return clamp(lap, 1, TOTAL_LAPS);
}
