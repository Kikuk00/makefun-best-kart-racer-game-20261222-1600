// hud-and-screens.js — everything drawn over the race: lap counter, position,
// standings, minimap, item slot, the slipstream meter, speedometer, messages,
// countdown, and the menu / help / pause / results screens with mouse buttons.

import {
  VIEW_W, VIEW_H, TOTAL_LAPS, MAX_SPEED, ITEM_DEFS, clamp, ordinal, formatTime, lapOf,
} from './race-state.js';
import { drawItemIcon } from './render-karts.js';

function panel(ctx, x, y, w, h, alpha = 0.66) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,20,38,' + alpha + ')';
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}
function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 'bold') {
  ctx.save();
  ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(8,14,26,0.75)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}
function button(ctx, state, x, y, w, h, label, action, accent = '#e63b2e') {
  state.uiButtons.push({ x, y, w, h, action });
  ctx.save();
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, accent);
  grad.addColorStop(1, 'rgba(10,20,38,0.9)');
  ctx.fillStyle = grad;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 13); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold ' + Math.round(h * 0.42) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

// Stylised circuit outline for the minimap, with the hairpin bulge.
const MAP_LOOP = [
  [0.18, 0.82], [0.42, 0.86], [0.66, 0.8], [0.82, 0.62], [0.78, 0.4],
  [0.9, 0.24], [0.74, 0.1], [0.52, 0.18], [0.38, 0.06], [0.2, 0.16],
  [0.3, 0.34], [0.14, 0.5], [0.2, 0.68],
];
const MAP_SEGMENTS = (() => {
  const segs = [];
  let total = 0;
  for (let i = 0; i < MAP_LOOP.length; i++) {
    const a = MAP_LOOP[i], b = MAP_LOOP[(i + 1) % MAP_LOOP.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, len, start: total });
    total += len;
  }
  return { segs, total };
})();
function mapPoint(fraction, x, y, w, h) {
  let d = ((fraction % 1) + 1) % 1 * MAP_SEGMENTS.total;
  for (const seg of MAP_SEGMENTS.segs) {
    if (d <= seg.len) {
      const t = seg.len ? d / seg.len : 0;
      return [x + (seg.a[0] + (seg.b[0] - seg.a[0]) * t) * w,
              y + (seg.a[1] + (seg.b[1] - seg.a[1]) * t) * h];
    }
    d -= seg.len;
  }
  return [x, y];
}

