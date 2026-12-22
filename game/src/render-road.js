// render-road.js — the pseudo-3D seaside circuit: gradient sky with parallax
// hills and harbour, projected road segments with rumble strips, lane paint,
// boost pads, the checkered start line, the dirt shortcut, and all scenery
// sprites (grandstands, windmills, lighthouse, sailboats, banners, palms).

import {
  VIEW_W, VIEW_H, SEG_LEN, ROAD_W, CAM_H, CAM_DEPTH, DRAW_DIST, PLAYER_Z, clamp, lerp,
} from './race-state.js';
import { drawKart, drawNameTag, drawItemBox, drawOilSlick, drawSeagull } from './render-karts.js';

const COLORS = {
  grass: ['#58b368', '#4da85e'],
  rumble: ['#e63b2e', '#f4f1e6'],
  road: ['#5b6068', '#565b63'],
  lane: '#f7f3df',
  dirt: '#c99a5b',
  dirtEdge: '#a87c40',
  fog: '190,225,245',
};

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function project(p, cameraX, cameraY, cameraZ, depth) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = depth / Math.max(1, p.camera.z);
  p.screen.x = Math.round(VIEW_W / 2 + p.screen.scale * p.camera.x * VIEW_W / 2);
  p.screen.y = Math.round(VIEW_H / 2 - p.screen.scale * p.camera.y * VIEW_H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * VIEW_W / 2);
}

// Where the player's kart sits on screen: camera follows most, not all, of
// the lateral movement so steering reads on screen.
export function playerScreenX(state) {
  return VIEW_W / 2 + state.player.offset * 250;
}
export function playerScreenY(state) {
  const p = state.player;
  const bounce = p.offroad && Math.abs(p.speed) > 1500 ? Math.sin(state.time * 34) * 4 : 0;
  return 656 + bounce;
}

