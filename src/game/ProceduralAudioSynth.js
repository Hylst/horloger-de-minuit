// @ts-nocheck
// Synthétiseur Web Audio 100 % procédural : vent polaire, grand balancier, boîte à musique
// réversible, tic-tac d'horlogerie, ronronnement d'engrenages, cloches et accords de validation.
import { clamp } from './Config.js';

const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);
// Berceuse céleste en Ré majeur (16 notes), jouée telle quelle en avant, note par note à rebours en rembobinage.
const MELODY = [78, 81, 85, 86, 85, 81, 78, 74, 76, 79, 83, 81, 79, 76, 73, 74];

export const QUARTER_TONES = Object.freeze({
  center: 98,
  north: 110,
  east: 146.83,
  south: 130.81,
  west: 164.81,
});

export function quarterToneFrequency(id) {
  return QUARTER_TONES[id] || QUARTER_TONES.center;
}

/** Pas de la boite a musique : s'accelere doucement a mesure que les sceaux cedent. */
export function musicStepSeconds(progress, mag = 1) {
  const p = Math.max(0, Math.min(4, Number(progress) || 0));
  const raw = Number(mag);
  const m = Number.isFinite(raw) && raw > 0 ? Math.max(0.25, Math.min(1, raw)) : 1;
  return 0.22 / m / (1 + 0.07 * p);
}

