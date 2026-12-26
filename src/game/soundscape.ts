// The background of the game, all synthesised: a sub-bass drone, beds of wind
// and rumble, far-off events (drips, groans, metal), a slow low motif, and a
// combat layer of war drums and a heartbeat. Each quest setting has a preset.
//
// Every sound is scheduled at an absolute time, so the same code plays live
// (schedule() called from a timer) and renders offline (dev/audio.html).

import { BIOMES, type Biome } from '../engine/types';

export type Ambience = 'title' | 'vale' | Biome;
export const AMBIENCES: Ambience[] = ['title', 'vale', ...BIOMES];

/**
 * Fades a layer's gain to silence with time constant `tau` and stops its sources `stopAfter`
 * seconds later. `hold`: keep the level reached so far (cancelling a fade-in on its own snaps the
 * gain to 0, a click).
 */
function fadeLayer(gain: GainNode, nodes: AudioScheduledSourceNode[], t: number, tau: number, stopAfter: number, hold = false) {
  const level = gain.gain.value;
  gain.gain.cancelScheduledValues(t);
  if (hold) gain.gain.setValueAtTime(level, t);
  gain.gain.setTargetAtTime(0, t, tau);
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (i === nodes.length - 1) {
      n.onended = () => {
        try {
          gain.disconnect();
        } catch {
          /* already disconnected */
        }
      };
    }
    try {
      n.stop(t + stopAfter);
    } catch {
      /* already stopped */
    }
  }
}

type Extra = 'whisper' | 'chain' | 'fire' | 'water' | 'choir' | 'gust' | 'toll' | 'echo' | 'lap' | 'creak' | 'drowned' | 'settle';

interface Preset {
  /** MIDI note of the drone's fundamental (26 = D1, 36.7 Hz). */
  root: number;
  wind: number;
  windFreq: number;
  rumble: number;
  /** Level of a minor second above the drone's octave: unease. */
  unease: number;
  /** Seconds between events, [min, max]; null = never. */
  drip: [number, number] | null;
  groan: [number, number];
  metal: [number, number] | null;
  motif: [number, number];
  extras: Extra[];
}