export function renderScene(ctx, state) {
  const track = state.track;
  const player = state.player;
  const depth = CAM_DEPTH * (1 - state.fovKick * 0.1);
  // Wrap the camera into the current lap so segments project on every lap.
  const cameraZ = ((player.dist - PLAYER_Z) % track.length + track.length) % track.length;
  const baseIndex = track.segmentIndexAt(cameraZ);
  const basePercent = ((cameraZ % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
  const playerSeg = track.segmentAt(player.dist);
  const playerPercent = ((player.dist % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPercent);
  const cameraX = player.offset * ROAD_W * 0.78;
  const cameraY = CAM_H + playerY;

  drawSky(ctx, state);
  // Grass base under everything the road strips will cover.
  const grassGrad = ctx.createLinearGradient(0, VIEW_H * 0.5, 0, VIEW_H);
  grassGrad.addColorStop(0, '#6fc47c'); grassGrad.addColorStop(1, '#3f9455');
  ctx.fillStyle = grassGrad;
  ctx.fillRect(0, VIEW_H * 0.5, VIEW_W, VIEW_H * 0.5);

  // Project and draw road segments near to far, tracking the hill clip line.
  let maxy = VIEW_H;
  let x = 0;
  let dx = -(track.segments[baseIndex].curve * basePercent);
  const drawn = [];
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = track.segments[(baseIndex + n) % track.segments.length];
    seg.looped = seg.index < baseIndex;
    seg.fog = Math.pow(n / DRAW_DIST, 2.1) * 0.88;
    seg.clip = maxy;
    seg.visible = false;
    const loopOffset = seg.looped ? track.length : 0;
    project(seg.p1, cameraX - x, cameraY, cameraZ - loopOffset, depth);
    project(seg.p2, cameraX - x - dx, cameraY, cameraZ - loopOffset, depth);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= depth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;
    renderSegment(ctx, seg);
    seg.visible = true;
    drawn.push(seg);
    maxy = seg.p1.screen.y;
  }

  // Everything standing on the road, far to near so near karts overlap far.
  const drawables = [];
  for (const seg of drawn) {
    const p1 = seg.p1.screen;
    for (const spr of seg.sprites) {
      drawables.push({
        gap: seg.index === baseIndex ? 0 : (seg.p1.camera.z),
        draw: () => drawSprite(ctx, state, spr.kind,
          p1.x + spr.offset * p1.w, p1.y, p1.w, spr.scale, seg.index),
      });
    }
    for (const box of seg.itemBoxes) {
      if (box.taken > 0) continue;
      const bw = clamp(p1.w * 0.34, 4, 120);
      drawables.push({
        gap: seg.p1.camera.z,
        draw: () => drawItemBox(ctx, p1.x + box.offset * p1.w, p1.y - bw * 0.95, bw, state.time, seg.index + box.offset * 3),
      });
    }
  }
  for (const hz of state.hazards) {
    const spot = spotOnRoad(state, hz.dist, hz.offset);
    if (spot) drawables.push({ gap: spot.gap, draw: () => drawOilSlick(ctx, spot.x, spot.y, spot.w * 0.52, state.time) });
  }
  for (const gull of state.gulls) {
    const spot = spotOnRoad(state, gull.dist, gull.offset);
    if (spot) {
      const gw = clamp(spot.w * 0.42, 18, 190);
      drawables.push({ gap: spot.gap, draw: () => drawSeagull(ctx, spot.x, spot.y - gw * 0.85, gw, state.time) });
    }
  }
  for (const racer of state.racers) {
    if (racer.isPlayer) continue;
    const spot = spotOnRoad(state, racer.dist, racer.offset);
    if (!spot) continue;
    const kw = clamp(spot.w * 0.34, 6, 360);
    drawables.push({
      gap: spot.gap,
      draw: () => {
        drawKart(ctx, spot.x, spot.y, kw, racer, state.time);
        if (kw > 92 && spot.gap < 9000 && state.mode === 'race') {
          drawNameTag(ctx, spot.x, spot.y - kw * 1.32, racer, clamp(kw / 150, 0.75, 1.15));
        }
      },
    });
  }
  drawables.sort((a, b) => b.gap - a.gap);
  for (const d of drawables) d.draw();

  // The player's own kart, biggest on screen, sail and all.
  const px = playerScreenX(state);
  const py = playerScreenY(state);
  drawKart(ctx, px, py, 296, player, state.time);
}

// Screen position of a point on the road at a given race distance, or null
// when it is behind the camera or beyond the draw distance.
function spotOnRoad(state, dist, offset) {
  const gap = dist - state.player.dist;
  if (gap < -260 || gap > DRAW_DIST * SEG_LEN * 0.96) return null;
  const seg = state.track.segmentAt(dist);
  if (!seg.visible && gap > 400) return null;
  const pct = (((dist % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
  const sx = lerp(seg.p1.screen.x, seg.p2.screen.x, pct);
  const sy = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
  const sw = lerp(seg.p1.screen.w, seg.p2.screen.w, pct);
  if (sw <= 0) return null;
  return { x: sx + offset * sw, y: sy, w: sw, gap };
}

function renderSegment(ctx, seg) {
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  const band = seg.colorBand;
  // Grass strip, then the dirt shortcut strip inside the hairpin.
  ctx.fillStyle = COLORS.grass[band];
  ctx.fillRect(0, p2.y, VIEW_W, p1.y - p2.y);
  if (seg.shortcut) {
    polygon(ctx,
      p1.x + p1.w * 1.04, p1.y, p1.x + p1.w * 1.68, p1.y,
      p2.x + p2.w * 1.68, p2.y, p2.x + p2.w * 1.04, p2.y, COLORS.dirt);
    polygon(ctx,
      p1.x + p1.w * 1.04, p1.y, p1.x + p1.w * 1.12, p1.y,
      p2.x + p2.w * 1.12, p2.y, p2.x + p2.w * 1.04, p2.y, COLORS.dirtEdge);
    polygon(ctx,
      p1.x + p1.w * 1.6, p1.y, p1.x + p1.w * 1.68, p1.y,
      p2.x + p2.w * 1.68, p2.y, p2.x + p2.w * 1.6, p2.y, COLORS.dirtEdge);
  }
  // Rumble strips and the road itself.
  const r1 = p1.w * 0.16, r2 = p2.w * 0.16;
  polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, COLORS.rumble[band]);
  polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, COLORS.rumble[band]);
  polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, COLORS.road[band]);
  // Lane paint on alternate bands.
  if (band === 0) {
    for (const laneX of [-0.34, 0.34]) {
      const lw1 = p1.w * 0.02, lw2 = p2.w * 0.02;
      polygon(ctx,
        p1.x + laneX * p1.w - lw1, p1.y, p1.x + laneX * p1.w + lw1, p1.y,
        p2.x + laneX * p2.w + lw2, p2.y, p2.x + laneX * p2.w - lw2, p2.y, COLORS.lane);
    }
  }
  // Boost pad: glowing cyan chevrons.
  if (seg.boostPad !== 0) {
    const c = seg.boostPad;
    polygon(ctx,
      p1.x + (c - 0.3) * p1.w, p1.y, p1.x + (c + 0.3) * p1.w, p1.y,
      p2.x + (c + 0.3) * p2.w, p2.y, p2.x + (c - 0.3) * p2.w, p2.y, 'rgba(46,197,230,0.75)');
    polygon(ctx,
      p1.x + (c - 0.3) * p1.w, p1.y, p1.x + c * p1.w, p1.y - (p1.y - p2.y) * 0.7,
      p1.x + (c + 0.3) * p1.w, p1.y, p1.x + c * p1.w, p1.y - (p1.y - p2.y) * 0.25,
      'rgba(255,255,255,0.85)');
  }
  // Checkered start/finish line.
  if (seg.startLine) {
    const cols = 10;
    for (let i = 0; i < cols; i++) {
      const fx1 = -1 + (i / cols) * 2, fx2 = -1 + ((i + 1) / cols) * 2;
      const dark = (i + seg.index) % 2 === 0;
      polygon(ctx,
        p1.x + fx1 * p1.w, p1.y, p1.x + fx2 * p1.w, p1.y,
        p2.x + fx2 * p2.w, p2.y, p2.x + fx1 * p2.w, p2.y, dark ? '#151a22' : '#f7f3df');
    }
  }
  if (seg.fog > 0.03) {
    ctx.fillStyle = 'rgba(' + COLORS.fog + ',' + (seg.fog * 0.55).toFixed(3) + ')';
    ctx.fillRect(0, p2.y, VIEW_W, p1.y - p2.y);
  }
}

// --- sky, parallax hills, harbour -----------------------------------------
function drawSky(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.55);
  grad.addColorStop(0, '#2e7fd6');
  grad.addColorStop(0.55, '#79c4ef');
  grad.addColorStop(1, '#cdeffb');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H * 0.56);
  // Sun with a warm halo.
  const sunX = VIEW_W * 0.7 - (state.skyOffset * 400 % 200);
  const halo = ctx.createRadialGradient(sunX, 96, 8, sunX, 96, 150);
  halo.addColorStop(0, 'rgba(255,244,190,0.95)');
  halo.addColorStop(0.25, 'rgba(255,230,150,0.55)');
  halo.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 160, -60, 320, 320);
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.arc(sunX, 96, 40, 0, Math.PI * 2); ctx.fill();
  // Clouds drifting with parallax.
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (let i = 0; i < 9; i++) {
    const cx = ((i * 263 + 90 - state.skyOffset * 2600 - state.time * 4) % (VIEW_W + 320) + VIEW_W + 320) % (VIEW_W + 320) - 160;
    const cy = 44 + (i % 4) * 42;
    const s = 0.7 + (i % 3) * 0.35;
    cloud(ctx, cx, cy, s);
  }
  // Far headland and near hills, two parallax layers.
  hillLayer(ctx, state.hillOffset * 0.5, VIEW_H * 0.46, 64, '#7fb8d8', 0.9);
  hillLayer(ctx, state.hillOffset, VIEW_H * 0.5, 92, '#4e9a6a', 1.7);
  // Harbour skyline silhouettes on the horizon.
  ctx.fillStyle = 'rgba(52,96,128,0.55)';
  const off = (state.hillOffset * 900) % 180;
  for (let i = -1; i < 9; i++) {
    const bx = i * 180 - off;
    const bh = 26 + ((i * 37) % 30 + 30) % 30;
    ctx.fillRect(bx, VIEW_H * 0.5 - bh, 54, bh);
    ctx.beginPath();
    ctx.moveTo(bx + 66, VIEW_H * 0.5);
    ctx.lineTo(bx + 84, VIEW_H * 0.5 - 44);
    ctx.lineTo(bx + 102, VIEW_H * 0.5);
    ctx.closePath(); ctx.fill(); // distant sail
  }
}
function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.ellipse(x, y, 58 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 38 * s, y + 6 * s, 38 * s, 15 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 40 * s, y + 5 * s, 42 * s, 16 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}
function hillLayer(ctx, offset, baseY, amp, color, freq) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H * 0.56);
  for (let px = 0; px <= VIEW_W; px += 32) {
    const t = px / VIEW_W * Math.PI * 2 * freq + offset * 22;
    const y = baseY - Math.abs(Math.sin(t)) * amp - Math.sin(t * 2.7) * amp * 0.22;
    ctx.lineTo(px, y);
  }
  ctx.lineTo(VIEW_W, VIEW_H * 0.56);
  ctx.closePath(); ctx.fill();
}

