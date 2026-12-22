// render-karts.js — procedural drawing of the sail-karts themselves (body,
// wheels, driver, helmet and the all-important billowing sail), plus item
// icons, floating item boxes, oil slicks and the homing seagull.

import { clamp } from './race-state.js';
import { drawStar } from './particles.js';

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

// Draw one kart from behind. (x, y) is the ground contact centre, w the kart
// width in pixels. The sail inflates with racer.sail — limp when cruising,
// fully billowing in a rival's slipstream.
export function drawKart(ctx, x, y, w, racer, time) {
  const def = racer.def;
  const bounce = Math.abs(racer.speed) > 400 ? Math.sin(time * 26 + racer.wobble) * w * 0.006 : 0;
  ctx.save();
  ctx.translate(x, y + bounce);
  ctx.rotate(racer.yawVis * 0.07);
  ctx.scale(1 - Math.abs(racer.yawVis) * 0.16, 1);
  const u = w / 100; // one design unit

  // Ground shadow.
  ctx.fillStyle = 'rgba(20,30,20,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 2 * u, 52 * u, 9 * u, 0, 0, Math.PI * 2); ctx.fill();

  // Boost flames from the twin exhausts.
  if (racer.boostTime > 0) {
    for (const side of [-1, 1]) {
      const flick = 0.75 + Math.sin(time * 46 + racer.wobble + side) * 0.3;
      const len = 44 * u * flick * (0.6 + racer.boostPower);
      const grad = ctx.createLinearGradient(0, -12 * u, 0, -12 * u + len);
      grad.addColorStop(0, '#bdf3ff'); grad.addColorStop(0.35, '#37b6ff');
      grad.addColorStop(0.7, '#ff9a2e'); grad.addColorStop(1, 'rgba(255,80,30,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(side * 17 * u - 7 * u, -13 * u);
      ctx.lineTo(side * 17 * u + 7 * u, -13 * u);
      ctx.lineTo(side * 17 * u, -13 * u + len);
      ctx.closePath(); ctx.fill();
    }
  }

  // The sail: mast behind the seat, triangular canvas billowing sideways.
  // Shifted right of the driver so the canvas reads beside the helmet.
  ctx.save();
  ctx.translate(15 * u, 0);
  const inflate = racer.sail;
  const mastTop = -106 * u, mastBase = -34 * u;
  const lean = racer.steerVis * 10 * u;
  const bulge = (12 + inflate * 38) * u;
  const sailSide = 1;
  ctx.fillStyle = def.sail;
  ctx.strokeStyle = 'rgba(30,40,60,0.55)';
  ctx.lineWidth = Math.max(1, 1.6 * u);
  ctx.beginPath();
  ctx.moveTo(lean * 0.4, mastTop);
  ctx.quadraticCurveTo(lean + sailSide * bulge, (mastTop + mastBase) / 2, sailSide * (16 + inflate * 26) * u, mastBase + 4 * u);
  ctx.lineTo(0, mastBase);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Sail stripe + kart number roundel.
  ctx.save(); ctx.clip();
  ctx.fillStyle = def.body;
  ctx.beginPath();
  ctx.moveTo(lean * 0.4, mastTop + 26 * u);
  ctx.quadraticCurveTo(lean + sailSide * bulge * 0.92, (mastTop + mastBase) / 2, sailSide * (16 + inflate * 26) * u, mastBase - 8 * u);
  ctx.lineTo(sailSide * (10 + inflate * 20) * u, mastBase - 2 * u);
  ctx.quadraticCurveTo(lean + sailSide * bulge * 0.55, (mastTop + mastBase) / 2, lean * 0.4, mastTop + 44 * u);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#5a4632';
  ctx.lineWidth = Math.max(1.4, 3.4 * u);
  ctx.beginPath(); ctx.moveTo(0, mastBase + 6 * u); ctx.lineTo(lean * 0.4, mastTop - 3 * u); ctx.stroke();
  ctx.fillStyle = def.body;
  ctx.beginPath();
  ctx.moveTo(lean * 0.4, mastTop - 3 * u);
  ctx.lineTo(lean * 0.4 + (16 + inflate * 12) * u, mastTop + 3 * u);
  ctx.lineTo(lean * 0.4, mastTop + 9 * u);
  ctx.closePath(); ctx.fill(); // pennant
  ctx.restore();

  // Rear wheels (big) and front wheels peeking out.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#1b1e24';
    roundRect(ctx, side * 46 * u - 11 * u, -34 * u, 22 * u, 34 * u, 7 * u); ctx.fill();
    ctx.fillStyle = '#3a4150';
    ctx.beginPath(); ctx.arc(side * 46 * u, -15 * u, 7.5 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cfd6e4';
    ctx.beginPath(); ctx.arc(side * 46 * u, -15 * u, 3.2 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#22262e';
    roundRect(ctx, side * 40 * u - 8 * u, -46 * u, 16 * u, 22 * u, 6 * u); ctx.fill();
  }

  // Bodywork: side pods, rear deck, seat back.
  ctx.fillStyle = shade(def.body, 0.78);
  roundRect(ctx, -46 * u, -40 * u, 92 * u, 30 * u, 10 * u); ctx.fill();
  ctx.fillStyle = def.body;
  roundRect(ctx, -42 * u, -52 * u, 84 * u, 34 * u, 12 * u); ctx.fill();
  ctx.fillStyle = shade(def.body, 1.18);
  roundRect(ctx, -42 * u, -52 * u, 84 * u, 11 * u, 6 * u); ctx.fill();
  ctx.fillStyle = '#232833';
  roundRect(ctx, -24 * u, -66 * u, 48 * u, 26 * u, 9 * u); ctx.fill(); // seat

  // Driver: suit, arms to the wheel, helmet with visor stripe.
  ctx.fillStyle = def.suit;
  roundRect(ctx, -14 * u, -72 * u, 28 * u, 30 * u, 10 * u); ctx.fill();
  ctx.strokeStyle = def.suit;
  ctx.lineWidth = 7.5 * u; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 11 * u, -64 * u);
    ctx.lineTo(side * 25 * u, -50 * u);
    ctx.stroke();
  }
  ctx.fillStyle = def.body;
  ctx.beginPath(); ctx.arc(0, -80 * u, 14 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = def.sail;
  ctx.beginPath(); ctx.arc(0, -80 * u, 14 * u, Math.PI * 1.12, Math.PI * 1.88); ctx.fill();
  ctx.fillStyle = '#16202e';
  roundRect(ctx, -11 * u, -86 * u, 22 * u, 6.5 * u, 3.2 * u); ctx.fill(); // visor band

  // Exhausts, tail lights, number plate.
  ctx.fillStyle = '#8b95a8';
  for (const side of [-1, 1]) { roundRect(ctx, side * 17 * u - 5 * u, -16 * u, 10 * u, 7 * u, 2 * u); ctx.fill(); }
  ctx.fillStyle = '#ffdf4d';
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * 34 * u, -30 * u, 4 * u, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, -11 * u, -34 * u, 22 * u, 17 * u, 4 * u); ctx.fill();
  ctx.fillStyle = '#16202e';
  ctx.font = 'bold ' + Math.max(8, 14 * u) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(racer.index + 1), 0, -25 * u);

  // Bubble shield.
  if (racer.shieldTime > 0) {
    ctx.fillStyle = 'rgba(120,220,255,0.20)';
    ctx.strokeStyle = 'rgba(170,240,255,0.85)';
    ctx.lineWidth = Math.max(1.2, 2.4 * u);
    ctx.beginPath(); ctx.arc(0, -52 * u, 55 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-26 * u, -88 * u, 16 * u, 8 * u, -0.6, 0, Math.PI * 2); ctx.fill();
  }

  // Spin stars orbiting the helmet.
  if (racer.spinTime > 0) {
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 3; i++) {
      const a = time * 9 + i * (Math.PI * 2 / 3) + racer.wobble;
      drawStar(ctx, Math.cos(a) * 30 * u, -104 * u + Math.sin(a) * 8 * u, 8 * u);
    }
  }
  ctx.restore();
}

