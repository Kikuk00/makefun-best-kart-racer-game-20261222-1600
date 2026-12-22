// audio-synth.js — all sound is synthesised WebAudio: engine hum, slipstream
// wind, drift screech, item roulette, boosts, spins and the finish fanfare.
// No audio files, nothing loaded over the network.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.driftGain = null;
  }

  // Must be called from a user gesture; safe to call repeatedly.
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows speed.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    const sub = ctx.createOscillator();
    sub.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter); sub.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); sub.start();
    this.engineSub = sub;

    // Looping filtered noise shared by wind and drift screech.
    const noise = this.makeNoise();
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    noise.connect(windFilter); windFilter.connect(this.windGain); this.windGain.connect(this.master);
    const driftFilter = ctx.createBiquadFilter();
    driftFilter.type = 'bandpass'; driftFilter.frequency.value = 2400; driftFilter.Q.value = 9;
    this.driftGain = ctx.createGain(); this.driftGain.gain.value = 0;
    noise.connect(driftFilter); driftFilter.connect(this.driftGain); this.driftGain.connect(this.master);
    noise.start();
  }

  makeNoise() {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 22222;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = seed / 2147483648 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    return src;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }

  // Continuous layers, called every frame while racing.
  update(speedRatio, drafting, boosting, drifting) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 55 + speedRatio * 190 + (boosting ? 45 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    this.engineSub.frequency.setTargetAtTime(freq / 2, t, 0.05);
    this.engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.075, t, 0.08);
    const wind = (drafting ? 0.16 : 0) + (boosting ? 0.22 : speedRatio * 0.035);
    this.windGain.gain.setTargetAtTime(wind, t, 0.1);
    this.driftGain.gain.setTargetAtTime(drifting ? 0.07 : 0, t, 0.05);
  }

  stopEngine() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.1);
    this.windGain.gain.setTargetAtTime(0, t, 0.1);
    this.driftGain.gain.setTargetAtTime(0, t, 0.05);
  }

  tone(freq, dur, type = 'sine', vol = 0.22, slideTo = 0, delay = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  countBeep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.16); }
  pickup() { this.tone(660, 0.12, 'triangle', 0.2, 990); }
  rouletteTick() { this.tone(1200, 0.04, 'square', 0.06); }
  itemReady() { this.tone(784, 0.12, 'triangle', 0.2); this.tone(1047, 0.18, 'triangle', 0.2, 0, 0.1); }
  gust() { this.tone(300, 0.55, 'sawtooth', 0.1, 1200); }
  boost() { this.tone(220, 0.4, 'sawtooth', 0.1, 880); }
  bump() { this.tone(120, 0.16, 'square', 0.22, 60); }
  spin() { this.tone(900, 0.7, 'triangle', 0.2, 180); }
  shieldPop() { this.tone(520, 0.25, 'sine', 0.22, 1560); }
  gullCry() { this.tone(1400, 0.22, 'sawtooth', 0.08, 900); this.tone(1500, 0.2, 'sawtooth', 0.08, 950, 0.18); }
  lap() { this.tone(659, 0.14, 'triangle', 0.2); this.tone(988, 0.22, 'triangle', 0.2, 0, 0.12); }
  fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.22, 0, i * 0.16));
  }
}