// --- scenery sprites --------------------------------------------------------
function hash(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }

function drawSprite(ctx, state, kind, x, y, roadW, scale, segIndex) {
  if (roadW < 3) return;
  const w = roadW * 0.6 * scale;
  const time = state.time;
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'palm') {
    const h = w * 1.5;
    ctx.strokeStyle = '#8a6a45'; ctx.lineWidth = Math.max(2, w * 0.07); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(w * 0.12, -h * 0.6, w * 0.3, -h); ctx.stroke();
    ctx.strokeStyle = '#2e9e57'; ctx.lineWidth = Math.max(2, w * 0.055);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.08 + i * 0.14);
      ctx.beginPath();
      ctx.moveTo(w * 0.3, -h);
      ctx.quadraticCurveTo(w * 0.3 + Math.cos(a) * w * 0.55, -h - Math.sin(a) * w * 0.42,
        w * 0.3 + Math.cos(a) * w * 0.85, -h - Math.sin(a) * w * 0.3 + w * 0.22);
      ctx.stroke();
    }
    ctx.fillStyle = '#6b4f2a';
    ctx.beginPath(); ctx.arc(w * 0.3, -h + w * 0.05, w * 0.07, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'pine') {
    const h = w * 1.7;
    ctx.fillStyle = '#6b4f2a';
    ctx.fillRect(-w * 0.05, -h * 0.22, w * 0.1, h * 0.22);
    ctx.fillStyle = '#1f7a4d';
    for (let i = 0; i < 3; i++) {
      const tw = w * (0.95 - i * 0.24), ty = -h * (0.18 + i * 0.27);
      ctx.beginPath();
      ctx.moveTo(-tw / 2, ty); ctx.lineTo(tw / 2, ty); ctx.lineTo(0, ty - h * 0.42);
      ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'rock') {
    ctx.fillStyle = '#8d97a5';
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0); ctx.lineTo(-w * 0.3, -w * 0.42); ctx.lineTo(w * 0.12, -w * 0.58);
    ctx.lineTo(w * 0.5, -w * 0.2); ctx.lineTo(w * 0.44, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aab4c2';
    ctx.beginPath();
    ctx.moveTo(-w * 0.3, -w * 0.42); ctx.lineTo(w * 0.12, -w * 0.58); ctx.lineTo(w * 0.2, -w * 0.18); ctx.lineTo(-w * 0.08, -w * 0.14);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'flag' || kind === 'banner') {
    const h = w * (kind === 'banner' ? 1.9 : 1.3);
    ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = Math.max(2, w * 0.05);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h); ctx.stroke();
    const wave = Math.sin(time * 5 + segIndex) * w * 0.06;
    const cols = ['#e63b2e', '#ffd23f', '#2e6fe6', '#37b24d'];
    ctx.fillStyle = cols[Math.abs(segIndex) % 4];
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.quadraticCurveTo(w * 0.4, -h + wave, w * 0.78, -h + w * 0.1 + wave);
    ctx.quadraticCurveTo(w * 0.4, -h + w * 0.3, 0, -h + w * 0.36);
    ctx.closePath(); ctx.fill();
    if (kind === 'banner') {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold ' + Math.max(6, w * 0.17) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GP', w * 0.36, -h + w * 0.26);
    }
  } else if (kind === 'grandstand') {
    const gw = w * 2.5, gh = w * 1.35;
    ctx.fillStyle = '#dfe6ef';
    ctx.fillRect(-gw / 2, -gh, gw, gh);
    ctx.fillStyle = '#2e6fe6';
    ctx.beginPath();
    ctx.moveTo(-gw / 2 - w * 0.14, -gh); ctx.lineTo(gw / 2 + w * 0.14, -gh);
    ctx.lineTo(gw / 2 - w * 0.1, -gh - w * 0.34); ctx.lineTo(-gw / 2 + w * 0.1, -gh - w * 0.34);
    ctx.closePath(); ctx.fill();
    // Crowd: rows of coloured dots, deterministic per segment.
    const crowdCols = ['#e63b2e', '#ffd23f', '#2e6fe6', '#e64fa0', '#37b24d', '#f4f1e6'];
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 22; i++) {
        const hx = hash(segIndex * 100 + row * 31 + i);
        ctx.fillStyle = crowdCols[Math.floor(hx * crowdCols.length)];
        const cx = -gw / 2 + (i + 0.5) * (gw / 22);
        const cy = -gh + (row + 0.7) * (gh / 6.4) + Math.sin(time * 6 + hx * 20) * w * 0.012;
        ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.2, w * 0.035), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = '#16202e';
    ctx.font = 'bold ' + Math.max(7, w * 0.2) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TAILWIND GP', 0, -gh * 0.08);
  } else if (kind === 'arch') {
    // Start/finish gantry spanning the whole road.
    const span = roadW * 1.32, top = -roadW * 1.02;
    ctx.fillStyle = '#24304a';
    ctx.fillRect(-span - roadW * 0.09, top, roadW * 0.18, -top);
    ctx.fillRect(span - roadW * 0.09, top, roadW * 0.18, -top);
    const grad = ctx.createLinearGradient(-span, 0, span, 0);
    grad.addColorStop(0, '#e63b2e'); grad.addColorStop(0.5, '#f08c1e'); grad.addColorStop(1, '#2e6fe6');
    ctx.fillStyle = grad;
    ctx.fillRect(-span - roadW * 0.09, top - roadW * 0.34, (span + roadW * 0.09) * 2, roadW * 0.36);
    // Checkered trim under the banner.
    const sq = roadW * 0.11;
    for (let i = 0; i < Math.floor(span * 2 / sq); i++) {
      ctx.fillStyle = i % 2 ? '#151a22' : '#f7f3df';
      ctx.fillRect(-span + i * sq, top + roadW * 0.02, sq, roadW * 0.1);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + Math.max(9, roadW * 0.24) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TAILWIND GP', 0, top - roadW * 0.16);
    // Start lights hanging from the gantry.
    for (let i = 0; i < 3; i++) {
      const lit = state.mode === 'countdown' && state.countdown < 3 - i;
      const go = state.mode === 'race' && state.raceTime < 1.2;
      ctx.fillStyle = go ? '#37e05a' : lit ? '#ff3b30' : '#3a4150';
      ctx.beginPath();
      ctx.arc((i - 1) * roadW * 0.22, top + roadW * 0.24, Math.max(2, roadW * 0.075), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'windmill') {
    const h = w * 2.1;
    ctx.fillStyle = '#f4efe2';
    ctx.beginPath();
    ctx.moveTo(-w * 0.42, 0); ctx.lineTo(-w * 0.2, -h * 0.78); ctx.lineTo(w * 0.2, -h * 0.78); ctx.lineTo(w * 0.42, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c94f38';
    ctx.beginPath();
    ctx.moveTo(-w * 0.26, -h * 0.78); ctx.lineTo(w * 0.26, -h * 0.78); ctx.lineTo(0, -h * 0.98);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(-w * 0.11, -h * 0.3, w * 0.22, h * 0.3);
    // Four sails turning in the same wind you race on.
    ctx.save();
    ctx.translate(0, -h * 0.8);
    ctx.rotate(time * 0.9 + segIndex);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = 'rgba(255,251,238,0.95)';
      ctx.strokeStyle = '#8a6a45'; ctx.lineWidth = Math.max(1.4, w * 0.03);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(w * 0.16, -h * 0.34); ctx.lineTo(w * 0.42, -h * 0.3); ctx.lineTo(w * 0.2, 0);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  } else if (kind === 'lighthouse') {
    const h = w * 2.6;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#f4f1e6' : '#e63b2e';
      const y0 = -h * (i / 5), y1 = -h * ((i + 1) / 5);
      const w0 = w * (0.46 - i * 0.045), w1 = w * (0.46 - (i + 1) * 0.045);
      ctx.beginPath();
      ctx.moveTo(-w0, y0); ctx.lineTo(w0, y0); ctx.lineTo(w1, y1); ctx.lineTo(-w1, y1);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#24304a';
    ctx.fillRect(-w * 0.3, -h - w * 0.3, w * 0.6, w * 0.32);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(0, -h - w * 0.14, w * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,210,63,0.28)';
    ctx.beginPath();
    ctx.moveTo(0, -h - w * 0.14);
    ctx.lineTo(w * 2.4, -h - w * 0.55);
    ctx.lineTo(w * 2.4, -h + w * 0.3);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'house') {
    const hw = w * 1.5, hh = w * 0.95;
    ctx.fillStyle = ['#f7e3c3', '#f9d5d3', '#d3ecf9', '#e6f4d7'][Math.abs(segIndex) % 4];
    ctx.fillRect(-hw / 2, -hh, hw, hh);
    ctx.fillStyle = '#c94f38';
    ctx.beginPath();
    ctx.moveTo(-hw / 2 - w * 0.1, -hh); ctx.lineTo(hw / 2 + w * 0.1, -hh); ctx.lineTo(0, -hh - w * 0.55);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7fc4e8';
    for (const wx of [-0.28, 0.28]) ctx.fillRect(wx * hw - w * 0.11, -hh * 0.78, w * 0.22, w * 0.26);
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(-w * 0.11, -hh * 0.42, w * 0.22, hh * 0.42);
  } else if (kind === 'sailboat') {
    const bw = w * 1.7;
    ctx.fillStyle = 'rgba(46,150,200,0.5)';
    ctx.beginPath(); ctx.ellipse(0, w * 0.06, bw * 0.62, w * 0.14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5a35';
    ctx.beginPath();
    ctx.moveTo(-bw / 2, -w * 0.16); ctx.lineTo(bw / 2, -w * 0.16);
    ctx.lineTo(bw * 0.36, w * 0.08); ctx.lineTo(-bw * 0.36, w * 0.08);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a4632'; ctx.lineWidth = Math.max(2, w * 0.045);
    ctx.beginPath(); ctx.moveTo(0, -w * 0.16); ctx.lineTo(0, -w * 1.85); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(w * 0.06, -w * 1.8); ctx.lineTo(w * 0.06, -w * 0.28); ctx.lineTo(bw * 0.42, -w * 0.28);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = ['#e63b2e', '#2e6fe6', '#ffd23f'][Math.abs(segIndex) % 3];
    ctx.beginPath();
    ctx.moveTo(-w * 0.06, -w * 1.62); ctx.lineTo(-w * 0.06, -w * 0.28); ctx.lineTo(-bw * 0.36, -w * 0.28);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'cone') {
    ctx.fillStyle = '#f08c1e';
    ctx.beginPath();
    ctx.moveTo(-w * 0.3, 0); ctx.lineTo(w * 0.3, 0); ctx.lineTo(w * 0.09, -w * 0.72); ctx.lineTo(-w * 0.09, -w * 0.72);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-w * 0.19, -w * 0.44, w * 0.38, w * 0.16);
  } else if (kind === 'shortcutSign') {
    const bw = w * 1.9, bh = w * 0.78;
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(-w * 0.06, -w * 1.15, w * 0.12, w * 1.15);
    ctx.fillStyle = '#c99a5b';
    ctx.strokeStyle = '#7a5a2e'; ctx.lineWidth = Math.max(2, w * 0.05);
    ctx.beginPath();
    ctx.rect(-bw / 2, -w * 1.15 - bh, bw, bh);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3a2a14';
    ctx.font = 'bold ' + Math.max(8, w * 0.3) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('SHORTCUT', -w * 0.12, -w * 1.15 - bh / 2);
    ctx.beginPath();
    ctx.moveTo(bw / 2 - w * 0.42, -w * 1.15 - bh / 2 - w * 0.16);
    ctx.lineTo(bw / 2 - w * 0.1, -w * 1.15 - bh / 2);
    ctx.lineTo(bw / 2 - w * 0.42, -w * 1.15 - bh / 2 + w * 0.16);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