const PRESETS: Record<Ambience, Preset> = {
  title: { root: 26, wind: 0.6, windFreq: 300, rumble: 0.7, unease: 0.25, drip: null, groan: [22, 40], metal: [26, 48], motif: [16, 28], extras: ['choir'] },
  gate: { root: 26, wind: 1.0, windFreq: 340, rumble: 0.6, unease: 0.0, drip: [6, 14], groan: [18, 34], metal: [30, 55], motif: [30, 55], extras: ['gust'] },
  catacomb: { root: 24, wind: 0.35, windFreq: 240, rumble: 0.8, unease: 0.45, drip: [4, 9], groan: [16, 30], metal: [34, 60], motif: [34, 60], extras: ['whisper'] },
  mine: { root: 27, wind: 0.45, windFreq: 220, rumble: 1.0, unease: 0.15, drip: [5, 11], groan: [12, 24], metal: null, motif: [32, 58], extras: ['chain'] },
  forge: { root: 25, wind: 0.25, windFreq: 200, rumble: 1.0, unease: 0.3, drip: null, groan: [16, 30], metal: [18, 36], motif: [34, 60], extras: ['fire'] },
  flooded: { root: 28, wind: 0.3, windFreq: 280, rumble: 0.6, unease: 0.2, drip: [1.4, 3.8], groan: [20, 38], metal: [36, 64], motif: [30, 55], extras: ['water'] },
  throne: { root: 23, wind: 0.4, windFreq: 260, rumble: 0.9, unease: 0.6, drip: null, groan: [18, 32], metal: [20, 40], motif: [26, 46], extras: ['choir'] },
  // the open churchyard at night: wind over the stones, a far bell now and then, a cold drone
  graveyard: { root: 25, wind: 1.15, windFreq: 300, rumble: 0.35, unease: 0.4, drip: null, groan: [28, 50], metal: null, motif: [30, 55], extras: ['gust', 'toll'] },
  // the caves: a deep low rumble, drops falling a long way in a great space, knocks echoing back
  cavern: { root: 22, wind: 0.3, windFreq: 170, rumble: 1.25, unease: 0.2, drip: [1.6, 4.2], groan: [14, 26], metal: null, motif: [36, 64], extras: ['echo'] },
  // the drowned quarter: water lapping at walls, timbers creaking, bells rung under water
  sunken: { root: 27, wind: 0.35, windFreq: 250, rumble: 0.5, unease: 0.25, drip: [3, 7], groan: [24, 42], metal: null, motif: [32, 58], extras: ['lap', 'creak', 'drowned'] },
  // the vast ruined hall: a wide cold wind, stone settling, dust trickling down from far above
  ruin: { root: 22, wind: 0.65, windFreq: 210, rumble: 0.85, unease: 0.45, drip: null, groan: [11, 22], metal: [40, 72], motif: [28, 50], extras: ['settle', 'gust'] },
  // the travel map: the open country, under its road song
  vale: { root: 31, wind: 0.7, windFreq: 400, rumble: 0.1, unease: 0, drip: null, groan: [90, 160], metal: null, motif: [30, 54], extras: ['gust'] },
  // the vale, by day: a light wind and hardly any drone; the high pass howls
  village: { root: 31, wind: 0.5, windFreq: 420, rumble: 0.1, unease: 0, drip: null, groan: [90, 160], metal: null, motif: [26, 46], extras: ['gust'] },
  forest: { root: 29, wind: 0.8, windFreq: 380, rumble: 0.2, unease: 0.08, drip: null, groan: [50, 90], metal: null, motif: [28, 50], extras: ['gust', 'creak'] },
  peaks: { root: 26, wind: 1.35, windFreq: 330, rumble: 0.4, unease: 0.12, drip: null, groan: [36, 64], metal: null, motif: [32, 56], extras: ['gust', 'settle'] },
  streets: { root: 24, wind: 0.9, windFreq: 260, rumble: 0.5, unease: 0.35, drip: null, groan: [24, 44], metal: [40, 70], motif: [28, 50], extras: ['gust', 'settle'] },
};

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

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

interface Voice {
  type?: OscillatorType;
  vol: number;
  /** Seconds to full level. */
  attack?: number;
  /** Seconds of fade at the end; without it the note decays from the attack on. */
  release?: number;
  /** Glide to this frequency over the note. */
  slideTo?: number;
  /** Low-pass cutoff. */
  filter?: number;
  filterTo?: number;
  detune?: number;
  /** Share sent to the reverb. */
  rev?: number;
  dest?: AudioNode;
}

interface Hit {
  type?: BiquadFilterType;
  freq: number;
  freqTo?: number;
  q?: number;
  vol: number;
  attack?: number;
  release?: number;
  rev?: number;
  dest?: AudioNode;
}

