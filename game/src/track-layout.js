// track-layout.js — builds the seaside circuit: projected road segments with
// curves and hills, scenery sprites, item-box rows, boost pads, the signed
// dirt shortcut inside the lighthouse hairpin, and the checkered start line.

import { SEG_LEN, RUMBLE, makeRng } from './race-state.js';

const LENGTH = { short: 60, medium: 105, long: 170 };
const CURVE = { easy: 1.6, medium: 3.0, hard: 4.6, hairpin: 6.2 };
const HILL = { low: 900, medium: 1900, high: 3200 };

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { world: { x: 0, y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    sprites: [], itemBoxes: [],
    boostPad: 0,          // 0 none, otherwise pad centre offset
    shortcut: 0,          // 1 = dirt strip on the right (inside of hairpin)
    startLine: false, fog: 0, clip: 0, looped: false,
    colorBand: Math.floor(n / RUMBLE) % 2,
  });
}

function addRoad(segments, enter, hold, leave, curve, y) {
  const startY = lastY(segments);
  const endY = startY + y;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    const t = n / enter;
    addSegment(segments, curve * t, startY + (endY - startY) * ease(t * (enter / total)));
  }
  for (let n = 0; n < hold; n++) {
    const t = (enter + n) / total;
    addSegment(segments, curve, startY + (endY - startY) * ease(t));
  }
  for (let n = 0; n < leave; n++) {
    const t = (enter + hold + n) / total;
    addSegment(segments, curve * (1 - n / leave), startY + (endY - startY) * ease(t));
  }
}
function ease(t) { return -Math.cos(t * Math.PI) / 2 + 0.5; }
// Lengths are total segment counts, split into enter/hold/leave thirds.
function addStraight(segments, n) { const t = Math.round(n / 3); addRoad(segments, t, t, t, 0, 0); }
function addHill(segments, n, y) { const t = Math.round(n / 3); addRoad(segments, t, t, t, 0, y); }
function addCurve(segments, n, curve, y) { const t = Math.round(n / 3); addRoad(segments, t, t, t, curve, y); }
function addSCurves(segments) {
  addCurve(segments, LENGTH.short, -CURVE.medium, HILL.low);
  addCurve(segments, LENGTH.short, CURVE.hard, -HILL.low);
  addCurve(segments, LENGTH.short, CURVE.easy, HILL.medium);
  addCurve(segments, LENGTH.short, -CURVE.hard, -HILL.medium);
  addCurve(segments, LENGTH.short, -CURVE.easy, 0);
}

// Scenery placement helpers. Sprite offsets are in road-half-width units:
// -1 and 1 are the road edges, so -2.4 sits well out on the grass.
function sprite(segments, segIndex, kind, offset, scale = 1) {
  const seg = segments[((segIndex % segments.length) + segments.length) % segments.length];
  seg.sprites.push({ kind, offset, scale });
}
function scatter(segments, rng, from, to, kinds, step, sideBias) {
  for (let i = from; i < to; i += step) {
    const side = rng() < sideBias ? 1 : -1;
    const kind = kinds[Math.floor(rng() * kinds.length)];
    sprite(segments, i + Math.floor(rng() * 6), kind, side * (1.7 + rng() * 2.6), 0.8 + rng() * 0.7);
  }
}
function itemRow(segments, segIndex) {
  const seg = segments[segIndex % segments.length];
  for (const x of [-0.58, 0, 0.58]) seg.itemBoxes.push({ offset: x, taken: 0 });
}
function boostPad(segments, segIndex, offset) {
  for (let i = 0; i < 4; i++) segments[(segIndex + i) % segments.length].boostPad = offset;
}