export function drawHud(ctx, state, standings) {
  state.uiButtons = [];
  const p = state.player;
  if (state.mode === 'menu') { drawMenu(ctx, state); return; }
  if (state.mode === 'finished') {
    panel(ctx, 18, 16, 248, 86);
    text(ctx, 'LAP ' + TOTAL_LAPS + '/' + TOTAL_LAPS, 34, 42, 34, '#ffd23f');
    text(ctx, 'TIME ' + formatTime(p.finishTime), 34, 76, 19, '#dff2ff');
    drawResults(ctx, state, standings);
    return;
  }

  // --- top-left: lap, time, standings ------------------------------------
  panel(ctx, 18, 16, 248, 86);
  text(ctx, 'LAP ' + lapOf(state, p) + '/' + TOTAL_LAPS, 34, 42, 34, '#ffd23f');
  text(ctx, 'TIME ' + formatTime(state.raceTime), 34, 76, 19, '#dff2ff');
  if (p.bestLap < Infinity) text(ctx, 'BEST ' + formatTime(p.bestLap), 252, 76, 15, '#9fd8a8', 'right');
  panel(ctx, 18, 112, 248, 8 * 24 + 14, 0.52);
  standings.forEach((r, i) => {
    const y = 112 + 19 + i * 24;
    if (r.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.3)';
      ctx.beginPath(); ctx.roundRect(24, y - 11, 236, 22, 6); ctx.fill();
    }
    ctx.fillStyle = r.def.body;
    ctx.beginPath(); ctx.arc(46, y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, (i + 1) + '  ' + r.def.name, 60, y, 16, r.isPlayer ? '#ffd23f' : '#eaf4ff');
    if (r.finished) text(ctx, formatTime(r.finishTime), 254, y, 13, '#9fd8a8', 'right');
  });

  // --- top-centre: position ----------------------------------------------
  panel(ctx, VIEW_W / 2 - 108, 14, 216, 84);
  text(ctx, ordinal(p.place), VIEW_W / 2 - 8, 50, 52, '#ffffff', 'right');
  text(ctx, '/ 8', VIEW_W / 2 + 2, 58, 28, '#9fd0f0', 'left');
  const ahead = standings[p.place - 2];
  if (ahead && state.mode === 'race') {
    const gapSec = Math.max(0, (ahead.dist - p.dist) / Math.max(3000, p.speed));
    text(ctx, '+' + gapSec.toFixed(1) + 's to ' + ahead.def.name, VIEW_W / 2, 86, 15, '#ffd9a0', 'center');
  } else if (p.place === 1 && state.mode === 'race') {
    text(ctx, 'LEADING THE FLEET', VIEW_W / 2, 86, 15, '#9fd8a8', 'center');
  }

  // --- top-right: minimap + wind ------------------------------------------
  panel(ctx, VIEW_W - 238, 16, 220, 196);
  text(ctx, 'SEASIDE CIRCUIT', VIEW_W - 128, 36, 15, '#9fd0f0', 'center');
  const mx = VIEW_W - 222, my = 48, mw = 188, mh = 132;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 9; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  MAP_LOOP.forEach(([fx, fy], i) => {
    if (i === 0) ctx.moveTo(mx + fx * mw, my + fy * mh);
    else ctx.lineTo(mx + fx * mw, my + fy * mh);
  });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#3a4a63'; ctx.lineWidth = 5; ctx.stroke();
  // Start/finish tick.
  const [sfx, sfy] = mapPoint(0, mx, my, mw, mh);
  ctx.fillStyle = '#fff';
  ctx.fillRect(sfx - 2, sfy - 8, 4, 16);
  for (const r of state.racers) {
    const frac = r.dist / state.track.length;
    const [dx, dy] = mapPoint(frac, mx, my, mw, mh);
    ctx.fillStyle = r.def.body;
    ctx.beginPath(); ctx.arc(dx, dy, r.isPlayer ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = r.isPlayer ? '#ffd23f' : '#fff';
    ctx.lineWidth = r.isPlayer ? 3 : 1.6; ctx.stroke();
  }
  ctx.restore();
  text(ctx, 'WIND', VIEW_W - 210, 196, 14, '#9fd0f0');
  drawWindArrow(ctx, VIEW_W - 150, 196, state.time);
  button(ctx, state, VIEW_W - 104, 182, 40, 26, state.paused ? '▶' : '❚❚', 'pause', '#2e6fe6');
  button(ctx, state, VIEW_W - 58, 182, 40, 26, state.muted ? '✕♪' : '♪', 'mute', '#2e6fe6');

  // --- bottom-left: item slot ---------------------------------------------
  const slotX = 22, slotY = VIEW_H - 138;
  panel(ctx, slotX, slotY, 118, 118, 0.72);
  state.uiButtons.push({ x: slotX, y: slotY, w: 118, h: 118, action: 'item' });
  const shownItem = p.rouletteTime > 0 ? p.rouletteShown : p.item;
  if (shownItem) {
    drawItemIcon(ctx, slotX + 59, slotY + 48, 74, ITEM_DEFS[shownItem].icon);
    text(ctx, ITEM_DEFS[shownItem].label, slotX + 59, slotY + 96, 14.5, '#ffd23f', 'center');
  } else {
    text(ctx, '?', slotX + 59, slotY + 48, 54, 'rgba(255,255,255,0.4)', 'center');
    text(ctx, 'ITEM BOX', slotX + 59, slotY + 96, 14.5, '#9fd0f0', 'center');
  }
  text(ctx, 'SPACE', slotX + 59, slotY - 14, 14, '#dff2ff', 'center');

  // --- bottom-centre: the slipstream meter --------------------------------
  const meterW = 470, meterX = VIEW_W / 2 - meterW / 2, meterY = VIEW_H - 74;
  panel(ctx, meterX - 14, meterY - 40, meterW + 28, 96, 0.72);
  state.uiButtons.push({ x: meterX - 14, y: meterY - 40, w: meterW + 28, h: 96, action: 'gust' });
  // Little sail icon that fills with the meter.
  ctx.save();
  ctx.translate(meterX + 6, meterY + 16);
  ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(0, -26); ctx.stroke();
  const sailFill = p.slip / 100;
  ctx.fillStyle = p.slip >= 100 ? '#ffd23f' : '#7fe3ff';
  ctx.beginPath();
  ctx.moveTo(2, -24);
  ctx.quadraticCurveTo(2 + sailFill * 34, -4, 2 + sailFill * 22, 14);
  ctx.lineTo(2, 14);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  const draftLabel = p.drafting && p.draftTarget
    ? 'DRAFTING ' + p.draftTarget.def.name + ' — SAIL FILLING!'
    : p.slip >= 100 ? 'SAIL FULL — SHIFT FOR THE GUST!'
    : 'SLIPSTREAM — draft a rival, SHIFT to gust';
  text(ctx, draftLabel, VIEW_W / 2, meterY - 22, 19,
    p.slip >= 100 || p.drafting ? '#ffd23f' : '#dff2ff', 'center');
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(meterX + 52, meterY - 4, meterW - 118, 30, 9); ctx.fill();
  const fillW = (meterW - 118) * (p.slip / 100);
  if (fillW > 4) {
    const grad = ctx.createLinearGradient(meterX + 52, 0, meterX + meterW - 66, 0);
    grad.addColorStop(0, '#2ec5e6'); grad.addColorStop(0.7, '#7fe3ff'); grad.addColorStop(1, '#ffd23f');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect(meterX + 52, meterY - 4, fillW, 30, 9); ctx.fill();
  }
  if (p.slip >= 100) {
    ctx.strokeStyle = 'rgba(255,210,63,' + (0.6 + Math.sin(state.time * 8) * 0.4) + ')';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.roundRect(meterX + 52, meterY - 4, meterW - 118, 30, 9); ctx.stroke();
  }
  ctx.restore();
  text(ctx, Math.round(p.slip) + '%', meterX + meterW - 34, meterY + 11, 24, '#fff', 'center');
  text(ctx, 'SHIFT = GUST', VIEW_W / 2, meterY + 42, 14, '#9fd0f0', 'center');

  // --- bottom-right: speedometer ------------------------------------------
  const kmh = Math.round(Math.abs(p.speed) / MAX_SPEED * 148);
  panel(ctx, VIEW_W - 196, VIEW_H - 138, 174, 118, 0.72);
  text(ctx, String(kmh), VIEW_W - 108, VIEW_H - 92, 56, p.boostTime > 0 ? '#7fe3ff' : '#fff', 'center');
  text(ctx, 'km/h', VIEW_W - 108, VIEW_H - 52, 17, '#9fd0f0', 'center');
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(VIEW_W - 108, VIEW_H - 84, 66, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
  ctx.strokeStyle = p.boostTime > 0 ? '#37b6ff' : '#ffd23f';
  const ratio = clamp(Math.abs(p.speed) / (MAX_SPEED * 1.55), 0, 1);
  ctx.beginPath();
  ctx.arc(VIEW_W - 108, VIEW_H - 84, 66, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * ratio));
  ctx.stroke();
  ctx.restore();

  // --- centre message / countdown ------------------------------------------
  if (state.messageTime > 0 && state.message) {
    const scale = 1 + Math.max(0, state.messageTime - 1.9) * 0.6;
    text(ctx, state.message, VIEW_W / 2, 168, Math.round(40 * scale), '#ffd23f', 'center');
  }
  if (state.mode === 'countdown') {
    const n = Math.ceil(state.countdown);
    if (n >= 1 && n <= 3) {
      const frac = state.countdown - Math.floor(state.countdown);
      const size = 124 - frac * 38;
      text(ctx, String(n), VIEW_W / 2, 336, Math.round(size), '#ff5a4d', 'center');
      text(ctx, 'DRAFT THE SAILS AHEAD — SHIFT TO GUST', VIEW_W / 2, 428, 21, '#fff', 'center');
    }
  }
  if (state.mode === 'race' && state.raceTime < 0.9) {
    text(ctx, 'GO!', VIEW_W / 2, VIEW_H * 0.36, 132, '#37e05a', 'center');
  }
  if (p.drifting) {
    text(ctx, p.driftTime > 1.7 ? 'DRIFT MAX — RELEASE!' : 'DRIFTING…',
      VIEW_W / 2, VIEW_H - 176, 21, p.driftTime > 0.75 ? '#ff9a2e' : '#7fe3ff', 'center');
  }

  if (state.paused) drawPause(ctx, state);
}