interface Timed {
  next: number;
  gap(): number;
  fire(t: number): void;
}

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
  private noise: AudioBuffer;
  private beds: { gain: GainNode; nodes: AudioScheduledSourceNode[] } | null = null;
  /** Where one-shot voices of the current setting go, dry and to the reverb; faded with its beds. */
  private shots: GainNode;
  private shotSend: GainNode;
  private lastRiser = -100;
  private events: Timed[] = [];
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
    this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = rand() * 2 - 1;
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
    this.buildBeds(t);
    this.buildEvents(t);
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
    if (want > 0 && !this.tide) this.tide = this.buildTide(t);
    const td = this.tide;
    if (!td) return;
    td.gain.gain.setTargetAtTime(want, t, 2.5);
    td.filter.frequency.setTargetAtTime(130 + lv * 35, t, 2);
    // the beating quickens at the top
    td.lfo.frequency.setTargetAtTime(lv >= 3 ? 0.42 : 0.12 + lv * 0.05, t, 2);
  }

  private tide: { gain: GainNode; filter: BiquadFilterNode; lfo: OscillatorNode; nodes: AudioScheduledSourceNode[] } | null = null;
  private quake: { gain: GainNode; nodes: AudioScheduledSourceNode[] } | null = null;
  private bossLayer: { gain: GainNode; filter: BiquadFilterNode; pulse: OscillatorNode; nodes: AudioScheduledSourceNode[] } | null = null;

  /**
   * Boss intensity layer (0 = none, 1 = boss engaged, 2 = Boss Phase 2): an ominous brass fifth +
   * tritone swell routed straight to `out`, opening its filter and quickening its pulse in Phase 2.
   */
  setBoss(level: number) {
    const lv = Math.max(0, Math.min(2, Math.round(level)));
    this.boss = lv;
    const t = this.ctx.currentTime;
    if (lv > 0 && this.amb && !this.bossLayer) {
      const c = this.ctx;
      const gain = c.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.connect(this.bossOut);
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      filter.Q.value = 1.4;
      const swell = c.createGain();
      swell.gain.value = 0.72;
      filter.connect(swell).connect(gain);
      const pulse = c.createOscillator();
      pulse.frequency.value = lv >= 2 ? 2.4 : 0.9;
      const depth = c.createGain();
      depth.gain.value = 0.28;
      pulse.connect(depth).connect(swell.gain);
      const root = midi(this.preset.root + 12);
      const nodes: AudioScheduledSourceNode[] = [pulse];
      for (const [mult, det, type] of [
        [1, -6, 'sawtooth'],
        [1, 6, 'sawtooth'],
        [1.498, 2, 'sawtooth'], // fifth
        [1.414, -4, 'triangle'], // tritone tension
      ] as const) {
        const o = c.createOscillator();
        o.type = type;
        o.frequency.value = root * mult;
        o.detune.value = det;
        o.connect(filter);
        nodes.push(o);
      }
      nodes.forEach((n) => n.start(t));
      this.bossLayer = { gain, filter, pulse, nodes };
    }
    const bl = this.bossLayer;
    if (!bl) return;
    if (lv === 0 || !this.amb) {
      this.bossLayer = null;
      fadeLayer(bl.gain, bl.nodes, t, 0.7, 3, true);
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
      const c = this.ctx;
      const gain = c.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.setTargetAtTime(1, t, 2.2);
      gain.connect(this.bus);
      const nodes: AudioScheduledSourceNode[] = [];
      const f0 = midi(this.preset.root + 12);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;
      const saws = c.createGain();
      saws.gain.value = 0.07;
      lp.connect(saws).connect(gain);
      for (const [f, d] of [
        [f0, -8],
        [f0, 7],
        [f0 * 1.0595, 0],
        [f0 * 1.5, 4],
      ] as const) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = d;
        o.connect(lp);
        nodes.push(o);
      }
      // the saws pulse like a hurried heart
      const pulse = c.createOscillator();
      pulse.frequency.value = 1.6;
      const depth = c.createGain();
      depth.gain.value = 0.035;
      pulse.connect(depth).connect(saws.gain);
      nodes.push(pulse);
      // grinding rumble that surges slowly
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const rlp = c.createBiquadFilter();
      rlp.type = 'lowpass';
      rlp.frequency.value = 110;
      const rumble = c.createGain();
      rumble.gain.value = 0.22;
      src.connect(rlp).connect(rumble).connect(gain);
      const surge = c.createOscillator();
      surge.frequency.value = 0.21;
      const sd = c.createGain();
      sd.gain.value = 0.12;
      surge.connect(sd).connect(rumble.gain);
      nodes.push(src, surge);
      // grit: a faint high rasp
      const g2 = c.createBufferSource();
      g2.buffer = this.noise;
      g2.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 0.8;
      const grit = c.createGain();
      grit.gain.value = 0.012;
      g2.connect(bp).connect(grit).connect(gain);
      grit.connect(this.send);
      nodes.push(g2);
      nodes.forEach((n) => (n instanceof AudioBufferSourceNode ? n.start(t, this.rand() * 3) : n.start(t)));
      this.quake = { gain, nodes };
    } else if (!on && this.quake) {
      fadeLayer(this.quake.gain, this.quake.nodes, t, 0.8, 4);
      this.quake = null;
    }
  }

  private buildTide(t: number) {
    const c = this.ctx;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, t);
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 140;
    filter.Q.value = 0.7;
    const swell = c.createGain();
    swell.gain.value = 0.75;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.12;
    const depth = c.createGain();
    depth.gain.value = 0.25;
    lfo.connect(depth).connect(swell.gain);
    filter.connect(swell).connect(gain).connect(this.bus);
    const nodes: AudioScheduledSourceNode[] = [lfo];
    for (const [f, type] of [
      [36.7, 'sawtooth'],
      [36.95, 'sawtooth'],
      [27.5, 'sine'],
    ] as const) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(filter);
      nodes.push(o);
    }
    nodes.forEach((n) => n.start(t));
    return { gain, filter, lfo, nodes };
  }

  private stopTide(t: number) {
    const td = this.tide;
    if (!td) return;
    this.tide = null;
    fadeLayer(td.gain, td.nodes, t, 0.5, 3);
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
      if (ev.next < now - 0.25) ev.next = now + ev.gap() * this.rand();
      while (ev.next < until) {
        ev.fire(ev.next);
        ev.next += ev.gap();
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

  private voice(t: number, freq: number, dur: number, o: Voice) {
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

  private hit(t: number, dur: number, o: Hit) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noise;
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
    fadeLayer(b.gain, b.nodes, t, 0.5, 3, true);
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

  private buildBeds(t: number) {
    const c = this.ctx;
    const p = this.preset;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + 3.5);
    gain.connect(this.explore);
    const nodes: AudioScheduledSourceNode[] = [];
    const f0 = midi(p.root);

    const osc = (type: OscillatorType, freq: number, detune = 0) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.detune.value = detune;
      o.start(t);
      nodes.push(o);
      return o;
    };
    const level = (v: number, dest: AudioNode = gain) => {
      const g = c.createGain();
      g.gain.value = v;
      g.connect(dest);
      return g;
    };
    /** A slow wobble added to a parameter. */
    const lfo = (rate: number, depth: number, target: AudioParam) => {
      const o = osc('sine', rate);
      const g = c.createGain();
      g.gain.value = depth;
      o.connect(g).connect(target);
    };
    const noise = () => {
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      s.start(t, this.rand() * 3);
      nodes.push(s);
      return s;
    };
    const filter = (type: BiquadFilterType, freq: number, q = 0.7) => {
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    };

    // ---- the drone: sub fundamental, its fifth, an octave that beats slowly, and
    // filtered saws that carry it on small speakers
    osc('sine', f0).connect(level(0.1));
    osc('sine', f0 * 1.5).connect(level(0.05));
    const oct = level(0.12);
    osc('sine', f0 * 2).connect(oct);
    osc('sine', f0 * 2 + 0.37).connect(oct);
    lfo(0.043, 0.04, oct.gain);
    const sawLp = filter('lowpass', 330, 0.9);
    lfo(0.027, 130, sawLp.frequency);
    const saws = level(0.12);
    sawLp.connect(saws);
    osc('sawtooth', f0 * 2, -7).connect(sawLp);
    osc('sawtooth', f0 * 2, 6).connect(sawLp);
    osc('sawtooth', f0 * 3, 3).connect(sawLp);
    // an octave higher, quiet: what a phone speaker actually plays
    const high = level(0.06);
    osc('triangle', f0 * 4, -4).connect(high);
    osc('triangle', f0 * 6, 5).connect(level(0.028));
    osc('sine', f0 * 8, -3).connect(level(0.016));
    lfo(0.061, 0.024, high.gain);
    if (p.unease > 0) {
      const u = level(0.03 * p.unease);
      osc('sine', f0 * 2 * 1.0595).connect(u);
      osc('triangle', f0 * 4 * 1.0595, 4).connect(level(0.012 * p.unease));
      lfo(0.019, 0.02 * p.unease, u.gain);
    }
    // a little of the drone in the vault
    saws.connect(level(0.5, this.send));

    // ---- rumble: very low noise that swells
    const rumbleLp = filter('lowpass', 120, 0.6);
    const rumble = level(0.12 * p.rumble);
    noise().connect(rumbleLp).connect(rumble);
    lfo(0.05, 0.05 * p.rumble, rumble.gain);

    // ---- wind: a band of noise that wanders
    const windBp = filter('bandpass', p.windFreq, 1.3);
    const wind = level(0.05 * p.wind);
    noise().connect(windBp).connect(wind);
    lfo(0.047, p.windFreq * 0.45, windBp.frequency);
    lfo(0.031, 0.03 * p.wind, wind.gain);
    wind.connect(level(0.4, this.send));

    for (const x of p.extras) {
      if (x === 'fire') {
        // the forge: a low roar that flutters
        const roar = level(0.2);
        noise().connect(filter('lowpass', 170, 0.8)).connect(roar);
        lfo(5.3, 0.045, roar.gain);
        lfo(0.21, 0.06, roar.gain);
      } else if (x === 'lap') {
        // the drowned quarter: water slapping against walls all round, slow and uneven
        const water = level(0.05);
        const bp = filter('bandpass', 360, 0.9);
        noise().connect(bp).connect(water);
        lfo(0.31, 0.025, water.gain);
        lfo(0.17, 0.02, water.gain);
        lfo(0.11, 140, bp.frequency);
        water.connect(level(0.45, this.send));
      } else if (x === 'settle') {
        // a vast space: a hollow, very low air tone that breathes
        const hall = level(0.05);
        const bp = filter('bandpass', 95, 3);
        noise().connect(bp).connect(hall);
        lfo(0.023, 0.03, hall.gain);
        hall.connect(level(1.2, this.send));
      } else if (x === 'water') {
        // the flooded vaults: water moving somewhere below
        const water = level(0.04);
        const bp = filter('bandpass', 420, 0.7);
        noise().connect(bp).connect(water);
        lfo(0.09, 0.018, water.gain);
        lfo(0.13, 120, bp.frequency);
        water.connect(level(0.5, this.send));
      } else if (x === 'choir') {
        // a low wordless choir: saws through two vowel bands
        const vowel = c.createGain();
        const a = filter('bandpass', 380, 4);
        const b = filter('bandpass', 700, 5);
        vowel.connect(a);
        vowel.connect(b);
        const out = level(0.08);
        a.connect(out);
        b.connect(level(0.5, out));
        for (const n of [24, 31, 27]) {
          osc('sawtooth', midi(p.root + n), -6).connect(vowel);
          osc('sawtooth', midi(p.root + n), 7).connect(vowel);
        }
        lfo(0.037, 0.05, out.gain);
        lfo(0.11, 50, a.frequency);
        out.connect(level(0.9, this.send));
      }
    }
    this.beds = { gain, nodes };
  }

  // ---------------------------------------------------------------- far-off events

  private buildEvents(t0: number) {
    const p = this.preset;
    const ev: Timed[] = [];
    const add = (first: number, gap: [number, number], fire: (t: number) => void) =>
      ev.push({ next: t0 + first, gap: () => this.between(gap), fire });
    const r = this.rand;

    if (p.drip)
      add(this.between([2, 5]), p.drip, (t) => {
        // a deep drip and its echo
        const f = 300 + r() * 320;
        this.voice(t, f, 0.28, { vol: 0.05, slideTo: f * 0.68, rev: 1.2 });
        this.voice(t + 0.19 + r() * 0.1, f * 0.84, 0.22, { vol: 0.016, slideTo: f * 0.6, rev: 1.2 });
      });

    add(this.between([6, 12]), p.groan, (t) => {
      // stone settling: a low growl that sinks
      const f = 44 + r() * 26;
      const dur = 3 + r() * 2.5;
      this.voice(t, f, dur, { type: 'sawtooth', vol: 0.085, attack: 1.1, release: 1.4, slideTo: f * (0.74 + r() * 0.12), filter: 210, filterTo: 120, rev: 0.6 });
      this.voice(t, f * 1.51, dur, { type: 'sawtooth', vol: 0.03, attack: 1.4, release: 1.4, slideTo: f * 1.2, filter: 260, rev: 0.6 });
    });

    if (p.metal)
      add(this.between([10, 20]), p.metal, (t) => {
        // far-off iron: a cluster of partials that are not in tune with each other
        const f = 110 + r() * 90;
        [1, 1.47, 2.09, 2.56, 3.41].forEach((k, i) =>
          this.voice(t + i * 0.004, f * k, 5.5 - i * 0.7, { vol: 0.03 / (1 + i * 0.6), attack: 0.012, rev: 1.4, filter: 1400 })
        );
        this.hit(t, 0.08, { type: 'lowpass', freq: 500, vol: 0.03, rev: 1 });
      });

    add(this.between([14, 26]), [24, 48], (t) => {
      // something heavy falls, a long way off
      this.voice(t, 72, 0.9, { vol: 0.12, slideTo: 36, rev: 0.9 });
      this.hit(t, 0.35, { type: 'lowpass', freq: 160, vol: 0.1, rev: 0.9 });
    });

    // the motif is a melody of its own: it keeps quiet under a generated track
    add(this.between([7, 12]), p.motif, (t) => {
      if (!this.withMusic) this.motif(t);
    });

    for (const x of p.extras) {
      switch (x) {
        case 'whisper':
          add(this.between([5, 10]), [9, 19], (t) => {
            // breath between the tombs
            const f = 900 + r() * 500;
            const dur = 1.6 + r() * 1.2;
            this.hit(t, dur, { freq: f, freqTo: f * 0.62, q: 4, vol: 0.035, attack: dur * 0.45, release: dur * 0.45, rev: 1.5 });
            this.hit(t + 0.05, dur, { freq: f * 2.3, freqTo: f * 1.5, q: 6, vol: 0.012, attack: dur * 0.5, release: dur * 0.4, rev: 1.5 });
          });
          break;
        case 'chain':
          add(this.between([4, 9]), [11, 24], (t) => {
            // chains shifting down a shaft
            const n = 3 + Math.floor(r() * 4);
            let at = t;
            for (let i = 0; i < n; i++) {
              const f = 430 + r() * 420;
              this.voice(at, f, 0.3, { vol: 0.018, rev: 1.6, attack: 0.004 });
              this.voice(at, f * 1.51, 0.2, { vol: 0.009, rev: 1.6, attack: 0.004 });
              at += 0.06 + r() * 0.16;
            }
            // and a pick striking rock
            if (r() < 0.5) this.hit(at + 0.6, 0.12, { type: 'lowpass', freq: 380, vol: 0.05, rev: 1.3 });
          });
          break;
        case 'fire':
          add(1, [0.12, 0.9], (t) => {
            // embers cracking
            this.hit(t, 0.02 + r() * 0.03, { type: 'bandpass', freq: 900 + r() * 1100, q: 1.5, vol: 0.02 + r() * 0.03 });
          });
          break;
        case 'water':
          add(this.between([3, 7]), [6, 14], (t) => {
            // a slow swallow of water
            const f = 150 + r() * 60;
            this.voice(t, f, 0.34, { vol: 0.05, slideTo: f * 0.6, rev: 1 });
            this.voice(t + 0.12, f * 1.3, 0.3, { vol: 0.03, slideTo: f * 0.7, rev: 1 });
          });
          break;
        case 'toll':
          add(this.between([10, 20]), [26, 52], (t) => {
            // a bell tolling far off across the fields, two or three slow strokes
            const strokes = 2 + Math.floor(r() * 2);
            const f = 98 + r() * 18;
            for (let k = 0; k < strokes; k++) {
              const at = t + k * (3.2 + r() * 0.6);
              [1, 2.0, 2.4, 3.0, 4.2, 5.4].forEach((m, i) =>
                this.voice(at + i * 0.003, f * m, 7 - i * 0.9, { vol: [0.04, 0.024, 0.018, 0.012, 0.008, 0.005][i], attack: 0.01, rev: 1.6, filter: 1600 }),
              );
              this.voice(at, f * 0.5, 6, { vol: 0.03, attack: 0.03, rev: 1.2 });
            }
          });
          break;
        case 'echo':
          add(this.between([4, 8]), [7, 16], (t) => {
            // a drop falling a long way into a pool, and the cave answering twice
            const f = 520 + r() * 400;
            for (let k = 0; k < 3; k++) {
              const at = t + k * (0.42 + r() * 0.1);
              this.voice(at, f * (1 - k * 0.04), 0.3, { vol: 0.045 / (1 + k * 1.6), slideTo: f * 0.62, rev: 2 });
            }
            // now and then a stone knocked loose, far down a gallery
            if (r() < 0.35) {
              this.hit(t + 1.4, 0.1, { type: 'lowpass', freq: 300, vol: 0.06, rev: 2 });
              this.hit(t + 1.9, 0.1, { type: 'lowpass', freq: 260, vol: 0.025, rev: 2 });
            }
          });
          break;
        case 'lap':
          add(this.between([2, 5]), [3, 7], (t) => {
            // a wave slapping on stone, then running back
            const f = 340 + r() * 220;
            this.hit(t, 0.35, { freq: f, freqTo: f * 0.55, q: 1.4, vol: 0.05, attack: 0.08, rev: 0.6 });
            this.hit(t + 0.3, 0.7, { freq: f * 1.6, freqTo: f * 0.8, q: 2, vol: 0.02, attack: 0.2, release: 0.4, rev: 0.6 });
          });
          break;
        case 'creak':
          add(this.between([6, 12]), [12, 26], (t) => {
            // old timbers creaking as the water pushes at them
            const f = 140 + r() * 120;
            const dur = 0.8 + r() * 1.2;
            this.voice(t, f, dur, { type: 'sawtooth', vol: 0.022, attack: dur * 0.3, release: dur * 0.3, slideTo: f * (1.15 + r() * 0.3), filter: 900, rev: 0.8 });
            this.voice(t, f * 2.03, dur, { type: 'square', vol: 0.007, attack: dur * 0.4, release: dur * 0.3, slideTo: f * 2.5, filter: 1300, rev: 0.8 });
          });
          break;
        case 'drowned':
          add(this.between([14, 26]), [30, 60], (t) => {
            // a bell rung under the water: dull, wavering, swallowed
            const f = 150 + r() * 30;
            [1, 2.1, 2.7, 3.6].forEach((m, i) => this.voice(t + i * 0.005, f * m, 5 - i, { vol: 0.03 / (1 + i), attack: 0.02, rev: 1.4, filter: 420, filterTo: 220, slideTo: f * m * 0.985 }));
          });
          break;
        case 'settle':
          add(this.between([5, 10]), [8, 18], (t) => {
            // stone settling high up, then dust trickling down a long way
            this.hit(t, 0.12, { type: 'lowpass', freq: 240, vol: 0.06, rev: 2 });
            const n = 6 + Math.floor(r() * 8);
            for (let k = 0; k < n; k++) this.hit(t + 0.2 + k * (0.08 + r() * 0.12), 0.03, { freq: 2200 + r() * 1800, q: 2, vol: 0.006 + r() * 0.008, rev: 1.6 });
            this.hit(t + 0.3, 2.2, { freq: 1400, freqTo: 700, q: 0.8, vol: 0.012, attack: 0.6, release: 1.2, rev: 1.6 });
          });
          break;
        case 'gust':
          add(this.between([4, 9]), [10, 22], (t) => {
            // wind through the broken gate
            const dur = 4 + r() * 3;
            const f = 240 + r() * 120;
            this.hit(t, dur, { freq: f, freqTo: f * 1.9, q: 2.2, vol: 0.085, attack: dur * 0.5, release: dur * 0.45, rev: 0.5 });
          });
          break;
        // a bed of its own only (beds above), no events
        case 'choir':
          break;
        default:
          x satisfies never;
      }
    }
    this.events = ev;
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