// Small name plate above a rival kart.
export function drawNameTag(ctx, x, y, racer, scale = 1) {
  const label = racer.def.name;
  ctx.save();
  ctx.font = 'bold ' + Math.round(15 * scale) + 'px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 16 * scale;
  ctx.fillStyle = 'rgba(10,18,32,0.72)';
  roundRect(ctx, x - w / 2, y - 13 * scale, w, 24 * scale, 7 * scale); ctx.fill();
  ctx.fillStyle = racer.def.body;
  ctx.beginPath(); ctx.arc(x - w / 2 + 11 * scale, y - 1 * scale, 5 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x - w / 2 + 20 * scale, y);
  ctx.restore();
}

// Floating item box: glowing cube with a question mark, bobbing and spinning.
export function drawItemBox(ctx, x, y, w, time, phase) {
  const bob = Math.sin(time * 3.2 + phase) * w * 0.09;
  const squash = 0.82 + Math.abs(Math.sin(time * 2.4 + phase)) * 0.18;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(squash, 1);
  const grad = ctx.createLinearGradient(0, -w / 2, 0, w / 2);
  grad.addColorStop(0, '#8ff4ff'); grad.addColorStop(0.5, '#2ec5e6'); grad.addColorStop(1, '#7b4fe6');
  ctx.shadowColor = 'rgba(90,220,255,0.9)';
  ctx.shadowBlur = w * 0.35;
  ctx.fillStyle = grad;
  roundRect(ctx, -w / 2, -w / 2, w, w, w * 0.18); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(1.5, w * 0.05);
  roundRect(ctx, -w / 2, -w / 2, w, w, w * 0.18); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold ' + Math.round(w * 0.68) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, w * 0.03);
  ctx.restore();
}