function drawWindArrow(ctx, x, y, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#7fe3ff'; ctx.fillStyle = '#7fe3ff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const yy = (i - 1) * 8;
    const len = 26 + Math.sin(time * 5 + i * 1.7) * 7;
    ctx.beginPath(); ctx.moveTo(-len / 2, yy); ctx.lineTo(len / 2, yy); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(len / 2, yy - 4); ctx.lineTo(len / 2 + 8, yy); ctx.lineTo(len / 2, yy + 4);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawMenu(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(8,24,48,0.42)');
  grad.addColorStop(0.6, 'rgba(8,24,48,0.18)');
  grad.addColorStop(1, 'rgba(8,24,48,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'TAILWIND GP', VIEW_W / 2, 118, 104, '#ffffff', 'center');
  text(ctx, 'draft a rival to inflate your sail, then spend the wind to slingshot past',
    VIEW_W / 2, 182, 26, '#ffd23f', 'center');
  text(ctx, '8 sail-karts · 3 laps · items, drifts and a dirt shortcut',
    VIEW_W / 2, 218, 20, '#dff2ff', 'center');
  button(ctx, state, VIEW_W / 2 - 170, 262, 340, 68, '▶  START RACE', 'start', '#e63b2e');
  button(ctx, state, VIEW_W / 2 - 170, 346, 340, 56, state.showHelp ? 'HIDE HELP' : 'HOW TO PLAY', 'help', '#2e6fe6');
  if (state.showHelp) {
    panel(ctx, VIEW_W / 2 - 380, 422, 760, 252, 0.85);
    const lines = [
      ['↑ / W  accelerate      ↓ / S  brake & reverse      ← → / A D  steer', '#fff'],
      ['DRAFT close behind a rival: your sail inflates, SLIPSTREAM fills', '#7fe3ff'],
      ['SHIFT  spend the wind on a gust boost — a full sail slingshots you past', '#ffd23f'],
      ['SPACE  use item from the floating boxes (chili, shield, oil, seagull)', '#fff'],
      ['Hold X while steering to DRIFT, release for a mini-turbo', '#ffb03a'],
      ['The signed dirt strip inside the lighthouse hairpin is a fast shortcut', '#e8c890'],
      ['P pause · R restart · M mute · mouse: click buttons, hold a side to steer', '#9fd0f0'],
    ];
    lines.forEach(([line, color], i) => {
      text(ctx, line, VIEW_W / 2, 458 + i * 31, 20, color, 'center');
    });
  } else {
    text(ctx, 'Arrows / WASD drive · SHIFT gust · SPACE item · X drift',
      VIEW_W / 2, VIEW_H - 42, 20, '#ffffff', 'center');
  }
}

function drawPause(ctx, state) {
  ctx.fillStyle = 'rgba(8,16,30,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 220, 196, 440, 330, 0.9);
  text(ctx, 'PAUSED', VIEW_W / 2, 248, 48, '#fff', 'center');
  button(ctx, state, VIEW_W / 2 - 150, 292, 300, 58, 'RESUME', 'pause', '#37b24d');
  button(ctx, state, VIEW_W / 2 - 150, 366, 300, 58, 'RESTART RACE', 'restart', '#f08c1e');
  button(ctx, state, VIEW_W / 2 - 150, 440, 300, 58, 'MAIN MENU', 'menu', '#2e6fe6');
}

function drawResults(ctx, state, standings) {
  const p = state.player;
  const headline = p.place === 1 ? '1st PLACE — YOU WIN!'
    : ordinal(p.place) + ' PLACE';
  text(ctx, headline, 402, 150, 54, p.place === 1 ? '#ffd23f' : '#ffffff', 'center');
  text(ctx, 'Time ' + formatTime(p.finishTime) + ' · Best lap ' + formatTime(p.bestLap),
    402, 198, 22, '#dff2ff', 'center');
  panel(ctx, VIEW_W - 452, 120, 412, 8 * 44 + 92, 0.88);
  text(ctx, 'RESULTS', VIEW_W - 246, 152, 30, '#ffd23f', 'center');
  standings.forEach((r, i) => {
    const y = 196 + i * 44;
    if (r.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.3)';
      ctx.beginPath(); ctx.roundRect(VIEW_W - 436, y - 19, 380, 38, 8); ctx.fill();
    }
    text(ctx, ordinal(i + 1), VIEW_W - 420, y, 24, '#fff');
    ctx.fillStyle = r.def.body;
    ctx.beginPath(); ctx.arc(VIEW_W - 352, y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, r.def.name, VIEW_W - 332, y, 24, r.isPlayer ? '#ffd23f' : '#eaf4ff');
    text(ctx, r.finished ? formatTime(r.finishTime) : '+' + Math.max(0, (standings[0].dist - r.dist) / 7000).toFixed(1) + 's',
      VIEW_W - 72, y, 20, '#9fd0f0', 'right');
  });
  button(ctx, state, VIEW_W - 436, 196 + 8 * 44 + 6, 182, 54, 'RACE AGAIN', 'restart', '#e63b2e');
  button(ctx, state, VIEW_W - 238, 196 + 8 * 44 + 6, 182, 54, 'MENU', 'menu', '#2e6fe6');
}
