// The parts of the background that sound on and on: the beds of each setting, and the layers of the
// Ash Tide, a boss and a collapse over them. Each is built whole, then faded and let go.

import { type Extra, midi, type Preset } from './presets';

/** What a layer is built with. */
export interface Rig {
  c: BaseAudioContext;
  noise: AudioBuffer;
  /** Where reverb sends go. */
  send: AudioNode;
  rand(): number;
}

export interface Layer {
  gain: GainNode;
  nodes: AudioScheduledSourceNode[];
}

export interface TideLayer extends Layer {
  filter: BiquadFilterNode;
  lfo: OscillatorNode;
}

export interface BossLayer extends Layer {
  filter: BiquadFilterNode;
  pulse: OscillatorNode;
}

/**
 * Fades a layer's gain to silence with time constant `tau` and stops its sources `stopAfter`
 * seconds later. `hold`: keep the level reached so far (cancelling a fade-in on its own snaps the
 * gain to 0, a click).
 */
export function fadeLayer({ gain, nodes }: Layer, t: number, tau: number, stopAfter: number, hold = false) {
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

/** The Ash Tide's low, slowly beating drone; silent until its gain is raised. */
export function buildTide(rig: Rig, out: AudioNode, t: number): TideLayer {
  const { c } = rig;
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
  filter.connect(swell).connect(gain).connect(out);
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

/** A boss's ominous brass fifth and tritone, on the setting's root; silent until its gain is raised. */
export function buildBoss(rig: Rig, out: AudioNode, root: number, lv: number, t: number): BossLayer {
  const { c } = rig;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.connect(out);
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
  const f0 = midi(root + 12);
  const nodes: AudioScheduledSourceNode[] = [pulse];
  for (const [mult, det, type] of [
    [1, -6, 'sawtooth'],
    [1, 6, 'sawtooth'],
    [1.498, 2, 'sawtooth'], // fifth
    [1.414, -4, 'triangle'], // tritone tension
  ] as const) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = f0 * mult;
    o.detune.value = det;
    o.connect(filter);
    nodes.push(o);
  }
  nodes.forEach((n) => n.start(t));
  return { gain, filter, pulse, nodes };
}

/** The collapse: beating saws a dark interval apart, a grinding rumble that surges, a high rasp of grit. */
export function buildCollapse(rig: Rig, out: AudioNode, root: number, t: number): Layer {
  const { c } = rig;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.setTargetAtTime(1, t, 2.2);
  gain.connect(out);
  const nodes: AudioScheduledSourceNode[] = [];
  const f0 = midi(root + 12);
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
  src.buffer = rig.noise;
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
  g2.buffer = rig.noise;
  g2.loop = true;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1800;
  bp.Q.value = 0.8;
  const grit = c.createGain();
  grit.gain.value = 0.012;
  g2.connect(bp).connect(grit).connect(gain);
  grit.connect(rig.send);
  nodes.push(g2);
  nodes.forEach((n) => (n instanceof AudioBufferSourceNode ? n.start(t, rig.rand() * 3) : n.start(t)));
  return { gain, nodes };
}

/** The tools a setting's beds are put together with; every source starts at once. */
function bedTools(rig: Rig, gain: GainNode, nodes: AudioScheduledSourceNode[], root: number, t: number) {
  const { c, send } = rig;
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
    s.buffer = rig.noise;
    s.loop = true;
    s.start(t, rig.rand() * 3);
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
  return { c, send, root, osc, level, lfo, noise, filter };
}

/** The beds a setting's extras add; the others only have far-off sounds. */
const EXTRA_BEDS: Partial<Record<Extra, (b: ReturnType<typeof bedTools>) => void>> = {
  // the forge: a low roar that flutters
  fire({ level, lfo, noise, filter }) {
    const roar = level(0.2);
    noise().connect(filter('lowpass', 170, 0.8)).connect(roar);
    lfo(5.3, 0.045, roar.gain);
    lfo(0.21, 0.06, roar.gain);
  },
  // the drowned quarter: water slapping against walls all round, slow and uneven
  lap({ send, level, lfo, noise, filter }) {
    const water = level(0.05);
    const bp = filter('bandpass', 360, 0.9);
    noise().connect(bp).connect(water);
    lfo(0.31, 0.025, water.gain);
    lfo(0.17, 0.02, water.gain);
    lfo(0.11, 140, bp.frequency);
    water.connect(level(0.45, send));
  },
  // the open sea: it never stops, and every third wave or so is a bigger one
  surf({ level, lfo, noise, filter }) {
    const sea = level(0.07);
    const lp = filter('lowpass', 520, 0.6);
    noise().connect(lp).connect(sea);
    lfo(0.12, 0.04, sea.gain);
    lfo(0.043, 0.022, sea.gain);
    lfo(0.12, 210, lp.frequency);
  },
  // the great wood: insects, a thin ringing that swells and thins
  night({ level, lfo, noise, filter }) {
    const ring = level(0.007);
    noise().connect(filter('bandpass', 4300, 14)).connect(ring);
    lfo(17, 0.004, ring.gain);
    lfo(0.07, 0.003, ring.gain);
  },
  // a vast space: a hollow, very low air tone that breathes
  settle({ send, level, lfo, noise, filter }) {
    const hall = level(0.05);
    const bp = filter('bandpass', 95, 3);
    noise().connect(bp).connect(hall);
    lfo(0.023, 0.03, hall.gain);
    hall.connect(level(1.2, send));
  },
  // the flooded vaults: water moving somewhere below
  water({ send, level, lfo, noise, filter }) {
    const water = level(0.04);
    const bp = filter('bandpass', 420, 0.7);
    noise().connect(bp).connect(water);
    lfo(0.09, 0.018, water.gain);
    lfo(0.13, 120, bp.frequency);
    water.connect(level(0.5, send));
  },
  // a low wordless choir: saws through two vowel bands
  choir({ c, send, root, osc, level, lfo, filter }) {
    const vowel = c.createGain();
    const a = filter('bandpass', 380, 4);
    const b = filter('bandpass', 700, 5);
    vowel.connect(a);
    vowel.connect(b);
    const out = level(0.08);
    a.connect(out);
    b.connect(level(0.5, out));
    for (const n of [24, 31, 27]) {
      osc('sawtooth', midi(root + n), -6).connect(vowel);
      osc('sawtooth', midi(root + n), 7).connect(vowel);
    }
    lfo(0.037, 0.05, out.gain);
    lfo(0.11, 50, a.frequency);
    out.connect(level(0.9, send));
  },
};

/** The beds of a setting: its drone, rumble and wind, and what its extras add. */
export function buildBeds(rig: Rig, out: AudioNode, p: Preset, t: number): Layer {
  const { c } = rig;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(1, t + 3.5);
  gain.connect(out);
  const nodes: AudioScheduledSourceNode[] = [];
  const f0 = midi(p.root);
  const tools = bedTools(rig, gain, nodes, p.root, t);
  const { osc, level, lfo, noise, filter } = tools;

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
  saws.connect(level(0.5, rig.send));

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
  wind.connect(level(0.4, rig.send));

  for (const x of p.extras) EXTRA_BEDS[x]?.(tools);
  return { gain, nodes };
}