export function drawItemIcon(ctx, x, y, size, kind) {
  ctx.save();
  ctx.translate(x, y);
  const u = size / 50;
  if (kind === 'chili') {
    ctx.fillStyle = '#e63b2e';
    ctx.beginPath();
    ctx.moveTo(-6 * u, -16 * u);
    ctx.quadraticCurveTo(20 * u, -8 * u, 14 * u, 16 * u);
    ctx.quadraticCurveTo(8 * u, 26 * u, -4 * u, 22 * u);
    ctx.quadraticCurveTo(8 * u, 6 * u, -10 * u, -8 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff8a5c';
    ctx.beginPath(); ctx.ellipse(2 * u, 2 * u, 5 * u, 11 * u, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2e8f3e'; ctx.lineWidth = 5 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7 * u, -15 * u); ctx.quadraticCurveTo(-2 * u, -26 * u, 8 * u, -27 * u); ctx.stroke();
  } else if (kind === 'shield') {
    ctx.fillStyle = 'rgba(120,220,255,0.35)';
    ctx.strokeStyle = '#aeeaff'; ctx.lineWidth = 3.5 * u;
    ctx.beginPath(); ctx.arc(0, 0, 22 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-8 * u, -11 * u, 8 * u, 4.5 * u, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    drawStar(ctx, 3 * u, 4 * u, 8 * u);
  } else if (kind === 'oil') {
    ctx.fillStyle = '#1c2431';
    ctx.beginPath();
    ctx.moveTo(0, -24 * u);
    ctx.quadraticCurveTo(17 * u, 2 * u, 15 * u, 12 * u);
    ctx.quadraticCurveTo(12 * u, 25 * u, 0, 25 * u);
    ctx.quadraticCurveTo(-12 * u, 25 * u, -15 * u, 12 * u);
    ctx.quadraticCurveTo(-17 * u, 2 * u, 0, -24 * u);
    ctx.fill();
    ctx.fillStyle = 'rgba(140,220,255,0.65)';
    ctx.beginPath(); ctx.ellipse(-5 * u, 8 * u, 4.5 * u, 8 * u, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,140,200,0.5)';
    ctx.beginPath(); ctx.ellipse(6 * u, 15 * u, 5 * u, 3.5 * u, -0.4, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'gull') {
    drawSeagull(ctx, 0, 0, size * 1.15, 0);
  }
  ctx.restore();
}

// The homing seagull, wings flapping, drawn in profile-ish top view.
export function drawSeagull(ctx, x, y, w, time) {
  const flap = Math.sin(time * 18) * 0.55;
  ctx.save();
  ctx.translate(x, y);
  const u = w / 100;
  ctx.fillStyle = '#f4f7fa';
  ctx.strokeStyle = 'rgba(90,110,130,0.6)';
  ctx.lineWidth = Math.max(1, 2 * u);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(side * 34 * u, (-22 - flap * 26) * u, side * 52 * u, (-6 - flap * 34) * u);
    ctx.quadraticCurveTo(side * 30 * u, 8 * u, 0, 8 * u);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c9d4e0';
    ctx.beginPath(); ctx.arc(side * 47 * u, (-8 - flap * 32) * u, 6 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4f7fa';
  }
  ctx.beginPath(); ctx.ellipse(0, 2 * u, 13 * u, 19 * u, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -19 * u, 9 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f08c1e';
  ctx.beginPath();
  ctx.moveTo(-4 * u, -25 * u); ctx.lineTo(4 * u, -25 * u); ctx.lineTo(0, -36 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#16202e';
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * 4 * u, -20 * u, 1.8 * u, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

// A dropped oil slick lying on the road.
export function drawOilSlick(ctx, x, y, w, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(18,24,36,0.88)';
  ctx.beginPath(); ctx.ellipse(0, 0, w / 2, w * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(120,220,255,' + (0.35 + Math.sin(time * 4) * 0.12) + ')';
  ctx.beginPath(); ctx.ellipse(-w * 0.16, -w * 0.03, w * 0.2, w * 0.05, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,140,200,0.35)';
  ctx.beginPath(); ctx.ellipse(w * 0.18, w * 0.03, w * 0.16, w * 0.045, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