export class ProceduralAudioSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicVolume = 0.7;
    this.sfxVolume = 0.85;
    this.progress = 0;
    this.quarter = null;
    this.quarterPad = null;
    this.mode = 0;
    this.melodyPos = 0;
    this.nextStep = 0;
    this.nextTick = 0;
    this.nextPend = 0;
    this.tickFlip = false;
    this.pendFlip = false;
    this.ready = false;
  }

  async init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3.5;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(3.2, 2.6);
    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0.6;
    this.reverb.connect(this.reverbGain);
    this.reverbGain.connect(this.master);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.sfxVolume;
    this.sfx.connect(this.master);
    this.sfx.connect(this.reverb);
    this.music = ctx.createGain();
    this.music.gain.value = this.musicVolume;
    this.music.connect(this.master);
    this.dry = ctx.createGain();
    this.dry.connect(this.master);
    this.tickBus = ctx.createBiquadFilter();
    this.tickBus.type = 'bandpass';
    this.tickBus.frequency.value = 1700;
    this.tickBus.Q.value = 1.2;
    this.tickBus.connect(this.dry);

    this.noiseBuf = this._pinkNoise(4);
    this._wind();
    this._purr();
    this._quarterPad();
    this.nextPend = ctx.currentTime + 1.0;
    if (ctx.state === 'suspended') await ctx.resume();
    this.ready = true;
  }

  /* ---------- fabrication de buffers ---------- */
  _impulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  _pinkNoise(seconds) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    }
    return buf;
  }

  /* ---------- ambiance en stase ---------- */
  _wind() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 210;
    lfo.connect(lfoG);
    lfoG.connect(lp.frequency);
    lfo.start();
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windGain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 4);
    src.connect(lp);
    lp.connect(this.windGain);
    // souffle plus aigu et sifflant
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 780;
    bp.Q.value = 5;
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.05;
    const lfo2G = ctx.createGain();
    lfo2G.gain.value = 260;
    lfo2.connect(lfo2G);
    lfo2G.connect(bp.frequency);
    lfo2.start();
    const g2 = ctx.createGain();
    g2.gain.value = 0.07;
    lp.connect(bp);
    bp.connect(g2);
    g2.connect(this.windGain);
    this.windGain.connect(this.music);
    src.start();
  }

  _purr() {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 46;
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = 23;
    const am = ctx.createGain();
    am.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 15;
    const depth = ctx.createGain();
    depth.gain.value = 0.45;
    lfo.connect(depth);
    depth.connect(am.gain);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 190;
    this.purrGain = ctx.createGain();
    this.purrGain.gain.value = 0;
    o.connect(am);
    o2.connect(am);
    am.connect(lp);
    lp.connect(this.purrGain);
    this.purrGain.connect(this.music);
    o.start();
    o2.start();
    lfo.start();
  }

  /* ---------- briques ---------- */
  _tone(freq, t0, dur, { type = 'sine', gain = 0.15, attack = 0.005, bend = null, dest = null } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    if (bend) {
      o.frequency.setValueAtTime(freq * bend.from, t0);
      o.frequency.exponentialRampToValueAtTime(freq, t0 + bend.time);
    } else o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(dest || this.sfx);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  _noise(t0, dur, { gain = 0.1, type = 'bandpass', freq = 1000, q = 1, dest = null } = {}) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest || this.sfx);
    src.start(t0, Math.random() * 2);
    src.stop(t0 + dur + 0.03);
  }

  _bell(freq, t0, { gain = 0.2, decay = 3, dest = null } = {}) {
    const parts = [
      [1, 1, 1],
      [2.0, 0.55, 0.7],
      [2.76, 0.4, 0.5],
      [5.4, 0.2, 0.3],
      [8.93, 0.09, 0.18],
    ];
    for (const [m, g, d] of parts) this._tone(freq * m, t0, decay * d, { gain: gain * g, attack: 0.004, dest });
    this._noise(t0, 0.05, { gain: gain * 0.35, type: 'highpass', freq: 2800, dest });
  }

  /* ---------- boîte à musique ---------- */
  _boxForward(midi, t0, vel = 1) {
    const f = mtof(midi);
    const b = { from: 1.006, time: 0.04 };
    this._tone(f, t0, 1.5, { gain: 0.15 * vel, attack: 0.003, bend: b, dest: this.music });
    this._tone(f * 2, t0, 0.8, { gain: 0.055 * vel, attack: 0.003, dest: this.music });
    this._tone(f * 4.01, t0, 0.35, { gain: 0.03 * vel, attack: 0.002, dest: this.music }); // harmonique cristalline
    this._tone(f * 5.93, t0, 0.18, { gain: 0.012 * vel, attack: 0.002, dest: this.music });
    if (this.progress >= 2) this._tone(f * 1.5, t0 + 0.03, 1.1, { gain: 0.02 * vel, attack: 0.004, dest: this.music });
  }

  _boxReverse(midi, t0, vel = 1) {
    // même note, enveloppe inversée (montée lente / coupure nette) + glissando de hauteur inversé
    const ctx = this.ctx;
    const f = mtof(midi);
    const D = 0.26;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(500, t0);
    lp.frequency.exponentialRampToValueAtTime(7000, t0 + D);
    lp.connect(this.music);
    const mk = (mul, gain) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * mul * 0.93, t0);
      o.frequency.exponentialRampToValueAtTime(f * mul, t0 + D);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain * vel, t0 + D);
      g.gain.setValueAtTime(0.0001, t0 + D + 0.012);
      o.connect(g);
      g.connect(lp);
      o.start(t0);
      o.stop(t0 + D + 0.05);
    };
    mk(1, 0.13);
    mk(2, 0.05);
    mk(4.01, 0.028);
  }

  _tick(t0, mode, flip) {
    const base = mode > 0 ? (flip ? 1850 : 1350) : flip ? 1100 : 820;
    this._tone(base, t0, 0.045, { type: 'triangle', gain: 0.085, attack: 0.001, bend: { from: 1.7, time: 0.012 }, dest: this.tickBus });
    this._noise(t0, 0.012, { gain: 0.03, type: 'bandpass', freq: 3200, q: 2, dest: this.tickBus });
  }

  _melodyStep(t0, mode) {
    const N = MELODY.length;
    if (mode > 0) {
      const n = MELODY[((this.melodyPos % N) + N) % N];
      this.melodyPos++;
      this._boxForward(n, t0);
    } else {
      this.melodyPos--;
      const n = MELODY[((this.melodyPos % N) + N) % N];
      this._boxReverse(n, t0);
    }
  }

  _pendulum(t0) {
    this.pendFlip = !this.pendFlip;
    const f = this.pendFlip ? 92 : 68;
    this._tone(f, t0, 0.9, { gain: 0.24, attack: 0.004, bend: { from: 1.6, time: 0.05 } });
    this._tone(f * 2.01, t0, 0.35, { gain: 0.05, attack: 0.003 });
    this._noise(t0, 0.06, { gain: 0.09, type: 'lowpass', freq: 600 });
  }

  /** Appelé à chaque frame. flow ∈ [-1,1] : flux temporel effectif (0 = stase). */
  update(dt, flow = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (this.nextPend < now - 0.5) this.nextPend = now + 0.05;
    while (this.nextPend < now + 0.12) {
      this._pendulum(this.nextPend);
      this.nextPend += 2.4;
    }
    const mode = flow > 0.01 ? 1 : flow < -0.01 ? -1 : 0;
    const mag = clamp(Math.abs(flow), 0.45, 1);
    if (mode !== this.mode) {
      this.mode = mode;
      this.nextTick = now + 0.01;
      this.nextStep = now + 0.02;
    }
    if (mode !== 0) {
      const tickDt = 0.11 / mag;
      while (this.nextTick < now + 0.1) {
        this.tickFlip = !this.tickFlip;
        this._tick(this.nextTick, mode, this.tickFlip);
        this.nextTick += tickDt;
      }
      const stepDt = musicStepSeconds(this.progress, mag);
      while (this.nextStep < now + 0.1) {
        this._melodyStep(this.nextStep, mode);
        this.nextStep += stepDt;
      }
    }
    this.purrGain.gain.setTargetAtTime(mode < 0 ? 0.16 * mag : 0, now, 0.07);
    this.windGain.gain.setTargetAtTime(mode !== 0 ? 0.1 : 0.2, now, 0.3);
  }

  /* ---------- événements ---------- */
  bubbleOpen() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._tone(196, t, 0.7, { gain: 0.07, attack: 0.15, bend: { from: 0.5, time: 0.5 } });
    this._tone(1318, t + 0.1, 0.9, { gain: 0.035, attack: 0.05 });
    this._tone(1975, t + 0.2, 0.8, { gain: 0.025, attack: 0.05 });
    this._noise(t, 0.5, { gain: 0.05, type: 'bandpass', freq: 1400, q: 1.5 });
  }

  bubbleClose() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._tone(392, t, 0.5, { gain: 0.06, attack: 0.01, bend: { from: 1.8, time: 0.45 } });
    this._tone(988, t, 0.4, { gain: 0.025, attack: 0.01 });
  }

  hourglass(placed) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (placed) {
      this._tone(1760, t + 0.55, 1.4, { gain: 0.09, attack: 0.002 });
      this._tone(2217, t + 0.58, 1.1, { gain: 0.06, attack: 0.002 });
      this._tone(2637, t + 0.62, 0.9, { gain: 0.04, attack: 0.002 });
      this._tone(110, t, 0.3, { gain: 0.15, bend: { from: 2, time: 0.2 } });
      this._noise(t + 0.4, 0.7, { gain: 0.05, type: 'highpass', freq: 3500, q: 0.6 });
    } else {
      this._tone(2637, t, 0.5, { gain: 0.06, attack: 0.002 });
      this._tone(1760, t + 0.08, 0.7, { gain: 0.06, attack: 0.002 });
    }
  }

  /** Accord majeur harpé en laiton résonant. */
  validation() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.05;
    [60, 64, 67, 72, 76, 79].forEach((n, i) => {
      const f = mtof(n + 12);
      this._tone(f, t + i * 0.09, 2.6, { gain: 0.11, attack: 0.004, type: 'triangle' });
      this._tone(f * 2, t + i * 0.09, 1.2, { gain: 0.04, attack: 0.004 });
      this._tone(f * 3.01, t + i * 0.09, 0.6, { gain: 0.02, attack: 0.004 });
    });
    this._bell(mtof(48), t, { gain: 0.1, decay: 3.5 });
  }

  sealShatter() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.9, { gain: 0.28, type: 'highpass', freq: 5200, q: 0.5 });
    this._tone(55, t, 0.8, { gain: 0.3, bend: { from: 2.2, time: 0.4 } });
    for (let i = 0; i < 9; i++) {
      this._tone(2600 + Math.random() * 3400, t + Math.random() * 0.5, 0.5, { gain: 0.04, attack: 0.001 });
    }
  }

  carillon(i, strong = true) {
    if (!this.ctx) return;
    const f = [523.25, 659.25, 783.99][i] || 523.25;
    this._bell(f, this.ctx.currentTime + 0.01, { gain: strong ? 0.24 : 0.1, decay: 3.2 });
  }

  carillonReverse(i) {
    if (!this.ctx) return;
    const f = [523.25, 659.25, 783.99][i] || 523.25;
    this._boxReverse(69 + [0, 4, 7][i] + 12 * (f > 600 ? 0 : 0), this.ctx.currentTime, 0.9);
  }

  discord() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._tone(233, t, 0.7, { type: 'sawtooth', gain: 0.05, attack: 0.02, bend: { from: 1.25, time: 0.5 } });
    this._tone(247, t, 0.7, { type: 'sawtooth', gain: 0.05, attack: 0.02, bend: { from: 1.25, time: 0.5 } });
  }

  footstep() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.07, { gain: 0.05, type: 'bandpass', freq: 1900, q: 0.8, dest: this.dry });
    this._noise(t, 0.05, { gain: 0.03, type: 'lowpass', freq: 400, dest: this.dry });
  }

  chime(i = 0) {
    if (!this.ctx) return;
    const f = mtof(84 + [0, 4, 7, 12][i % 4]);
    this._tone(f, this.ctx.currentTime, 1.4, { gain: 0.08, attack: 0.003 });
    this._tone(f * 2.01, this.ctx.currentTime, 0.6, { gain: 0.03, attack: 0.003 });
  }

  /** 12 coups majestueux. Retourne l'intervalle (s) entre deux coups. */
  finaleBells(count = 12) {
    if (!this.ctx) return 1.35;
    const t0 = this.ctx.currentTime + 0.35;
    const gap = 1.35;
    for (let i = 0; i < count; i++) {
      this._bell(98, t0 + i * gap, { gain: 0.34, decay: 6.5 });
      this._bell(196, t0 + i * gap + 0.01, { gain: 0.14, decay: 4 });
    }
    // nappe qui monte
    const pad = (f, start) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + start);
      g.gain.exponentialRampToValueAtTime(0.05, t0 + start + 6);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + start + 14);
      o.connect(g);
      g.connect(this.sfx);
      o.start(t0 + start);
      o.stop(t0 + start + 15);
    };
    [196, 246.94, 293.66, 392].forEach((f, i) => pad(f, 3 + i * 1.1));
    return gap;
  }

  celebration() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.1;
    for (let r = 0; r < 2; r++) {
      MELODY.forEach((n, i) => this._boxForward(n - 12 * (r ? 0 : 0), t + r * 3.7 + i * 0.22, 0.8));
    }
    this.validation();
  }

  sleighBells(duration = 5) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < duration * 10; i++) {
      const tt = t + i * 0.1 + Math.random() * 0.06;
      this._tone(3200 + Math.random() * 2600, tt, 0.35, { gain: 0.025, attack: 0.001 });
      this._tone(4800 + Math.random() * 1800, tt + 0.02, 0.2, { gain: 0.014, attack: 0.001 });
    }
  }

  _quarterPad() {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = quarterToneFrequency(this.quarter || 'center');
    const gain = ctx.createGain();
    gain.gain.value = 0.032;
    osc.connect(gain);
    gain.connect(this.music);
    osc.start();
    this.quarterPad = { osc, gain };
  }

  setQuarter(id) {
    const next = id || 'center';
    if (this.quarter === next) return;
    this.quarter = next;
    if (this.quarterPad && this.ctx) {
      this.quarterPad.osc.frequency.setTargetAtTime(quarterToneFrequency(next), this.ctx.currentTime, 0.9);
    }
  }

  setProgress(count) {
    this.progress = Math.max(0, Math.min(4, Number(count) || 0));
  }

  setVolumes(music, sfx, muted = this.muted) {
    this.musicVolume = Math.max(0, Math.min(1, Number(music)));
    if (!Number.isFinite(this.musicVolume)) this.musicVolume = 0.7;
    this.sfxVolume = Math.max(0, Math.min(1, Number(sfx)));
    if (!Number.isFinite(this.sfxVolume)) this.sfxVolume = 0.85;
    this.muted = !!muted;
    this._applyVolumes();
  }

  _applyVolumes() {
    if (!this.master || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, now, 0.05);
    if (this.music) this.music.gain.setTargetAtTime(this.musicVolume, now, 0.05);
    if (this.sfx) this.sfx.gain.setTargetAtTime(this.sfxVolume, now, 0.05);
  }

  dispose() {
    const ctx = this.ctx;
    this.ctx = null;
    this.ready = false;
    this.quarterPad = null;
    if (ctx) {
      try {
        void ctx.close();
      } catch (err) {
        void err;
      }
    }
  }

  setMuted(m) {
    this.muted = !!m;
    this._applyVolumes();
  }
}