export function buildTrack() {
  const segments = [];
  const rng = makeRng(20261222);

  addStraight(segments, LENGTH.medium);                    // start / finish straight
  const afterStart = segments.length;
  addCurve(segments, LENGTH.medium, CURVE.easy, HILL.low); // harbour sweeper right
  addHill(segments, LENGTH.medium, HILL.high);             // climb to the windmills
  addCurve(segments, LENGTH.long, -CURVE.medium, -HILL.medium);
  addSCurves(segments);                                    // the S-bends
  addStraight(segments, LENGTH.short);
  const hairpinStart = segments.length;
  addRoad(segments, 55, 115, 55, CURVE.hairpin, -HILL.low);
  const hairpinEnd = segments.length;
  addHill(segments, LENGTH.medium, -HILL.high);            // drop to the beach
  addCurve(segments, LENGTH.long, -CURVE.medium, 0);       // beach sweeper left
  addCurve(segments, LENGTH.short, CURVE.hard, HILL.low);  // chicane
  addCurve(segments, LENGTH.short, -CURVE.hard, -HILL.low);
  addStraight(segments, LENGTH.long);                      // marina straight
  addCurve(segments, LENGTH.medium, CURVE.medium, HILL.medium);
  addHill(segments, LENGTH.short, -HILL.medium);
  addCurve(segments, LENGTH.short, -CURVE.easy, 0);

  // Flatten the join back to the start line so the loop is seamless.
  const totalY = lastY(segments);
  const flattenFrom = segments.length - LENGTH.short * 2;
  for (let i = flattenFrom; i < segments.length; i++) {
    const t = (i - flattenFrom) / (segments.length - flattenFrom);
    segments[i].p2.world.y -= totalY * ease(t);
    if (i + 1 < segments.length) segments[i + 1].p1.world.y = segments[i].p2.world.y;
  }
  segments[segments.length - 1].p2.world.y = 0;

  const trackLength = segments.length * SEG_LEN;

  // --- signature scenery -------------------------------------------------
  // Grandstands + banner arch around the start/finish line.
  for (let i = -16; i < 44; i += 11) {
    sprite(segments, i, 'grandstand', -3.3, 0.82);
    sprite(segments, i + 5, 'grandstand', 3.4, 0.74);
  }
  sprite(segments, 0, 'arch', 0, 1);
  for (let i = 6; i < 90; i += 12) {
    sprite(segments, i, 'banner', -1.55, 1);
    sprite(segments, i + 6, 'banner', 1.55, 1);
  }
  // Windmills on the high ground, lighthouse guarding the hairpin.
  for (let i = 0; i < 5; i++) sprite(segments, afterStart + 150 + i * 55, 'windmill', i % 2 ? 3.4 : -3.2, 1.25);
  sprite(segments, hairpinStart + 150, 'lighthouse', -3.0, 1.5);
  sprite(segments, hairpinStart + 40, 'shortcutSign', 1.85, 1);
  sprite(segments, hairpinStart + 122, 'shortcutSign', 1.8, 1);
  for (let i = hairpinStart + 55; i < hairpinEnd - 30; i += 16) sprite(segments, i, 'cone', 1.62, 0.8);
  // The dirt shortcut strip itself: fast ground inside the hairpin.
  for (let i = hairpinStart + 45; i < hairpinEnd - 25; i++) segments[i].shortcut = 1;
  // Marina: sailboats and houses along the long straight.
  const marina = segments.length - LENGTH.long * 3;
  for (let i = 0; i < 9; i++) sprite(segments, marina + i * 38, 'sailboat', 3.6 + (i % 3), 1.1);
  for (let i = 0; i < 7; i++) sprite(segments, marina + 20 + i * 48, 'house', -2.8, 1);
  // General scatter: palms, pines, rocks, flags everywhere else.
  scatter(segments, rng, 40, segments.length - 40, ['palm', 'pine', 'palm', 'rock', 'flag'], 13, 0.5);
  scatter(segments, rng, 60, segments.length - 60, ['pine', 'palm'], 29, 0.5);

  // --- gameplay furniture ------------------------------------------------
  const itemRows = [95, afterStart + 260, hairpinStart - 90, hairpinEnd + 190,
    marina - 120, marina + 240, segments.length - 260];
  for (const at of itemRows) itemRow(segments, at);
  boostPad(segments, afterStart + 90, -0.35);
  boostPad(segments, hairpinEnd - 22, 1.28);   // shortcut exit pad
  boostPad(segments, marina + 90, 0.35);
  boostPad(segments, segments.length - 150, 0);
  segments[0].startLine = true;
  segments[1].startLine = true;

  // Minimap outline from accumulated world x/z of the centre line.
  let x = 0, dx = 0;
  const mapPoints = [];
  for (let i = 0; i < segments.length; i += 6) {
    const seg = segments[i];
    mapPoints.push({ x, z: seg.p1.world.z });
    for (let j = 0; j < 6 && i + j < segments.length; j++) {
      dx += segments[i + j].curve;
      x += dx;
    }
  }

  return {
    segments, length: trackLength, hairpinStart, hairpinEnd, marina, mapPoints, itemRows,
    segmentAt(dist) {
      const idx = Math.floor(dist / SEG_LEN);
      return segments[((idx % segments.length) + segments.length) % segments.length];
    },
    segmentIndexAt(dist) {
      const idx = Math.floor(dist / SEG_LEN);
      return ((idx % segments.length) + segments.length) % segments.length;
    },
  };
}
