// Procedural audio: every effect is synthesised with Web Audio. The background is
// the synth soundscape (soundscape.ts) with a generated music track over it when
// the setting has one (music.ts, files in public/music).
// Buses: master → music (the background), sfx and voice (spoken lines, voice.ts). The
// background ducks under fanfares and while a line is spoken. Effects and the background share one dark
// vault reverb.

import { MusicTracks } from './music';
import { Ambience, darkReverb, Soundscape } from './soundscape';

type Wave = OscillatorType;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private musicSend!: GainNode;
  private sfx!: GainNode;
  private duck!: GainNode;
  /** Down while a line is spoken (a fanfare's `duck` comes and goes on its own). */
  private hush!: GainNode;
  private voice!: GainNode;
  private noise!: AudioBuffer;
  private reverb!: ConvolverNode;
  private wet!: GainNode;
  private curDest: AudioNode | null = null;
  private scape: Soundscape | null = null;
  private tracks: MusicTracks | null = null;
  private timer: number | null = null;
  private vol = { music: 0.5, sfx: 0.8, voice: 0.9, muted: false };
  /** The background asked for; it starts as soon as the browser lets audio run. */
  private wanted: Ambience | null = null;
  private intensity = 0;
  private dread = 0;
  private boss = 0;
  private collapse = false;

  /** True once the browser lets the audio context run. */
  get running() {
    return this.ctx?.state === 'running';
  }

  /** Must be called from a user gesture the first time. */
  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      this.build();
      // nothing plays while the page is hidden; it comes back with the page
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) void this.ctx.suspend();
        else void this.ctx.resume().catch(() => {});
      });
    }
    // 'suspended', or 'interrupted' after a phone call on iOS
    if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume().catch(() => {});
    if (this.wanted) this.startMusic(this.wanted);
  }

  private build() {
    const c = this.ctx!;
    this.master = c.createGain();
    this.master.connect(c.destination);
    this.music = c.createGain();
    this.duck = c.createGain();
    this.hush = c.createGain();
    this.music.connect(this.duck).connect(this.hush).connect(this.master);
    this.voice = c.createGain();
    this.voice.connect(this.master);
    this.sfx = c.createGain();
    this.sfx.connect(this.master);
    // white noise buffer
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.reverb = c.createConvolver();
    this.reverb.buffer = darkReverb(c);
    this.wet = c.createGain();
    this.wet.gain.value = 0.3;
    this.reverb.connect(this.wet).connect(this.master);
    // the background's reverb sends follow the music volume
    this.musicSend = c.createGain();
    this.musicSend.connect(this.reverb);
    this.scape = new Soundscape(c, this.music, this.musicSend);
    this.tracks = new MusicTracks(c, this.music);
    this.applyVolumes();
  }

  setVolumes(music: number, sfx: number, muted: boolean) {
    this.vol = { ...this.vol, music, sfx, muted };
    this.applyVolumes();
    // a silent background is not worth synthesising
    if (this.silent) this.haltMusic();
    else if (this.wanted) this.startMusic(this.wanted);
  }

  setVoice(voice: number) {
    this.vol.voice = voice;
    this.applyVolumes();
  }

  /** Plays a spoken line's file over a lowered background. Resolves to what stops it, or null when it cannot be decoded. */
  async speak(bytes: ArrayBuffer, onEnd: () => void): Promise<(() => void) | null> {
    const c = this.ctx;
    if (!c) return null;
    const buffer = await c.decodeAudioData(bytes).catch(() => null);
    if (!buffer) return null;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const out = c.createGain();
    src.connect(out).connect(this.voice);
    this.hush.gain.setTargetAtTime(0.35, c.currentTime, 0.15);
    let over = false;
    const done = () => {
      if (over) return;
      over = true;
      this.hush.gain.setTargetAtTime(1, c.currentTime, 0.5);
    };
    src.onended = () => {
      done();
      onEnd();
    };
    src.start();
    return () => {
      done();
      src.onended = null;
      // a short fade: cut dead, a voice clicks
      out.gain.setTargetAtTime(0, c.currentTime, 0.03);
      src.stop(c.currentTime + 0.15);
    };
  }

  private get silent() {
    return this.vol.muted || this.vol.music <= 0;
  }

  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.muted ? 0 : 1, t, 0.05);
    this.music.gain.setTargetAtTime(this.vol.music * MUSIC_LEVEL, t, 0.1);
    this.musicSend.gain.setTargetAtTime(this.vol.music * MUSIC_LEVEL, t, 0.1);
    this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
    this.voice.gain.setTargetAtTime(this.vol.voice, t, 0.05);
  }

  // ---------------------------------------------------------------- building blocks

  private tone(
    freq: number,
    dur: number,
    o: { type?: Wave; vol?: number; attack?: number; slide?: number; delay?: number; rev?: number; dest?: AudioNode; filter?: number } = {}
  ) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + (o.delay ?? 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * o.slide), t + dur);
    const v = o.vol ?? 0.3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (o.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = osc;
    if (o.filter) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.filter;
      osc.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(o.dest ?? this.curDest ?? this.sfx);
    if (o.rev) {
      const s = c.createGain();
      s.gain.value = o.rev;
      g.connect(s).connect(this.reverb);
    }
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private hiss(
    dur: number,
    o: { vol?: number; freq?: number; q?: number; type?: BiquadFilterType; delay?: number; sweep?: number; attack?: number; rev?: number; dest?: AudioNode } = {}
  ) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + (o.delay ?? 0);
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.frequency.setValueAtTime(o.freq ?? 1200, t);
    if (o.sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, (o.freq ?? 1200) * o.sweep), t + dur);
    f.Q.value = o.q ?? 1;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol ?? 0.3, t + (o.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(o.dest ?? this.curDest ?? this.sfx);
    if (o.rev) {
      const s = c.createGain();
      s.gain.value = o.rev;
      g.connect(s).connect(this.reverb);
    }
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  private chord(freqs: number[], dur: number, o: Parameters<AudioEngine['tone']>[2] = {}) {
    freqs.forEach((f, i) => this.tone(f, dur, { ...o, delay: (o.delay ?? 0) + i * 0.02 }));
  }

  private duckFor(sec: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setTargetAtTime(0.25, t, 0.05);
    this.duck.gain.setTargetAtTime(1, t + sec, 0.6);
  }

  // ---------------------------------------------------------------- effects

  play(name: string, pan = 0) {
    if (!this.ctx || this.vol.muted) return;
    let panner: StereoPannerNode | null = null;
    if (pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      panner.connect(this.sfx);
      this.curDest = panner;
      window.setTimeout(() => panner?.disconnect(), 4500);
    } else {
      this.curDest = null;
    }
    try {
      this.playInner(name);
    } finally {
      this.curDest = null;
    }
  }

  private playInner(name: string) {
    if (!this.ctx || this.vol.muted) return;
    const r = Math.random;
    switch (name) {
      case 'click':
        // a small iron catch: a tick of noise and two inharmonic partials that die at once
        this.hiss(0.025, { freq: 4200, q: 3, vol: 0.07 });
        this.tone(1840 + r() * 60, 0.06, { type: 'sine', vol: 0.035 });
        this.tone(2710 + r() * 80, 0.045, { type: 'sine', vol: 0.02 });
        break;
      case 'hover':
        // the faintest scrape, for the pointer passing over a forged control
        this.hiss(0.03, { freq: 5200 + r() * 800, q: 5, vol: 0.018 });
        break;
      case 'select':
        // a heavy latch: a low knock and a short ring of struck iron
        this.tone(118, 0.09, { type: 'sine', vol: 0.16 });
        this.hiss(0.05, { freq: 1800, q: 1.5, vol: 0.08 });
        [1180, 1730, 2590].forEach((f, i) => this.tone(f, 0.35 - i * 0.08, { type: 'sine', vol: 0.03 - i * 0.007, delay: 0.01, rev: 0.25 }));
        break;
      case 'buy':
        this.tone(1318, 0.12, { type: 'square', vol: 0.05, filter: 3000 });
        this.tone(1760, 0.2, { type: 'square', vol: 0.05, delay: 0.07, filter: 3000 });
        this.hiss(0.15, { freq: 6000, vol: 0.05, q: 4 });
        break;
      case 'error':
        this.tone(180, 0.18, { type: 'sawtooth', vol: 0.08, filter: 700 });
        break;
      case 'dice':
        for (let i = 0; i < 6; i++) this.hiss(0.04, { freq: 2500 + r() * 2000, q: 6, vol: 0.18 * (1 - i / 7), delay: i * 0.07 + r() * 0.03 });
        for (let i = 0; i < 4; i++) this.tone(300 + r() * 200, 0.04, { type: 'triangle', vol: 0.12, delay: i * 0.09 + 0.02 });
        break;
      case 'step':
        this.hiss(0.07, { freq: 420 + r() * 120, q: 1.4, vol: 0.12, type: 'lowpass' });
        break;
      case 'step_water':
        this.hiss(0.14, { freq: 520 + r() * 160, sweep: 0.55, q: 1.5, vol: 0.14, type: 'bandpass', rev: 0.2 });
        this.tone(420 + r() * 200, 0.06, { type: 'sine', vol: 0.04, slide: 1.7, delay: 0.03 });
        break;
      case 'step_rubble':
        this.hiss(0.09, { freq: 1100 + r() * 400, q: 1.2, vol: 0.11, type: 'bandpass' });
        this.hiss(0.05, { freq: 2400 + r() * 800, q: 2.5, vol: 0.05, delay: 0.04 });
        break;
      case 'step_gravel':
        this.hiss(0.075, { freq: 1650 + r() * 550, q: 1.0, vol: 0.095, type: 'bandpass' });
        this.hiss(0.04, { freq: 3100 + r() * 900, q: 2.2, vol: 0.04, delay: 0.03 });
        break;
      case 'step_wood':
        this.tone(138 + r() * 28, 0.065, { type: 'triangle', vol: 0.11, slide: 0.72 });
        this.hiss(0.045, { freq: 620 + r() * 140, q: 2.0, vol: 0.07, type: 'bandpass' });
        break;
      case 'stepMonster':
        this.hiss(0.09, { freq: 260 + r() * 80, q: 1.2, vol: 0.13, type: 'lowpass' });
        break;
      case 'stepMonster_water':
        this.hiss(0.16, { freq: 390 + r() * 120, sweep: 0.5, q: 1.3, vol: 0.15, type: 'bandpass', rev: 0.22 });
        this.tone(290 + r() * 110, 0.08, { type: 'sine', vol: 0.05, slide: 1.5, delay: 0.04 });
        break;
      case 'stepMonster_rubble':
        this.hiss(0.11, { freq: 720 + r() * 260, q: 1.1, vol: 0.13, type: 'bandpass' });
        this.hiss(0.06, { freq: 1600 + r() * 500, q: 2.0, vol: 0.06, delay: 0.045 });
        break;
      case 'stepMonster_gravel':
        this.hiss(0.095, { freq: 1100 + r() * 320, q: 1.0, vol: 0.11, type: 'bandpass' });
        this.tone(110 + r() * 25, 0.05, { type: 'sine', vol: 0.05, slide: 0.65 });
        break;
      case 'stepMonster_wood':
        this.tone(92 + r() * 18, 0.085, { type: 'triangle', vol: 0.14, slide: 0.66 });
        this.hiss(0.06, { freq: 440 + r() * 100, q: 1.8, vol: 0.08, type: 'bandpass' });
        break;
      case 'door':
        this.tone(95, 0.7, { type: 'sawtooth', vol: 0.1, slide: 0.7, filter: 400, rev: 0.4 });
        this.hiss(0.6, { freq: 300, q: 3, vol: 0.12, sweep: 0.6, rev: 0.3 });
        this.tone(70, 0.25, { type: 'sine', vol: 0.3, delay: 0.55 });
        break;
      case 'alert':
        this.tone(220, 0.35, { type: 'sawtooth', vol: 0.09, filter: 1200, rev: 0.4 });
        this.tone(233, 0.35, { type: 'sawtooth', vol: 0.09, filter: 1200 });
        this.tone(110, 0.6, { type: 'sine', vol: 0.2 });
        break;
      case 'swing':
        this.hiss(0.18, { freq: 900, sweep: 3, q: 2, vol: 0.18 });
        break;
      case 'swing_blade':
        this.hiss(0.16, { freq: 1450, sweep: 2.8, q: 2.4, vol: 0.17 });
        this.tone(2450 + r() * 300, 0.07, { type: 'sine', vol: 0.025, delay: 0.04 });
        break;
      case 'swing_heavy':
        this.hiss(0.26, { freq: 420, sweep: 2.2, q: 1.2, vol: 0.24 });
        this.tone(92, 0.18, { type: 'sawtooth', vol: 0.055, slide: 0.6, filter: 320 });
        break;
      case 'swing_blunt':
        this.hiss(0.2, { freq: 600, sweep: 1.9, q: 1.4, vol: 0.19 });
        this.tone(135, 0.12, { type: 'triangle', vol: 0.06, slide: 0.65 });
        break;
      case 'bow':
        this.tone(160, 0.12, { type: 'triangle', vol: 0.18, slide: 0.6 });
        this.hiss(0.25, { freq: 3000, sweep: 0.4, q: 3, vol: 0.1, delay: 0.03 });
        break;
      case 'crossbow':
        this.hiss(0.06, { freq: 3200, q: 2, vol: 0.22 });
        this.tone(240, 0.08, { type: 'square', vol: 0.11, slide: 0.5, filter: 1600 });
        this.hiss(0.18, { freq: 4200, sweep: 0.45, q: 3, vol: 0.1, delay: 0.02 });
        break;
      case 'ash':
        this.hiss(0.4, { freq: 600, sweep: 2.5, q: 1.5, vol: 0.14 });
        this.tone(140, 0.3, { type: 'sawtooth', vol: 0.06, filter: 600 });
        break;
      case 'hit':
        this.hiss(0.12, { freq: 1800, q: 1, vol: 0.28 });
        this.tone(120, 0.18, { type: 'square', vol: 0.12, slide: 0.5, filter: 900 });
        this.tone(2400 + r() * 600, 0.15, { type: 'triangle', vol: 0.05 });
        break;
      case 'hit_blade':
        this.hiss(0.1, { freq: 2600, sweep: 0.55, q: 1.4, vol: 0.26 });
        this.tone(150, 0.12, { type: 'square', vol: 0.09, slide: 0.5, filter: 1200 });
        [1850, 2720].forEach((f, i) => this.tone(f + r() * 140, 0.18 - i * 0.04, { type: 'triangle', vol: 0.045 - i * 0.012, rev: 0.2 }));
        break;
      case 'hit_heavy':
        this.tone(72, 0.28, { type: 'sine', vol: 0.34, slide: 0.45 });
        this.hiss(0.16, { freq: 1100, sweep: 0.4, q: 0.8, vol: 0.3 });
        this.tone(140, 0.2, { type: 'sawtooth', vol: 0.11, slide: 0.42, filter: 700, rev: 0.28 });
        break;
      case 'hit_blunt':
        this.tone(96, 0.18, { type: 'sine', vol: 0.28, slide: 0.5 });
        this.hiss(0.11, { freq: 860, sweep: 0.5, q: 1.3, vol: 0.24 });
        this.tone(410 + r() * 90, 0.07, { type: 'triangle', vol: 0.08, slide: 0.6 });
        break;
      case 'hit_pierce':
        this.hiss(0.08, { freq: 3800, sweep: 0.4, q: 2.2, vol: 0.25 });
        this.tone(185, 0.1, { type: 'triangle', vol: 0.14, slide: 0.45 });
        this.tone(3100 + r() * 400, 0.09, { type: 'sine', vol: 0.035 });
        break;
      case 'hurt':
        this.hiss(0.14, { freq: 900, q: 1, vol: 0.26 });
        this.tone(200, 0.25, { type: 'sawtooth', vol: 0.1, slide: 0.6, filter: 800 });
        break;
      case 'block':
        this.tone(1800, 0.3, { type: 'triangle', vol: 0.1, rev: 0.3 });
        this.tone(2650, 0.22, { type: 'sine', vol: 0.07 });
        this.hiss(0.05, { freq: 4000, q: 2, vol: 0.15 });
        break;
      case 'heal':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.5, { type: 'sine', vol: 0.08, delay: i * 0.07, rev: 0.5 }));
        break;
      case 'death':
        this.tone(140, 0.6, { type: 'sawtooth', vol: 0.1, slide: 0.4, filter: 700, rev: 0.4 });
        this.hiss(0.9, { freq: 500, sweep: 0.3, vol: 0.12, rev: 0.3 });
        break;
      case 'heroDeath':
        this.duckFor(2);
        [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.9, { type: 'triangle', vol: 0.1, delay: i * 0.28, rev: 0.6 }));
        break;
      case 'heroDown':
        this.duckFor(1.2);
        this.tone(98, 0.5, { type: 'sine', vol: 0.2, slide: 0.55 });
        [349, 262].forEach((f, i) => this.tone(f, 0.8, { type: 'triangle', vol: 0.09, delay: 0.12 + i * 0.3, rev: 0.6 }));
        break;
      case 'raise':
        [262, 330, 392, 523].forEach((f, i) => this.tone(f, 0.55, { type: 'triangle', vol: 0.07, delay: i * 0.09, rev: 0.5 }));
        break;
      case 'spell_ember':
        this.hiss(0.8, { freq: 400, sweep: 4, q: 0.8, vol: 0.22, rev: 0.3 });
        this.tone(90, 0.6, { type: 'sawtooth', vol: 0.1, slide: 1.6, filter: 900 });
        break;
      case 'spell_frost':
        [1568, 2093, 2637, 3136].forEach((f, i) => this.tone(f, 0.7, { type: 'sine', vol: 0.05, delay: i * 0.05, rev: 0.7 }));
        this.hiss(0.6, { freq: 7000, q: 2, vol: 0.06 });
        break;
      case 'spell_storm':
        this.hiss(0.08, { freq: 5000, q: 0.6, vol: 0.4 });
        this.hiss(0.9, { freq: 200, type: 'lowpass', vol: 0.35, delay: 0.05, rev: 0.6 });
        this.tone(55, 0.8, { type: 'sawtooth', vol: 0.12, filter: 300, delay: 0.05 });
        break;
      case 'spell_grove':
        [587, 740, 880, 1175].forEach((f, i) => this.tone(f, 0.8, { type: 'triangle', vol: 0.06, delay: i * 0.09, rev: 0.6 }));
        this.hiss(0.6, { freq: 2500, q: 0.6, vol: 0.05 });
        break;
      case 'spell_wind':
        this.hiss(0.75, { freq: 650, sweep: 2.8, q: 1.8, vol: 0.2, attack: 0.08, rev: 0.5 });
        this.hiss(0.55, { freq: 1800, sweep: 0.4, q: 2.2, vol: 0.12, delay: 0.12, rev: 0.4 });
        break;
      case 'spell_kindle':
        this.tone(220, 0.45, { type: 'triangle', vol: 0.12, slide: 1.9, filter: 1400, rev: 0.4 });
        this.hiss(0.45, { freq: 700, sweep: 3.2, q: 1.1, vol: 0.14, attack: 0.04, rev: 0.35 });
        break;
      case 'spell_lance':
        this.tone(2400, 0.22, { type: 'sine', vol: 0.09, slide: 0.45, rev: 0.4 });
        this.hiss(0.24, { freq: 5200, sweep: 0.35, q: 2.4, vol: 0.18, rev: 0.3 });
        break;
      case 'resist':
        [660, 990].forEach((f, i) => this.tone(f, 0.28, { type: 'sine', vol: 0.07, delay: i * 0.04, rev: 0.45 }));
        this.hiss(0.14, { freq: 3800, q: 3, vol: 0.06 });
        break;
      case 'thaw':
        this.hiss(0.18, { freq: 4400, sweep: 0.4, q: 2.5, vol: 0.1 });
        for (let i = 0; i < 4; i++) this.tone(1900 + r() * 900, 0.08, { type: 'sine', vol: 0.035, delay: i * 0.04 });
        break;
      case 'buff':
        [440, 554, 659].forEach((f, i) => this.tone(f, 0.36, { type: 'triangle', vol: 0.06, delay: i * 0.05, rev: 0.45 }));
        break;
      case 'battle_cry':
        this.duckFor(0.8);
        this.tone(147, 0.5, { type: 'sawtooth', vol: 0.11, slide: 1.25, filter: 900, rev: 0.45 });
        this.tone(220, 0.48, { type: 'triangle', vol: 0.09, slide: 1.2, delay: 0.06, rev: 0.5 });
        this.hiss(0.35, { freq: 900, sweep: 1.8, q: 1.2, vol: 0.12 });
        break;
      case 'rune_aegis':
        this.duckFor(0.8);
        [392, 587, 784, 1175].forEach((f, i) => this.tone(f, 0.65, { type: 'sine', vol: 0.07, delay: i * 0.05, rev: 0.65 }));
        this.hiss(0.5, { freq: 4800, q: 2.2, vol: 0.06, attack: 0.06, rev: 0.5 });
        break;
      case 'enemyTurn':
        this.tone(73, 0.65, { type: 'sawtooth', vol: 0.08, slide: 0.72, filter: 320, rev: 0.5 });
        this.tone(110, 0.55, { type: 'triangle', vol: 0.05, slide: 0.85, delay: 0.08, rev: 0.5 });
        break;
      case 'round':
        this.tone(294, 0.4, { type: 'triangle', vol: 0.06, rev: 0.55 });
        this.tone(440, 0.5, { type: 'sine', vol: 0.045, delay: 0.08, rev: 0.6 });
        break;
      case 'freeze':
        this.hiss(0.5, { freq: 6000, sweep: 0.5, q: 3, vol: 0.12 });
        this.tone(3000, 0.4, { type: 'sine', vol: 0.04, rev: 0.5 });
        break;
      case 'trap_pit':
        this.hiss(0.7, { freq: 300, sweep: 0.3, vol: 0.3, type: 'lowpass', rev: 0.4 });
        this.tone(70, 0.4, { vol: 0.35, delay: 0.4 });
        break;
      case 'trap_spear':
        for (let i = 0; i < 3; i++) this.hiss(0.08, { freq: 3500, q: 4, vol: 0.2, delay: i * 0.05 });
        this.tone(900, 0.2, { type: 'square', vol: 0.06, filter: 2500 });
        break;
      case 'trap_glyph':
        this.hiss(1, { freq: 300, sweep: 5, q: 0.7, vol: 0.3, rev: 0.4 });
        this.tone(60, 0.8, { type: 'sawtooth', vol: 0.15, filter: 400 });
        break;
      case 'search':
        for (let i = 0; i < 3; i++) this.hiss(0.1, { freq: 1500 + i * 300, q: 3, vol: 0.06, delay: i * 0.12 });
        break;
      case 'found':
        this.tone(659, 0.15, { type: 'triangle', vol: 0.1 });
        this.tone(988, 0.3, { type: 'triangle', vol: 0.1, delay: 0.1, rev: 0.4 });
        break;
      case 'disarm':
        this.tone(1200, 0.05, { type: 'square', vol: 0.06, filter: 3000 });
        this.tone(800, 0.05, { type: 'square', vol: 0.06, delay: 0.1, filter: 3000 });
        this.tone(600, 0.2, { type: 'triangle', vol: 0.1, delay: 0.2 });
        break;
      case 'chest':
        this.tone(140, 0.4, { type: 'sawtooth', vol: 0.07, slide: 1.4, filter: 600 });
        this.hiss(0.35, { freq: 500, q: 2, vol: 0.1 });
        break;
      case 'gold':
        for (let i = 0; i < 6; i++) this.tone(1800 + r() * 1600, 0.12, { type: 'triangle', vol: 0.05, delay: i * 0.05 + r() * 0.03 });
        break;
      case 'drop':
        this.tone(440, 0.3, { type: 'triangle', vol: 0.08, slide: 0.5 });
        break;
      case 'coins':
        // a spill of coins: clinks that crowd together and settle, each a pair of inharmonic partials
        for (let i = 0; i < 10; i++) {
          const at = 0.03 + Math.pow(i / 10, 0.8) * 0.42 + r() * 0.02;
          const f = 2300 + r() * 1900;
          const v = 0.045 * (1 - i / 14);
          this.tone(f, 0.09 + r() * 0.06, { type: 'sine', vol: v, delay: at });
          this.tone(f * 1.48, 0.06, { type: 'sine', vol: v * 0.5, delay: at });
          this.hiss(0.02, { freq: 6500, q: 4, vol: v * 1.4, delay: at });
        }
        break;
      case 'glass':
        // a flask shattering: a bright crack, glass tinkling down, a dull thud under it
        this.hiss(0.16, { freq: 5200, q: 0.8, vol: 0.24, sweep: 0.6 });
        this.tone(95, 0.16, { type: 'sine', vol: 0.18, slide: 0.6 });
        for (let i = 0; i < 9; i++) this.tone(3200 + r() * 3600, 0.05 + r() * 0.12, { type: 'sine', vol: 0.03 + r() * 0.025, delay: 0.02 + r() * 0.3 });
        break;
      case 'smoke':
        // a soft clay pop, then a long hiss of smoke rolling out
        this.tone(140, 0.12, { type: 'sine', vol: 0.18, slide: 0.5 });
        this.hiss(0.08, { freq: 900, q: 0.8, vol: 0.14 });
        this.hiss(1.4, { freq: 1400, sweep: 0.25, q: 0.5, vol: 0.12, attack: 0.15, delay: 0.04, rev: 0.4 });
        break;
      case 'crit':
        // a crushing blow: a deep thump, a crack, and a short ring of struck steel
        this.tone(78, 0.35, { type: 'sine', vol: 0.32, slide: 0.45 });
        this.hiss(0.09, { freq: 2600, q: 0.7, vol: 0.32 });
        this.tone(160, 0.22, { type: 'square', vol: 0.08, slide: 0.5, filter: 1100 });
        [1320, 1980, 2970].forEach((f, i) => this.tone(f + r() * 30, 0.5 - i * 0.1, { type: 'triangle', vol: 0.05 - i * 0.012, delay: 0.015, rev: 0.4 }));
        break;
      case 'scroll':
        // parchment catching fire: a whoosh of flame and crackles as it burns away
        this.hiss(0.7, { freq: 500, sweep: 3.5, q: 0.9, vol: 0.18, attack: 0.05, rev: 0.3 });
        for (let i = 0; i < 7; i++) this.hiss(0.015, { freq: 3000 + r() * 2500, q: 3, vol: 0.09, delay: 0.08 + r() * 0.55 });
        this.tone(220, 0.4, { type: 'sawtooth', vol: 0.04, slide: 1.8, filter: 1200 });
        break;
      case 'spawn':
        this.hiss(0.9, { freq: 150, sweep: 6, q: 1.5, vol: 0.2, rev: 0.6 });
        this.tone(55, 0.9, { type: 'sawtooth', vol: 0.1, filter: 300 });
        break;
      case 'free':
      case 'seal':
        this.duckFor(1.6);
        [392, 494, 587, 784].forEach((f, i) => this.tone(f, 1.2, { type: 'triangle', vol: 0.08, delay: i * 0.1, rev: 0.7 }));
        break;
      case 'escape':
        [523, 659, 784].forEach((f, i) => this.tone(f, 0.4, { type: 'triangle', vol: 0.08, delay: i * 0.12 }));
        break;
      case 'cleave':
        this.hiss(0.2, { freq: 1200, sweep: 3, q: 2, vol: 0.2 });
        this.tone(330, 0.2, { type: 'square', vol: 0.06, filter: 1500 });
        break;
      case 'boss':
        this.duckFor(2.5);
        this.tone(41, 2, { type: 'sawtooth', vol: 0.25, filter: 300, rev: 0.6 });
        this.tone(61.7, 2, { type: 'sawtooth', vol: 0.15, filter: 300 });
        this.hiss(2, { freq: 120, type: 'lowpass', vol: 0.3, rev: 0.4 });
        break;
      case 'holy':
        [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.9, { type: 'sine', vol: 0.07, delay: i * 0.04, rev: 0.8 }));
        this.hiss(0.6, { freq: 2000, sweep: 0.5, vol: 0.1 });
        break;
      case 'victory':
        this.duckFor(4);
        [
          [262, 330, 392],
          [294, 370, 440],
          [330, 415, 494],
          [392, 494, 587, 784],
        ].forEach((ch, i) => this.chord(ch, i === 3 ? 2.2 : 0.45, { type: 'triangle', vol: 0.07, delay: i * 0.32, rev: 0.6 }));
        break;
      case 'defeat':
        this.duckFor(4);
        [
          [220, 262, 330],
          [196, 233, 294],
          [175, 208, 262],
          [147, 175, 220],
        ].forEach((ch, i) => this.chord(ch, i === 3 ? 2.5 : 0.7, { type: 'sawtooth', vol: 0.04, delay: i * 0.55, rev: 0.7, filter: 900 }));
        break;
      case 'page':
        this.hiss(0.18, { freq: 3000, sweep: 0.5, q: 0.7, vol: 0.06 });
        break;
      case 'tide':
        // the Ash Tide rises: a low boom far below, a slow breath of wind, a cold beating pair
        this.duckFor(1.8);
        this.tone(46, 1.8, { type: 'sine', vol: 0.34, slide: 0.7, attack: 0.04, rev: 0.6 });
        this.tone(69, 1.4, { type: 'sawtooth', vol: 0.06, slide: 0.75, filter: 260, attack: 0.08 });
        this.hiss(2.2, { freq: 180, type: 'lowpass', vol: 0.22, attack: 0.3, rev: 0.5 });
        this.hiss(1.8, { freq: 900, sweep: 0.3, q: 0.8, vol: 0.05, attack: 0.5, delay: 0.2, rev: 0.6 });
        this.tone(110, 1.6, { type: 'triangle', vol: 0.04, delay: 0.3, filter: 500, rev: 0.6 });
        this.tone(116.5, 1.6, { type: 'triangle', vol: 0.04, delay: 0.3, filter: 500 });
        break;
      case 'ebb':
        // the tide falls back: a soft, rising breath with a warm glint
        this.hiss(1.1, { freq: 300, sweep: 3, q: 0.7, vol: 0.06, attack: 0.3, rev: 0.5 });
        [392, 587].forEach((f, i) => this.tone(f, 0.9, { type: 'sine', vol: 0.035, delay: 0.15 + i * 0.12, rev: 0.6 }));
        break;
      case 'stir':
        // something moving far off in the dark: a distant scrape and a dragging step
        this.hiss(0.6, { freq: 700 + r() * 200, sweep: 0.6, q: 2.5, vol: 0.05, attack: 0.15, rev: 0.8 });
        this.hiss(0.35, { freq: 380, q: 1.6, vol: 0.05, type: 'bandpass', delay: 0.55, attack: 0.05, rev: 0.8 });
        this.tone(62, 0.5, { type: 'sine', vol: 0.08, delay: 0.6, rev: 0.6 });
        break;
      case 'rumble':
        // stone grinding: a deep rolling roar with grit falling through it
        this.tone(38, 1.4, { type: 'sawtooth', vol: 0.16, filter: 140, attack: 0.1, rev: 0.4 });
        this.hiss(1.5, { freq: 120, type: 'lowpass', vol: 0.4, attack: 0.12, rev: 0.4 });
        for (let i = 0; i < 6; i++) this.hiss(0.05, { freq: 1500 + r() * 1500, q: 2, vol: 0.06, delay: 0.2 + r() * 1.0 });
        break;
      case 'cart':
        // iron wheels on iron rails: a rolling clatter that rushes past and away
        this.hiss(1.6, { freq: 500, sweep: 0.5, q: 1.2, vol: 0.2, attack: 0.2, rev: 0.4 });
        this.tone(55, 1.5, { type: 'sawtooth', vol: 0.1, slide: 0.6, filter: 300, attack: 0.15 });
        for (let i = 0; i < 12; i++) this.tone(900 + r() * 300, 0.04, { type: 'square', vol: 0.025 * (1 - i / 14), delay: 0.1 + i * 0.11, filter: 2200 });
        this.hiss(0.3, { freq: 5000, q: 3, vol: 0.06, delay: 0.5, sweep: 0.5 });
        break;
      case 'erupt':
        // a vent bursts: a thump, a roar of flame, crackling embers
        this.tone(52, 0.7, { type: 'sine', vol: 0.36, slide: 0.5 });
        this.hiss(1.4, { freq: 350, sweep: 3, q: 0.7, vol: 0.32, attack: 0.04, rev: 0.4 });
        this.hiss(0.9, { freq: 160, type: 'lowpass', vol: 0.3 });
        for (let i = 0; i < 10; i++) this.hiss(0.02, { freq: 2500 + r() * 3000, q: 3, vol: 0.07, delay: 0.2 + r() * 1.1 });
        break;
      case 'kindle':
        // fire caught: a soft whump and a rising roar of flame
        this.tone(80, 0.3, { type: 'sine', vol: 0.22, slide: 1.5 });
        this.hiss(1.0, { freq: 300, sweep: 4, q: 0.8, vol: 0.2, attack: 0.06, rev: 0.4 });
        for (let i = 0; i < 6; i++) this.hiss(0.015, { freq: 3000 + r() * 2500, q: 3, vol: 0.07, delay: 0.25 + r() * 0.6 });
        break;
      case 'pray':
        // a held, hushed chord and a small bell
        this.duckFor(1.6);
        [294, 440, 587].forEach((f, i) => this.tone(f, 1.6, { type: 'sine', vol: 0.05, attack: 0.25, delay: i * 0.08, rev: 0.8 }));
        this.tone(1175, 1.2, { type: 'sine', vol: 0.04, delay: 0.5, rev: 0.8 });
        this.tone(1762, 0.8, { type: 'sine', vol: 0.015, delay: 0.5 });
        break;
      case 'splash':
        // water welling up: a low gurgle and a few drops
        this.hiss(1.2, { freq: 400, sweep: 0.5, q: 1.5, vol: 0.14, attack: 0.25, rev: 0.4 });
        for (let i = 0; i < 6; i++) this.tone(500 + r() * 700, 0.08, { type: 'sine', vol: 0.05, slide: 1.8, delay: 0.1 + r() * 0.8 });
        break;
      case 'gloom':
        // darkness creeping in: a cold, falling whisper
        this.hiss(1.4, { freq: 2400, sweep: 0.25, q: 1.2, vol: 0.07, attack: 0.4, rev: 0.7 });
        this.tone(98, 1.4, { type: 'triangle', vol: 0.05, slide: 0.8, attack: 0.4, filter: 400, rev: 0.6 });
        break;
      case 'omen':
        // an ill omen: a glassy shiver and a hollow tone bending down
        this.hiss(0.9, { freq: 5000, sweep: 0.4, q: 4, vol: 0.05, attack: 0.2, rev: 0.8 });
        this.tone(330, 1.2, { type: 'sine', vol: 0.06, slide: 0.94, attack: 0.1, rev: 0.7 });
        this.tone(349, 1.2, { type: 'sine', vol: 0.05, slide: 0.92, attack: 0.1 });
        break;
      case 'fuse':
        // a fuse spitting down to the powder
        this.hiss(0.5, { freq: 3800, q: 2.5, vol: 0.07, attack: 0.02, sweep: 0.8 });
        for (let i = 0; i < 6; i++) this.hiss(0.012, { freq: 4500 + r() * 2500, q: 4, vol: 0.06, delay: r() * 0.45 });
        break;
      case 'blast':
        // a powder barrel: a deep boom, a tearing roar of flame, staves clattering down
        this.duckFor(1.2);
        this.tone(44, 1.1, { type: 'sine', vol: 0.5, slide: 0.45, attack: 0.004, rev: 0.6 });
        this.hiss(0.12, { freq: 2400, q: 0.5, vol: 0.4 });
        this.hiss(1.5, { freq: 320, sweep: 0.35, q: 0.6, vol: 0.38, attack: 0.01, rev: 0.6 });
        this.hiss(1.2, { freq: 130, type: 'lowpass', vol: 0.4, attack: 0.01 });
        for (let i = 0; i < 8; i++) this.tone(180 + r() * 220, 0.06, { type: 'triangle', vol: 0.06, delay: 0.45 + r() * 0.8, filter: 1400 });
        break;
      case 'chain':
        // a chain letting go: links rattling through a ring
        for (let i = 0; i < 7; i++) this.tone(1500 + r() * 900, 0.05, { type: 'triangle', vol: 0.045 * (1 - i / 9), delay: i * 0.035, filter: 3500 });
        this.hiss(0.25, { freq: 4200, q: 3, vol: 0.05 });
        break;
      case 'crash':
        // iron and candles hitting stone: a thud, a clang that rings off, grit
        this.tone(62, 0.5, { type: 'sine', vol: 0.4, slide: 0.55 });
        this.hiss(0.2, { freq: 1600, q: 0.7, vol: 0.3 });
        [410, 655, 990, 1460].forEach((f, i) => this.tone(f + r() * 20, 1.1 - i * 0.18, { type: 'triangle', vol: 0.05 - i * 0.008, delay: 0.01, rev: 0.6 }));
        this.hiss(0.9, { freq: 220, type: 'lowpass', vol: 0.2, delay: 0.05, rev: 0.4 });
        for (let i = 0; i < 6; i++) this.hiss(0.03, { freq: 2000 + r() * 2000, q: 2, vol: 0.05, delay: 0.1 + r() * 0.5 });
        break;
      case 'lever':
        // a heavy iron lever thrown: a grinding swing, then a clunk as it locks
        this.hiss(0.35, { freq: 700, sweep: 1.8, q: 2, vol: 0.09 });
        this.tone(90, 0.18, { type: 'square', vol: 0.12, delay: 0.38, filter: 500 });
        this.tone(58, 0.3, { type: 'sine', vol: 0.3, delay: 0.38 });
        this.tone(1240, 0.25, { type: 'triangle', vol: 0.04, delay: 0.39, rev: 0.4 });
        break;
      case 'gate':
        // the portcullis winched up: chains ratcheting through a pawl, iron grating on stone
        for (let i = 0; i < 12; i++) {
          this.tone(260 + r() * 60, 0.04, { type: 'square', vol: 0.05, delay: i * 0.1, filter: 1600 });
          this.hiss(0.03, { freq: 2600, q: 3, vol: 0.06, delay: i * 0.1 + 0.01 });
        }
        this.hiss(1.3, { freq: 380, q: 1.5, vol: 0.1, attack: 0.1, rev: 0.5 });
        this.tone(48, 1.2, { type: 'sawtooth', vol: 0.06, filter: 160, attack: 0.1 });
        break;
      case 'gateDown':
        // it drops: a rush of chain and a slam of iron bars into the sill
        this.hiss(0.35, { freq: 1800, sweep: 0.5, q: 1, vol: 0.12 });
        this.tone(52, 0.6, { type: 'sine', vol: 0.45, delay: 0.3, slide: 0.6 });
        [620, 930, 1390].forEach((f, i) => this.tone(f, 0.8 - i * 0.15, { type: 'triangle', vol: 0.05, delay: 0.31, rev: 0.6 }));
        break;
      case 'scrape':
        // a stone statue ground across stone: an uneven, gritty drag
        this.hiss(1.3, { freq: 240, q: 1.2, vol: 0.28, attack: 0.08, rev: 0.4 });
        this.tone(41, 1.2, { type: 'sawtooth', vol: 0.12, filter: 120, attack: 0.08 });
        for (let i = 0; i < 9; i++) this.hiss(0.08, { freq: 900 + r() * 900, q: 2, vol: 0.06, delay: 0.05 + i * 0.13 + r() * 0.05 });
        break;
      case 'snap':
        // ropes parting with two cracks, then planks tumbling away into the dark
        this.hiss(0.06, { freq: 3000, q: 1, vol: 0.35 });
        this.hiss(0.06, { freq: 2600, q: 1, vol: 0.3, delay: 0.09 });
        this.tone(140, 0.2, { type: 'triangle', vol: 0.1, slide: 0.5, delay: 0.02 });
        for (let i = 0; i < 6; i++) this.tone(160 + r() * 120, 0.1, { type: 'triangle', vol: 0.06 * (1 - i / 7), delay: 0.35 + i * 0.16, filter: 900, rev: 0.6 });
        break;
      case 'bones':
        // a skeleton falling apart: a dry rattle of bones on stone
        for (let i = 0; i < 12; i++) {
          const at = Math.pow(i / 12, 0.7) * 0.55 + r() * 0.03;
          this.tone(700 + r() * 1300, 0.04, { type: 'triangle', vol: 0.05 * (1 - i / 16), delay: at, filter: 3000 });
          this.hiss(0.02, { freq: 3200, q: 3, vol: 0.05, delay: at });
        }
        this.tone(95, 0.2, { type: 'sine', vol: 0.12, delay: 0.1 });
        break;
      case 'rise':
        // bones knitting together: a rattle that gathers, under a cold rising breath
        this.hiss(1.1, { freq: 500, sweep: 4, q: 1.4, vol: 0.09, attack: 0.3, rev: 0.7 });
        for (let i = 0; i < 10; i++) this.tone(900 + r() * 1100, 0.035, { type: 'triangle', vol: 0.035 + i * 0.003, delay: 0.1 + i * 0.09, filter: 3000 });
        this.tone(147, 1.0, { type: 'sine', vol: 0.05, slide: 1.5, attack: 0.3, rev: 0.6 });
        break;
      case 'crush':
        // bones crushed under a heel: a crunch and splinters
        this.hiss(0.1, { freq: 1400, q: 0.8, vol: 0.3 });
        this.tone(110, 0.15, { type: 'square', vol: 0.08, slide: 0.5, filter: 700 });
        for (let i = 0; i < 6; i++) this.tone(1200 + r() * 1500, 0.03, { type: 'triangle', vol: 0.04, delay: 0.03 + r() * 0.2 });
        break;
      case 'burst':
        // a stone lid shoved aside from within, a snarl, rubble skittering
        this.tone(70, 0.5, { type: 'sawtooth', vol: 0.12, slide: 0.6, filter: 300 });
        this.hiss(0.5, { freq: 450, q: 1.4, vol: 0.25, sweep: 0.6, rev: 0.4 });
        this.tone(56, 0.4, { type: 'sine', vol: 0.32, delay: 0.42 });
        this.tone(190, 0.45, { type: 'sawtooth', vol: 0.08, slide: 0.7, filter: 900, delay: 0.45, rev: 0.4 });
        for (let i = 0; i < 6; i++) this.hiss(0.03, { freq: 1500 + r() * 2000, q: 2, vol: 0.06, delay: 0.45 + r() * 0.4 });
        break;
      case 'chant':
        // a low murmured chant: two voices a dark interval apart, breathing
        this.tone(98, 1.6, { type: 'sawtooth', vol: 0.05, filter: 420, attack: 0.3, rev: 0.7 });
        this.tone(104, 1.6, { type: 'sawtooth', vol: 0.045, filter: 420, attack: 0.35, delay: 0.1 });
        this.tone(147, 1.2, { type: 'triangle', vol: 0.03, attack: 0.4, delay: 0.3, filter: 600, rev: 0.6 });
        this.hiss(1.4, { freq: 700, q: 4, vol: 0.04, attack: 0.4, rev: 0.6 });
        break;
      case 'fizzle':
        // a broken rite: a crack and a hiss dying down
        this.hiss(0.08, { freq: 2600, q: 1, vol: 0.2 });
        this.hiss(1.0, { freq: 1200, sweep: 0.3, q: 0.8, vol: 0.12, attack: 0.02, rev: 0.5 });
        this.tone(220, 0.8, { type: 'sawtooth', vol: 0.04, slide: 0.5, filter: 800 });
        break;
      case 'ward':
        // the sigil turns death aside: a bright struck chime and a shimmering swell
        this.duckFor(1.4);
        this.tone(70, 0.4, { type: 'sine', vol: 0.25, slide: 0.6 });
        [880, 1320, 1760, 2640].forEach((f, i) => this.tone(f, 1.3 - i * 0.2, { type: 'sine', vol: 0.07 - i * 0.012, delay: 0.02 + i * 0.03, rev: 0.8 }));
        this.hiss(0.9, { freq: 6000, q: 2, vol: 0.05, attack: 0.1, sweep: 0.5 });
        break;
      case 'drain':
        // blood drawn off: a wet, falling whisper and a slow low pulse
        this.hiss(0.8, { freq: 900, sweep: 0.35, q: 2.5, vol: 0.12, attack: 0.1, rev: 0.5 });
        this.tone(73, 0.25, { type: 'sine', vol: 0.22, delay: 0.35 });
        this.tone(73, 0.25, { type: 'sine', vol: 0.16, delay: 0.62 });
        break;
      case 'collapse':
        // the hall gives way: a vast boom, a roar of falling stone that goes on, blocks crashing down
        this.duckFor(3);
        this.setCollapse(true);
        this.tone(40, 2.6, { type: 'sine', vol: 0.45, slide: 0.6, attack: 0.02 });
        this.tone(62, 2.0, { type: 'sawtooth', vol: 0.12, slide: 0.7, filter: 200, rev: 0.8 });
        this.hiss(3.2, { freq: 170, type: 'lowpass', vol: 0.36, attack: 0.05, rev: 0.7 });
        this.hiss(2.4, { freq: 700, sweep: 0.4, q: 0.8, vol: 0.08, attack: 0.3, rev: 0.8 });
        for (let i = 0; i < 9; i++) {
          const at = 0.35 + i * 0.22 + r() * 0.12;
          this.tone(70 + r() * 50, 0.35, { type: 'sine', vol: 0.18 * (1 - i / 12), slide: 0.5, delay: at, rev: 0.6 });
          this.hiss(0.1, { freq: 500 + r() * 700, q: 1, vol: 0.12 * (1 - i / 12), delay: at });
        }
        for (let i = 0; i < 14; i++) this.hiss(0.03, { freq: 2000 + r() * 2500, q: 2, vol: 0.04, delay: 0.5 + r() * 2.4 });
        break;
      case 'crack':
        // stone splitting under the feet: a sharp report, a groan, grit falling into the dark
        this.setCollapse(true);
        this.hiss(0.05, { freq: 2600, q: 0.8, vol: 0.32 });
        this.tone(1300 + r() * 300, 0.06, { type: 'square', vol: 0.03, filter: 3000 });
        this.hiss(0.7, { freq: 420, sweep: 0.5, type: 'lowpass', vol: 0.16, delay: 0.03, rev: 0.6 });
        this.tone(52, 1.0, { type: 'sine', vol: 0.26, slide: 0.7, delay: 0.02 });
        this.tone(46, 1.5, { type: 'sawtooth', vol: 0.06, filter: 170, attack: 0.3, delay: 0.15, rev: 0.6 });
        for (let i = 0; i < 8; i++) this.hiss(0.025, { freq: 2200 + r() * 2000, q: 2, vol: 0.04, delay: 0.3 + r() * 1.2, rev: 0.8 });
        break;
      case 'slabFall':
        // slabs breaking away: a grinding lurch, the rush of their fall, a dull thud far below
        this.hiss(0.5, { freq: 260, q: 1.5, vol: 0.24, sweep: 0.6 });
        this.tone(58, 0.5, { type: 'sawtooth', vol: 0.1, filter: 220, slide: 0.8 });
        this.hiss(1.1, { freq: 900, sweep: 0.3, q: 0.9, vol: 0.08, delay: 0.25, attack: 0.1, rev: 0.8 });
        this.tone(38, 1.0, { type: 'sine', vol: 0.3, slide: 0.7, delay: 1.1, rev: 1.2 });
        this.hiss(0.4, { freq: 150, type: 'lowpass', vol: 0.18, delay: 1.1, rev: 1.2 });
        break;
      // the later monsters
      case 'web':
        // a gloom weaver's web: a wet, sticky spit and a soft tearing of threads
        this.hiss(0.25, { freq: 2400, sweep: 0.4, q: 2, vol: 0.12 });
        for (let i = 0; i < 4; i++) this.hiss(0.05, { freq: 3000 + r() * 2000, q: 6, vol: 0.04, delay: 0.12 + i * 0.05 });
        this.tone(220, 0.2, { type: 'triangle', vol: 0.05, slide: 0.6, delay: 0.05 });
        break;
      case 'slam':
        // a hulk's blow throws a hero back: a deep thump and a skid of boots
        this.tone(62, 0.35, { type: 'sine', vol: 0.32, slide: 0.55 });
        this.hiss(0.3, { freq: 700, q: 1, vol: 0.16, sweep: 0.5, delay: 0.08 });
        break;
      case 'chill':
        // a wraith's touch: a thin falling whistle and a breath of frost
        this.tone(1320, 0.6, { type: 'sine', vol: 0.05, slide: 0.5, rev: 0.6 });
        this.hiss(0.6, { freq: 5000, sweep: 0.4, q: 3, vol: 0.08, attack: 0.1 });
        break;
      case 'tumble':
        // a hero scrambling clear: boots on gravel, a stumble and a thud
        this.hiss(0.35, { freq: 800, q: 1, vol: 0.15, sweep: 0.6 });
        for (let i = 0; i < 5; i++) this.hiss(0.04, { freq: 1500 + r() * 1500, q: 1.5, vol: 0.06, delay: 0.05 + i * 0.06 });
        this.tone(105, 0.22, { type: 'sine', vol: 0.24, slide: 0.5, delay: 0.42 });
        this.hiss(0.25, { freq: 300, type: 'lowpass', vol: 0.15, delay: 0.42 });
        break;
      case 'masonryWarn':
        // loose stones above: a creak in the dark and grit pattering down
        this.tone(170, 0.9, { type: 'sawtooth', vol: 0.04, slide: 1.35, filter: 700, attack: 0.3, rev: 0.6 });
        this.tone(64, 0.8, { type: 'sine', vol: 0.12, slide: 0.85, attack: 0.2 });
        for (let i = 0; i < 12; i++) this.hiss(0.02, { freq: 2600 + r() * 2200, q: 2, vol: 0.05, delay: 0.2 + r() * 1.0, rev: 0.5 });
        break;
      case 'masonry':
        // the stones crash down: heavy blows one after another, dust rolling out
        this.duckFor(1.2);
        for (let i = 0; i < 4; i++) {
          const at = 0.28 + i * 0.09 + r() * 0.05;
          this.tone(62 + r() * 30, 0.5, { type: 'sine', vol: 0.32, slide: 0.5, delay: at });
          this.hiss(0.22, { freq: 800 + r() * 600, q: 0.8, vol: 0.22, delay: at });
        }
        this.hiss(0.3, { freq: 2000, sweep: 0.3, q: 1, vol: 0.06 });
        this.hiss(1.4, { freq: 380, type: 'lowpass', vol: 0.12, delay: 0.35, attack: 0.05, rev: 0.6 });
        break;
      case 'settle':
        // rubble settling after the fall
        this.hiss(0.6, { freq: 300, type: 'lowpass', vol: 0.1, attack: 0.03 });
        for (let i = 0; i < 5; i++) this.hiss(0.03, { freq: 1800 + r() * 1500, q: 2, vol: 0.04, delay: 0.1 + r() * 0.5 });
        break;
      case 'lap':
        // the water rising over the stones: slow slaps and its draw back
        for (let i = 0; i < 3; i++) {
          const f = 380 + r() * 180;
          this.hiss(0.45, { freq: f, sweep: 0.55, q: 1.3, vol: 0.09, attack: 0.12, delay: i * 0.42 + r() * 0.1, rev: 0.4 });
        }
        this.tone(150, 0.3, { type: 'sine', vol: 0.06, slide: 0.6, delay: 0.5 });
        break;
      case 'bell':
        // a far bell tolling once
        [1, 2, 2.4, 3, 4.2].forEach((m, i) => this.tone(104 * m, 4 - i * 0.6, { type: 'sine', vol: [0.1, 0.06, 0.045, 0.03, 0.02][i], attack: 0.01, rev: 1 }));
        break;
      case 'offer':
        // a trinket offered: a soft rising shimmer of bells
        [659, 880, 1109, 1319].forEach((f, i) => this.tone(f, 1.0, { type: 'sine', vol: 0.045, attack: 0.05, delay: i * 0.12, rev: 0.8 }));
        this.hiss(1.2, { freq: 5000, q: 2, vol: 0.03, attack: 0.4, rev: 0.6 });
        break;
      // ---- used finds (render/fx/findLooks.ts)
      case 'item_drink':
        // three swallows, then warmth
        for (let i = 0; i < 3; i++) this.tone(210 + i * 40, 0.09, { type: 'sine', vol: 0.16, slide: 1.7, delay: i * 0.12 });
        this.tone(520, 0.5, { type: 'triangle', vol: 0.05, delay: 0.38, rev: 0.5 });
        break;
      case 'item_raise':
        this.tone(392, 0.4, { type: 'triangle', vol: 0.07, slide: 1.5, rev: 0.5 });
        this.hiss(0.4, { freq: 3000, sweep: 1.8, q: 3, vol: 0.05, attack: 0.1, rev: 0.4 });
        break;
      case 'item_cleanse':
        [1319, 1760, 2217].forEach((f, i) => this.tone(f, 0.5, { type: 'sine', vol: 0.045, delay: i * 0.06, rev: 0.7 }));
        this.hiss(0.5, { freq: 5200, sweep: 0.5, q: 1.5, vol: 0.05, rev: 0.4 });
        break;
      case 'item_might':
        this.tone(82, 0.5, { type: 'sawtooth', vol: 0.12, slide: 1.6, filter: 600 });
        this.hiss(0.35, { freq: 500, sweep: 3, q: 1, vol: 0.13, attack: 0.05 });
        break;
      case 'item_insight':
        [988, 1480, 1976].forEach((f, i) => this.tone(f, 0.6, { type: 'sine', vol: 0.045, delay: i * 0.1, rev: 0.8 }));
        break;
      case 'item_vanish':
        this.hiss(0.32, { freq: 700, sweep: 5, q: 3, vol: 0.14, attack: 0.08, rev: 0.4 });
        this.tone(330, 0.3, { type: 'sine', vol: 0.08, slide: 3, rev: 0.5 });
        break;
      case 'item_lock':
        for (let i = 0; i < 3; i++) this.tone(620 + i * 130, 0.12, { type: 'square', vol: 0.05, delay: i * 0.09, filter: 2600, rev: 0.3 });
        this.tone(130, 0.3, { type: 'triangle', vol: 0.14, delay: 0.28 });
        break;
      case 'item_curse':
        this.tone(185, 0.7, { type: 'sawtooth', vol: 0.07, slide: 0.5, filter: 700, rev: 0.6 });
        this.tone(196, 0.7, { type: 'sine', vol: 0.08, slide: 0.5, rev: 0.6 });
        this.hiss(0.6, { freq: 900, sweep: 0.4, q: 3, vol: 0.08, rev: 0.5 });
        break;
      case 'item_sunder':
        this.hiss(0.12, { freq: 2600, sweep: 0.5, q: 1.4, vol: 0.24 });
        for (let i = 0; i < 4; i++) this.tone(1100 + r() * 900, 0.1, { type: 'triangle', vol: 0.05, delay: 0.05 + i * 0.05 });
        break;
      case 'item_pull':
        this.hiss(0.4, { freq: 1800, sweep: 0.3, q: 2.5, vol: 0.13, attack: 0.05 });
        this.tone(440, 0.38, { type: 'sine', vol: 0.09, slide: 0.4, rev: 0.4 });
        break;
      case 'item_charm':
        [622, 740, 932, 740].forEach((f, i) => this.tone(f, 0.35, { type: 'sine', vol: 0.055, slide: 1.06, delay: i * 0.1, rev: 0.7 }));
        break;
      case 'item_acid':
        this.tone(260, 0.2, { type: 'sine', vol: 0.12, slide: 0.5 });
        this.hiss(0.9, { freq: 4600, sweep: 0.6, q: 1.2, vol: 0.12, delay: 0.1 });
        break;
      case 'item_thorns':
        for (let i = 0; i < 5; i++) this.hiss(0.06, { freq: 2200 + r() * 1200, q: 4, vol: 0.13, delay: i * 0.05 });
        this.tone(110, 0.3, { type: 'sawtooth', vol: 0.05, slide: 1.4, filter: 500 });
        break;
      case 'item_force':
        this.tone(190, 0.3, { type: 'square', vol: 0.08, slide: 0.4, filter: 1100, rev: 0.3 });
        this.hiss(0.16, { freq: 1200, sweep: 2.4, q: 1.6, vol: 0.17 });
        break;
      case 'item_quake':
        this.tone(48, 0.9, { type: 'sine', vol: 0.4, slide: 0.6 });
        this.hiss(0.9, { freq: 220, type: 'lowpass', vol: 0.32, rev: 0.4 });
        for (let i = 0; i < 5; i++) this.hiss(0.07, { freq: 900 + r() * 900, q: 2, vol: 0.12, delay: 0.1 + r() * 0.5 });
        break;
      default:
        break;
    }
  }

  /** Stereo-panned physical die bounce clack synced to the 3D dice tray impacts. */
  playDiceClack(intensity: number, pan = 0, kind: 'hero' | 'foe' | 'd6' = 'hero') {
    if (!this.ctx || this.vol.muted) return;
    const k = Math.max(0.12, Math.min(1, intensity));
    const r = Math.random;
    let panner: StereoPannerNode | null = null;
    if (pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      panner.connect(this.sfx);
      this.curDest = panner;
      window.setTimeout(() => panner?.disconnect(), 500);
    } else {
      this.curDest = null;
    }
    try {
      const pitch = kind === 'hero' ? 1.08 : kind === 'foe' ? 0.78 : 0.94;
      this.hiss(0.028 + k * 0.015, { freq: (2600 + r() * 900) * pitch, q: 4.5, vol: 0.15 * k });
      this.tone((390 + r() * 110) * pitch, 0.035 + k * 0.015, { type: 'triangle', vol: 0.11 * k, slide: 0.72 });
      this.tone((1450 + r() * 450) * pitch, 0.025, { type: 'sine', vol: 0.045 * k });
    } finally {
      this.curDest = null;
    }
  }

  // ---------------------------------------------------------------- background

  /**
   * The background of a quest or of the menus, with every layer it plays with: nothing is left
   * over from the last one (the menus after a quest are calm, with no tide drone or collapse).
   */
  setScene(amb: Ambience, o: { intensity?: number; dread?: number; collapse?: boolean; boss?: number } = {}) {
    this.intensity = o.intensity ?? 0;
    this.dread = o.dread ?? 0;
    this.boss = o.boss ?? 0;
    this.collapse = o.collapse ?? false;
    this.startMusic(amb);
  }

  /** Starts the background of a setting, or cross-fades to it, with the layers it has now. */
  startMusic(amb: Ambience) {
    this.wanted = amb;
    if (!this.ctx || !this.scape || this.silent) return;
    // a collapse layer belongs to its setting: another one builds its own
    if (this.scape.ambience !== amb) this.scape.setCollapse(false);
    this.scape.start(amb);
    this.scape.setIntensity(this.intensity);
    this.scape.setDread(this.dread);
    this.scape.setBoss(this.boss);
    this.scape.setCollapse(this.collapse);
    // the setting's generated track, if it has one; until it plays (or if it cannot) the synth carries it
    const tracks = this.tracks;
    if (tracks && tracks.playing !== amb) {
      tracks.setBoss(this.boss);
      void tracks.play(amb).then((ok) => {
        if (this.wanted !== amb) return;
        if (ok && tracks.playing === amb) this.scape?.setMusic(true, tracks.hasCombat);
        else if (!ok && tracks.playing == null) this.scape?.setMusic(false, false);
      });
    } else if (tracks) {
      tracks.setBoss(this.boss);
    }
    if (this.timer == null) {
      const tick = () => {
        if (this.ctx && this.ctx.state === 'running') this.scape?.schedule(this.ctx.currentTime + 1.5);
      };
      this.timer = window.setInterval(tick, 200);
      tick();
    }
  }

  stopMusic() {
    this.wanted = null;
    this.haltMusic();
  }

  private haltMusic() {
    if (this.timer != null) clearInterval(this.timer);
    this.timer = null;
    this.scape?.stop();
    this.scape?.setMusic(false, false);
    this.tracks?.stop();
  }

  /** 0 = exploring, 1 = foes in sight. */
  setIntensity(v: number) {
    this.intensity = v;
    this.scape?.setIntensity(v);
    this.tracks?.setIntensity(v);
  }

  /** A collapse under way (a hall coming down): a tense layer over the background. */
  private setCollapse(on: boolean) {
    this.collapse = on;
    this.scape?.setCollapse(on);
  }

  /** The Ash Tide's level (0–3): a darker drone under the background as it rises. */
  setDread(level: number) {
    this.dread = level;
    this.scape?.setDread(level);
  }

  /** Boss encounter intensity (0 = none, 1 = engaged, 2 = Phase 2). */
  setBoss(level: number) {
    const lv = Math.max(0, Math.min(2, Math.round(level)));
    this.boss = lv;
    this.scape?.setBoss(lv);
    this.tracks?.setBoss(lv);
  }
}

/** The background's level at full music volume. */
const MUSIC_LEVEL = 0.9;

export const audio = new AudioEngine();
