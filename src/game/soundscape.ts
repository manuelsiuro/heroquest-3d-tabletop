// The background of the game, all synthesised: a sub-bass drone, beds of wind
// and rumble, far-off events (drips, groans, metal), a slow low motif, and a
// combat layer of war drums and a heartbeat. Each quest setting has a preset;
// the presets, the layers and the far-off sounds are in ambience/.
//
// Every sound is scheduled at an absolute time, so the same code plays live
// (schedule() called from a timer) and renders offline (dev/audio.html).

import { commonSounds, EXTRA_SOUNDS, type FarSound, type HitOptions, type Player, type VoiceOptions } from './ambience/farSounds';
import { type BossLayer, buildBeds, buildBoss, buildCollapse, buildTide, fadeLayer, type Layer, type Rig, type TideLayer } from './ambience/layers';
import { type Ambience, midi, type Preset, PRESETS } from './ambience/presets';

/** Slow phrases in the Phrygian mode, in semitones above the motif's base note. */
const PHRASES = [
  [0, 1, 0, -2],
  [7, 8, 7, 5, 3],
  [0, 3, 1, 0],
  [5, 3, 1, 0],
  [0, -4, -5],
  [12, 8, 7],
  [3, 1, 0, -2, 0],
];

/** Output level after the compressor. */
const TRIM = 0.5;
/** The synth bed's level while a generated music track plays over it (see music.ts). */
const BED_UNDER_MUSIC = 0.3;

/** A dark, long vault reverb: noise that decays and loses its highs as it goes. */
export function darkReverb(ctx: BaseAudioContext, rand: () => number = Math.random, seconds = 4.2): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let y = 0;
    for (let i = 0; i < len; i++) {
      const k = i / len;
      // one-pole low-pass whose cutoff falls from about 5 kHz to about 300 Hz
      const a = 0.5 * Math.pow(1 - k, 2.2) + 0.04;
      y += a * ((rand() * 2 - 1) - y);
      // a short pre-delay, then the decay
      const pre = Math.min(1, i / (ctx.sampleRate * 0.02));
      data[i] = y * pre * Math.pow(1 - k, 2.8);
    }
  }
  return ir;
}

/**
 * A note's loudness over time: up to `vol` in `attack`, then down to silence by `dur`; with a
 * `release`, held flat and let go linearly over its last `release` seconds, else an exponential fall.
 */
