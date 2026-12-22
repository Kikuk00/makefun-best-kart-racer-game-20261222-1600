// main.js — TAILWIND GP entry point: builds the track and race, wires input
// and audio, runs the game loop (menu, countdown, race, pause, results),
// tracks laps and the finish, and renders scene + particles + HUD each frame.

import { VIEW_W, VIEW_H, TOTAL_LAPS, createRace, computePlaces, lapOf, showMessage } from './race-state.js';
import { buildTrack } from './track-layout.js';
import { updatePlayer, spendSlipstream } from './kart-physics.js';
import { updateAllAi } from './ai-racers.js';
import { useItem, updateRoulette, updateItemBoxes, updateHazards, updateGulls } from './items-and-hazards.js';
import { updateParticles, drawParticles, spawnConfetti } from './particles.js';
import { renderScene } from './render-road.js';
import { drawHud } from './hud-and-screens.js';
import { KartAudio } from './audio-synth.js';
import { createInput } from './input-controls.js';
import { applyShotPose } from './shot-poses.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shot = Number(params.get('shot') || 0) || 0;

const track = buildTrack();
const audio = new KartAudio();
let state = createRace(track, seed);
state.audio = audio;

const input = createInput(canvas, {
  onGesture: () => { if (!shot) audio.ensure(); },
  hitButton: (x, y) => {
    for (let i = state.uiButtons.length - 1; i >= 0; i--) {
      const b = state.uiButtons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.action;
    }
    return null;
  },
});

function resetRace(mode) {
  const muted = state.muted;
  state = createRace(track, seed);
  state.audio = audio;
  state.muted = muted;
  state.mode = mode;
  if (mode === 'countdown') {
    state.countdown = 3.999;
    state.lastCountShown = 4;
  }
  audio.stopEngine();
}

function handleActions() {
  if (input.takePressed('mute')) {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
    showMessage(state, state.muted ? 'SOUND OFF' : 'SOUND ON', 1);
  }
  if (input.takePressed('help')) state.showHelp = !state.showHelp;
  if (input.takePressed('start')) {
    if (state.mode === 'menu') resetRace('countdown');
    else if (state.mode === 'finished') resetRace('countdown');
  }
  if (input.takePressed('restart')) resetRace('countdown');
  if (input.takePressed('menu')) resetRace('menu');
  if (input.takePressed('pause')) {
    if (state.mode === 'race' || state.mode === 'countdown') {
      state.paused = !state.paused;
      if (state.paused) audio.stopEngine();
    }
  }
  if (input.takePressed('item') && state.mode === 'race' && !state.paused) {
    useItem(state, state.player);
  }
  if (input.takePressed('gust') && !state.paused) spendSlipstream(state);
}

// Lap timing, final-lap call and the finish for every racer.
function checkLapsAndFinish() {
  for (const racer of state.racers) {
    const lap = lapOf(state, racer);
    if (lap > racer.lap && !racer.finished) {
      const lapTime = state.raceTime - racer.lapStart;
      if (racer.lap >= 1 && lapTime > 5) {
        racer.lastLap = lapTime;
        racer.bestLap = Math.min(racer.bestLap, lapTime);
      }
      racer.lapStart = state.raceTime;
      racer.lap = lap;
      if (racer.isPlayer) {
        audio.lap();
        showMessage(state, lap >= TOTAL_LAPS ? 'FINAL LAP!' : 'LAP ' + lap + ' — ' + lapTime.toFixed(1) + 's', 2.2);
        if (lap >= TOTAL_LAPS) state.finalLapAnnounced = true;
      }
    }
    if (!racer.finished && racer.dist >= TOTAL_LAPS * track.length) {
      racer.finished = true;
      racer.finishTime = state.raceTime;
      if (racer.isPlayer) {
        state.mode = 'finished';
        computePlaces(state);
        spawnConfetti(state, state.player.place === 1 ? 220 : 110);
        audio.fanfare();
        audio.stopEngine();
      }
    }
  }
}

function update(dt) {
  handleActions();
  if (state.paused) return;
  state.time += dt;
  state.messageTime = Math.max(0, state.messageTime - dt);
  state.fovKick = Math.max(0, state.fovKick - dt * 1.6);
  state.shake = Math.max(0, state.shake - dt * 26);
  updateParticles(state, dt);

  if (state.mode === 'menu') {
    // Idle grid behind the title: sails stir, windmills turn.
    for (const r of state.racers) r.sail = 0.34 + Math.sin(state.time * 2 + r.wobble) * 0.08;
    return;
  }
  if (state.mode === 'countdown') {
    state.countdown -= dt;
    const shown = Math.ceil(state.countdown);
    if (shown !== state.lastCountShown && shown >= 1 && shown <= 3) {
      state.lastCountShown = shown;
      audio.countBeep(false);
    }
    if (state.countdown <= 0) {
      state.mode = 'race';
      state.raceTime = 0;
      for (const r of state.racers) r.lapStart = 0;
      audio.countBeep(true);
    }
    updateAllAi(state, dt);
    return;
  }
  if (state.mode === 'race') {
    state.raceTime += dt;
    updatePlayer(state, input, dt);
    updateAllAi(state, dt);
    updateRoulette(state, dt);
    updateItemBoxes(state, dt);
    updateHazards(state, dt);
    updateGulls(state, dt);
    checkLapsAndFinish();
    computePlaces(state);
    const p = state.player;
    audio.update(Math.abs(p.speed) / 9800, p.drafting, p.boostTime > 0, p.drifting);
    return;
  }
  if (state.mode === 'finished') {
    // Victory lap cruise behind the results panel.
    updatePlayer(state, input, dt);
    updateAllAi(state, dt);
    updateHazards(state, dt);
    updateGulls(state, dt);
    computePlaces(state);
  }
}

function render() {
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate(Math.sin(state.time * 71) * state.shake, Math.cos(state.time * 83) * state.shake * 0.6);
  }
  renderScene(ctx, state);
  drawParticles(ctx, state);
  ctx.restore();
  drawHud(ctx, state, computePlaces(state));
}

if (shot >= 1 && shot <= 4) {
  // Deterministic screenshot pose: render exactly one frame.
  applyShotPose(state, shot);
  state.time = 12.5;
  render();
  window.__shotReady = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

window.__tailwind = { get state() { return state; }, track };
