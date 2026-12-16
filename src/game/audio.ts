// Procedural audio: every sound is synthesised with Web Audio (no files).
// Buses: master → music (ambience + score) and sfx. The score has two layers,
// "explore" (a slow minor pad with a sparse arpeggio) and "combat" (a low
// pulse and drums) cross-faded by intensity; it ducks under fanfares.

type Wave = OscillatorType;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private duck!: GainNode;
  private combatGain!: GainNode;
  private exploreGain!: GainNode;
  private noise!: AudioBuffer;
  private reverb!: ConvolverNode;
  private wet!: GainNode;
  private musicOn = false;
  private timer: number | null = null;
  private beat = 0;
  private nextTime = 0;
  private vol = { music: 0.5, sfx: 0.8, muted: false };
  private intensity = 0;
  private theme = 0;

  /** Must be called from a user gesture the first time. */
  /** True once the browser lets the audio context run. */
  get running() {
    return this.ctx?.state === 'running';
  }

  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      this.build();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private build() {
    const c = this.ctx!;
    this.master = c.createGain();
    this.master.connect(c.destination);
    this.music = c.createGain();
    this.duck = c.createGain();
    this.music.connect(this.duck).connect(this.master);
    this.sfx = c.createGain();
    this.sfx.connect(this.master);
    this.exploreGain = c.createGain();
    this.combatGain = c.createGain();
    this.combatGain.gain.value = 0;
    this.exploreGain.connect(this.music);
    this.combatGain.connect(this.music);
    // white noise buffer
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // a cheap vault reverb: decaying noise impulse
    this.reverb = c.createConvolver();
    const len = c.sampleRate * 2.6;
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    this.reverb.buffer = ir;
    this.wet = c.createGain();
    this.wet.gain.value = 0.28;
    this.reverb.connect(this.wet).connect(this.master);
    this.applyVolumes();
  }

  setVolumes(music: number, sfx: number, muted: boolean) {
    this.vol = { music, sfx, muted };
    this.applyVolumes();
  }

  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.muted ? 0 : 1, t, 0.05);
    this.music.gain.setTargetAtTime(this.vol.music * 0.55, t, 0.1);
    this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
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
    g.connect(o.dest ?? this.sfx);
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
    src.connect(f).connect(g).connect(o.dest ?? this.sfx);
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

  play(name: string) {
    if (!this.ctx || this.vol.muted) return;
    const r = Math.random;
    switch (name) {
      case 'click':
        this.tone(880, 0.05, { type: 'triangle', vol: 0.08 });
        break;
      case 'select':
        this.tone(523, 0.12, { type: 'triangle', vol: 0.12 });
        this.tone(784, 0.16, { type: 'triangle', vol: 0.09, delay: 0.05 });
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
      case 'stepMonster':
        this.hiss(0.09, { freq: 260 + r() * 80, q: 1.2, vol: 0.13, type: 'lowpass' });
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
      case 'bow':
        this.tone(160, 0.12, { type: 'triangle', vol: 0.18, slide: 0.6 });
        this.hiss(0.25, { freq: 3000, sweep: 0.4, q: 3, vol: 0.1, delay: 0.03 });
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
      default:
        break;
    }
  }

  // ---------------------------------------------------------------- score & ambience

  /** theme: 0 title, 1+ quest index (changes key and tempo slightly). */
  startMusic(theme: number) {
    this.theme = theme;
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.beat = 0;
    this.startAmbience();
    const tick = () => {
      if (!this.ctx || !this.musicOn) return;
      while (this.nextTime < this.ctx.currentTime + 0.3) {
        this.scheduleBeat(this.nextTime);
        this.nextTime += this.beatLen();
        this.beat++;
      }
    };
    this.timer = window.setInterval(tick, 100);
    tick();
  }

  stopMusic() {
    this.musicOn = false;
    if (this.timer != null) clearInterval(this.timer);
    this.timer = null;
    this.stopAmbience();
  }

  /** 0 = exploring, 1 = foes in sight. */
  setIntensity(v: number) {
    this.intensity = v;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.combatGain.gain.setTargetAtTime(v * 0.9, t, 1.2);
    this.exploreGain.gain.setTargetAtTime(1 - v * 0.45, t, 1.2);
  }

  private beatLen() {
    return 60 / (this.intensity > 0.5 ? 84 : 66) / 2; // eighth notes
  }

  private scheduleBeat(t: number) {
    const c = this.ctx!;
    const roots = [62, 58, 60, 57]; // D, Bb, C, A (minor-ish progression), MIDI
    const shift = [0, 0, -2, 1, -1, 2, -3][this.theme % 7];
    const bar = Math.floor(this.beat / 16) % roots.length;
    const step = this.beat % 16;
    const root = roots[bar] + shift;
    const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
    const at = (fn: () => void) => {
      const delay = t - c.currentTime;
      window.setTimeout(fn, Math.max(0, delay * 1000 - 5));
    };
    // pad at the start of each bar
    if (step === 0) {
      const minor = bar === 3 ? [0, 4, 7] : [0, 3, 7];
      for (const iv of minor) {
        const f = midi(root - 12 + iv);
        at(() => this.pad(f, this.beatLen() * 16, this.exploreGain));
      }
      at(() => this.tone(midi(root - 24), this.beatLen() * 16, { type: 'sine', vol: 0.16, attack: 1, dest: this.exploreGain }));
    }
    // sparse arpeggio
    const arp = [0, 7, 12, 15, 12, 7, 3, 7];
    if (step % 2 === 0 && Math.random() < 0.55) {
      const n = root + arp[(step / 2) % arp.length];
      at(() => this.tone(midi(n), 0.9, { type: 'triangle', vol: 0.045, attack: 0.02, dest: this.exploreGain, rev: 0.6 }));
    }
    // combat layer: pulse bass and a low drum
    if (step % 2 === 0) at(() => this.tone(midi(root - 24), 0.22, { type: 'sawtooth', vol: 0.12, filter: 260, dest: this.combatGain }));
    if (step % 8 === 0 || step === 11)
      at(() => {
        this.tone(58, 0.35, { type: 'sine', vol: 0.5, slide: 0.5, dest: this.combatGain });
        this.hiss(0.1, { freq: 160, type: 'lowpass', vol: 0.25, dest: this.combatGain });
      });
    if (step % 4 === 2) at(() => this.hiss(0.05, { freq: 7000, q: 1, vol: 0.05, dest: this.combatGain }));
  }

  private pad(freq: number, dur: number, dest: AudioNode) {
    const c = this.ctx!;
    const t = c.currentTime;
    const g = c.createGain();
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.035, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.05);
    for (const det of [-7, 7]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      o.detune.value = det;
      o.connect(f);
      o.start(t);
      o.stop(t + dur * 1.1);
    }
    f.connect(g).connect(dest);
    const s = c.createGain();
    s.gain.value = 0.5;
    g.connect(s).connect(this.reverb);
  }

  private amb: { src: AudioBufferSourceNode; lfo: OscillatorNode; drip: number } | null = null;
  private startAmbience() {
    const c = this.ctx!;
    if (this.amb) return;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 220;
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain).connect(f.frequency);
    const g = c.createGain();
    g.gain.value = 0.12;
    src.connect(f).connect(g).connect(this.music);
    src.start();
    lfo.start();
    const drip = window.setInterval(() => {
      if (Math.random() < 0.35) this.tone(1400 + Math.random() * 900, 0.12, { vol: 0.03, slide: 0.6, dest: this.music, rev: 0.9 });
    }, 1700);
    this.amb = { src, lfo, drip };
  }

  private stopAmbience() {
    if (!this.amb) return;
    try {
      this.amb.src.stop();
      this.amb.lfo.stop();
    } catch {
      /* already stopped */
    }
    clearInterval(this.amb.drip);
    this.amb = null;
  }
}

export const audio = new AudioEngine();