function envelope(gain: AudioParam, t: number, attack: number, dur: number, vol: number, release?: number) {
  gain.setValueAtTime(0.0001, t);
  if (release) {
    gain.linearRampToValueAtTime(vol, t + attack);
    gain.setValueAtTime(vol, Math.max(t + attack, t + dur - release));
    gain.linearRampToValueAtTime(0.0001, t + dur);
  } else {
    gain.exponentialRampToValueAtTime(vol, t + attack);
    gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
}

export class Soundscape {
  private bus: GainNode;
  private explore: GainNode;
  private combat: GainNode;
  private bossOut: GainNode;
  private rig: Rig;
  private beds: Layer | null = null;
  private tide: TideLayer | null = null;
  private quake: Layer | null = null;
  private bossLayer: BossLayer | null = null;
  /** Where one-shot voices of the current setting go, dry and to the reverb; faded with its beds. */
  private shots: GainNode;
  private shotSend: GainNode;
  private lastRiser = -100;
  private player: Player;
  /** The setting's far-off sounds, each with the time it is next due. */
  private events: Array<{ next: number; sound: FarSound }> = [];
  private amb: Ambience | null = null;
  private preset: Preset = PRESETS.title;
  private intensity = 0;
  private boss = 0;
  private combatUntil = 0;
  private beatT = 0;
  private step = 0;
  private lastPhrase = -1;
  /** A generated track plays over this background: the bed is low and the motif is silent. */
  private withMusic = false;
  /** The generated combat loop has taken over from the synth drums. */
  private loopDrums = false;

  /**
   * @param out     where the dry background goes (the music volume)
   * @param send    where reverb sends go (a gain in front of the shared reverb)
   * @param rand    random source (seeded for offline renders)
   */
  constructor(private ctx: BaseAudioContext, out: AudioNode, private send: AudioNode, private rand: () => number = Math.random) {
    const c = ctx;
    this.bus = c.createGain();
    // darken the whole background: roll the highs off, then glue it together
    const shelf = c.createBiquadFilter();
    shelf.type = 'highshelf';
    shelf.frequency.value = 2600;
    shelf.gain.value = -12;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5200;
    lp.Q.value = 0.5;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.03;
    comp.release.value = 0.4;
    // the compressor adds make-up gain of its own: feed it gently, then set the level
    this.bus.gain.value = 0.5;
    const trim = c.createGain();
    trim.gain.value = TRIM;
    this.bus.connect(shelf).connect(lp).connect(comp).connect(trim).connect(out);
    this.explore = c.createGain();
    this.combat = c.createGain();
    this.combat.gain.value = 0;
    this.explore.connect(this.bus);
    // the combat layer goes round the compressor, so the drums land on top of the drone
    const drumLp = c.createBiquadFilter();
    drumLp.type = 'lowpass';
    drumLp.frequency.value = 2400;
    const drumOut = c.createGain();
    drumOut.gain.value = 1.5;
    this.combat.connect(drumLp).connect(drumOut).connect(out);
    // boss accents route straight to `out` so Phase-2 tension cuts over generated .ogg tracks
    this.bossOut = c.createGain();
    this.bossOut.gain.value = 0.85;
    this.bossOut.connect(out);
    const noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = rand() * 2 - 1;
    this.rig = { c, noise, send, rand };
    this.player = { voice: (...a) => this.voice(...a), hit: (...a) => this.hit(...a), r: rand };
    [this.shots, this.shotSend] = this.newShots();
  }

  private newShots(): [GainNode, GainNode] {
    const dry = this.ctx.createGain();
    dry.connect(this.explore);
    const wet = this.ctx.createGain();
    wet.connect(this.send);
    return [dry, wet];
  }

  get ambience() {
    return this.amb;
  }

  /** Starts (or cross-fades to) the background of a setting. */
  start(amb: Ambience) {
    if (this.amb === amb) return;
    const t = this.ctx.currentTime;
    this.fadeBeds(t);
    this.amb = amb;
    this.preset = PRESETS[amb];
    this.beds = buildBeds(this.rig, this.explore, this.preset, t);
    this.events = this.settingSounds().map((sound) => {
      const first = typeof sound.first === 'number' ? sound.first : this.between(sound.first);
      return { next: t + first, sound };
    });
    this.beatT = t + 0.2;
    this.step = 0;
  }

  stop() {
    if (!this.amb) return;
    this.setCollapse(false);
    this.setBoss(0);
    this.fadeBeds(this.ctx.currentTime);
    this.amb = null;
    this.events = [];
    this.stopTide(this.ctx.currentTime);
  }

  /**
   * The Ash Tide's level (0–3): a low, slowly beating drone grows under the background as the
   * tide rises (built on first need, released when the setting stops).
   */
  setDread(level: number) {
    const t = this.ctx.currentTime;
    const lv = Math.max(0, Math.min(3, Math.round(level)));
    const want = this.amb ? [0, 0.05, 0.085, 0.12][lv] : 0;
    if (want > 0 && !this.tide) this.tide = buildTide(this.rig, this.bus, t);
    const td = this.tide;
    if (!td) return;
    td.gain.gain.setTargetAtTime(want, t, 2.5);
    td.filter.frequency.setTargetAtTime(130 + lv * 35, t, 2);
    // the beating quickens at the top
    td.lfo.frequency.setTargetAtTime(lv >= 3 ? 0.42 : 0.12 + lv * 0.05, t, 2);
  }

  /**
   * Boss intensity layer (0 = none, 1 = boss engaged, 2 = Boss Phase 2): an ominous brass fifth +
   * tritone swell routed straight to `out`, opening its filter and quickening its pulse in Phase 2.
   */
  setBoss(level: number) {
    const lv = Math.max(0, Math.min(2, Math.round(level)));
    this.boss = lv;
    const t = this.ctx.currentTime;
    if (lv > 0 && this.amb && !this.bossLayer) this.bossLayer = buildBoss(this.rig, this.bossOut, this.preset.root, lv, t);
    const bl = this.bossLayer;
    if (!bl) return;
    if (lv === 0 || !this.amb) {
      this.bossLayer = null;
      fadeLayer(bl, t, 0.7, 3, true);
      return;
    }
    bl.gain.gain.setTargetAtTime(lv >= 2 ? 0.16 : 0.085, t, 0.9);
    bl.filter.frequency.setTargetAtTime(lv >= 2 ? 580 : 260, t, 0.8);
    bl.pulse.frequency.setTargetAtTime(lv >= 2 ? 2.6 : 0.9, t, 0.8);
  }

  /**
   * The collapse (a hall coming down): a tense layer rises over the background, beating saws a
   * dark interval apart, a grinding rumble that surges, a high rasp of grit. Off: it dies away.
   */
  setCollapse(on: boolean) {
    const t = this.ctx.currentTime;
    if (on && this.amb && !this.quake) {
      this.quake = buildCollapse(this.rig, this.bus, this.preset.root, t);
    } else if (!on && this.quake) {
      fadeLayer(this.quake, t, 0.8, 4);
      this.quake = null;
    }
  }

  private stopTide(t: number) {
    const td = this.tide;
    if (!td) return;
    this.tide = null;
    fadeLayer(td, t, 0.5, 3);
  }

  /** 0 = exploring, 1 = foes in sight. A rise plays a short swell. */
  setIntensity(v: number) {
    const t = this.ctx.currentTime;
    // foes stepping in and out of sight must not stack swells
    if (v > 0.5 && this.intensity <= 0.5 && this.amb && t - this.lastRiser > 8) {
      this.lastRiser = t;
      this.riser(t);
    }
    if (v <= 0.5 && this.intensity > 0.5) this.combatUntil = t + 5;
    this.intensity = v;
    this.combat.gain.setTargetAtTime(this.loopDrums ? 0 : v, t, 0.9);
    this.explore.gain.setTargetAtTime((this.withMusic ? BED_UNDER_MUSIC : 1) * (1 - v * 0.15), t, 1.2);
  }

  /**
   * A generated music track plays over the background (or stops): the bed (drone, wind, far-off
   * events) drops low and the synth motif keeps quiet; with `drums`, the generated combat loop
   * stands in for the synth war drums. The tide and collapse layers are not touched.
   */
  setMusic(on: boolean, drums: boolean) {
    this.withMusic = on;
    this.loopDrums = on && drums;
    const t = this.ctx.currentTime;
    this.combat.gain.setTargetAtTime(this.loopDrums ? 0 : this.intensity, t, 0.9);
    this.explore.gain.setTargetAtTime((on ? BED_UNDER_MUSIC : 1) * (1 - this.intensity * 0.15), t, 1.5);
  }

  /** Schedules everything that starts before `until`. Call it often, a second or so ahead. */
  schedule(until: number) {
    if (!this.amb) return;
    const now = this.ctx.currentTime;
    for (const ev of this.events) {
      // after a long pause (a hidden tab) skip what was missed instead of playing it all at once
      if (ev.next < now - 0.25) ev.next = now + this.between(ev.sound.gap) * this.rand();
      while (ev.next < until) {
        ev.sound.fire(this.player, ev.next);
        ev.next += this.between(ev.sound.gap);
      }
    }
    if (this.beatT < now - 0.25) this.beatT = now + 0.05;
    while (this.beatT < until) {
      this.beat(this.beatT, this.step++);
      this.beatT += this.stepLen();
    }
  }

  // ---------------------------------------------------------------- building blocks

  private between([a, b]: [number, number]) {
    return a + this.rand() * (b - a);
  }

  private voice(t: number, freq: number, dur: number, o: VoiceOptions) {
    const c = this.ctx;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(18, o.slideTo), t + dur);
    if (o.detune) osc.detune.value = o.detune;
    const attack = Math.min(o.attack ?? 0.01, dur * 0.6);
    envelope(g.gain, t, attack, dur, o.vol, o.release);
    let node: AudioNode = osc;
    if (o.filter) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(o.filter, t);
      if (o.filterTo) f.frequency.exponentialRampToValueAtTime(o.filterTo, t + dur);
      osc.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(o.dest ?? this.shots);
    if (o.rev) {
      const s = c.createGain();
      s.gain.value = o.rev;
      g.connect(s).connect(this.shotSend);
    }
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private hit(t: number, dur: number, o: HitOptions) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.rig.noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.frequency.setValueAtTime(o.freq, t);
    if (o.freqTo) f.frequency.exponentialRampToValueAtTime(o.freqTo, t + dur);
    f.Q.value = o.q ?? 1;
    const g = c.createGain();
    const attack = Math.min(o.attack ?? 0.005, dur * 0.6);
    envelope(g.gain, t, attack, dur, o.vol, o.release);
    src.connect(f).connect(g).connect(o.dest ?? this.shots);
    if (o.rev) {
      const s = c.createGain();
      s.gain.value = o.rev;
      g.connect(s).connect(this.shotSend);
    }
    src.start(t, this.rand() * 3);
    src.stop(t + dur + 0.05);
  }

  // ---------------------------------------------------------------- continuous beds

  private fadeBeds(t: number) {
    const b = this.beds;
    if (!b) return;
    this.beds = null;
    fadeLayer(b, t, 0.5, 3, true);
    // notes already scheduled for this setting fade with it; the next setting gets fresh outputs
    const oldDry = this.shots;
    const oldWet = this.shotSend;
    for (const g of [oldDry, oldWet]) g.gain.setTargetAtTime(0, t, 0.5);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        try {
          oldDry.disconnect();
          oldWet.disconnect();
        } catch {
          /* already disconnected */
        }
      }, 3500);
    }
    [this.shots, this.shotSend] = this.newShots();
  }

  // ---------------------------------------------------------------- far-off sounds

  private settingSounds(): FarSound[] {
    // the motif is a melody of its own: it keeps quiet under a generated track
    const motif: FarSound = {
      first: [7, 12],
      gap: this.preset.motif,
      fire: (_, t) => {
        if (!this.withMusic) this.motif(t);
      },
    };
    return [...commonSounds(this.preset), motif, ...this.preset.extras.flatMap((x) => EXTRA_SOUNDS[x] ?? [])];
  }

  /** A slow phrase on a bowed bell, low in the register. */
  private motif(t: number) {
    let i = Math.floor(this.rand() * PHRASES.length);
    if (i === this.lastPhrase) i = (i + 1) % PHRASES.length;
    this.lastPhrase = i;
    const base = this.preset.root + 24;
    let at = t;
    for (const n of PHRASES[i]) {
      const f = midi(base + n);
      const ring = 5.5;
      this.voice(at, f, ring, { vol: 0.07, attack: 0.3, rev: 1.1 });
      this.voice(at, f * 2, ring * 0.7, { vol: 0.018, attack: 0.4, rev: 1.1 });
      this.voice(at, f * 3.01, ring * 0.4, { type: 'triangle', vol: 0.006, attack: 0.05, rev: 1.1 });
      this.voice(at, f * 0.5, ring, { vol: 0.045, attack: 0.5, rev: 0.6 });
      at += 2.3 + this.rand() * 0.6;
    }
  }

  // ---------------------------------------------------------------- combat

  private stepLen() {
    const bpm = this.boss >= 2 ? 96 : this.boss === 1 ? 84 : this.intensity > 0.5 ? 72 : 60;
    return 60 / bpm / 2; // eighth notes
  }

  private beat(t: number, n: number) {
    // nothing to play while exploring (a few seconds of tail after a fight)
    if (this.intensity <= 0.5 && this.boss === 0 && t > this.combatUntil) return;
    const step = n % 16;
    const bar = Math.floor(n / 16);
    const root = midi(this.preset.root + 12);
    // Boss Phase-2 urgent double-time accent drums & brass stabs (cut through even with generated loops)
    if (this.boss >= 2) {
      if (step === 0 || step === 4 || step === 8 || step === 12 || step === 14) {
        const heavy = step === 0 || step === 8;
        this.voice(t, heavy ? 98 : 124, 0.34, { vol: heavy ? 0.16 : 0.1, slideTo: 38, dest: this.bossOut, rev: 0.25 });
      }
      if (step === 0 && bar % 2 === 0) {
        this.voice(t, root * 1.414, this.stepLen() * 8, { type: 'sawtooth', vol: 0.045, attack: 0.06, release: 0.3, filter: 420, filterTo: 220, dest: this.bossOut, rev: 0.4 });
      }
    }
    const dest = this.combat;
    // war drums
    if (step === 0 || step === 6 || step === 8 || (step === 11 && bar % 2 === 1)) {
      const big = step === 0 || step === 8;
      this.voice(t, big ? 105 : 130, 0.55, { vol: big ? 0.34 : 0.24, slideTo: big ? 42 : 55, dest, rev: 0.35 });
      this.hit(t, 0.12, { type: 'lowpass', freq: big ? 260 : 340, vol: big ? 0.2 : 0.14, dest, rev: 0.3 });
    }
    // a heartbeat between the drums
    if (step === 3 || step === 4 || step === 13 || step === 14) {
      const dub = step === 4 || step === 14;
      this.voice(t, dub ? 62 : 70, 0.24, { vol: dub ? 0.13 : 0.19, slideTo: 40, dest });
    }
    // a low pulse
    if (step % 2 === 0) this.voice(t, root, 0.26, { type: 'sawtooth', vol: 0.085, filter: 240, dest });
    // a low brass swell, one a bar, alternating the fifth and the minor sixth
    if (step === 0) {
      const dur = this.stepLen() * 16;
      const top = bar % 2 ? 8 : 7;
      for (const [iv, det] of [
        [0, -5],
        [0, 6],
        [top, 0],
      ])
        this.voice(t, root * Math.pow(2, iv / 12), dur, { type: 'sawtooth', vol: 0.05, attack: dur * 0.45, release: dur * 0.3, filter: 170, filterTo: 420, detune: det, dest, rev: 0.4 });
    }
  }

  /** Foes have seen the heroes: a swell out of the dark, then a blow. */
  private riser(t: number) {
    const dest = this.bus;
    const root = midi(this.preset.root + 12);
    this.hit(t, 1.5, { type: 'lowpass', freq: 70, freqTo: 480, vol: 0.2, attack: 1.3, release: 0.15, dest, rev: 0.4 });
    this.voice(t, root, 1.5, { type: 'sawtooth', vol: 0.07, attack: 1.3, release: 0.15, filter: 140, filterTo: 520, dest });
    this.voice(t, root * 1.0595, 1.5, { type: 'sawtooth', vol: 0.05, attack: 1.3, release: 0.15, filter: 140, filterTo: 520, dest });
    this.voice(t + 1.5, 110, 0.9, { vol: 0.34, slideTo: 38, dest, rev: 0.5 });
    this.hit(t + 1.5, 0.16, { type: 'lowpass', freq: 260, vol: 0.2, dest });
  }
}
