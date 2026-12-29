// The far-off sounds of the background: drips, groans, metal, and what each setting adds of its own.

import type { Extra, Preset } from './presets';

export interface VoiceOptions {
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

export interface HitOptions {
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

/** What a far-off sound is played with. */
export interface Player {
  /** A note at a time. */
  voice(t: number, freq: number, dur: number, o: VoiceOptions): void;
  /** Filtered noise at a time. */
  hit(t: number, dur: number, o: HitOptions): void;
  /** Random, 0 to 1. */
  r(): number;
}

export interface FarSound {
  /** Seconds before it is first heard. */
  first: number | [number, number];
  /** Seconds between two of it. */
  gap: [number, number];
  fire(k: Player, t: number): void;
}

/** The sounds every setting may have, as often as its preset says. */
export function commonSounds(p: Preset): FarSound[] {
  const out: FarSound[] = [];
  if (p.drip) {
    // a deep drip and its echo
    out.push({
      first: [2, 5],
      gap: p.drip,
      fire({ voice, r }, t) {
        const f = 300 + r() * 320;
        voice(t, f, 0.28, { vol: 0.05, slideTo: f * 0.68, rev: 1.2 });
        voice(t + 0.19 + r() * 0.1, f * 0.84, 0.22, { vol: 0.016, slideTo: f * 0.6, rev: 1.2 });
      },
    });
  }
  // stone settling: a low growl that sinks
  out.push({
    first: [6, 12],
    gap: p.groan,
    fire({ voice, r }, t) {
      const f = 44 + r() * 26;
      const dur = 3 + r() * 2.5;
      voice(t, f, dur, { type: 'sawtooth', vol: 0.085, attack: 1.1, release: 1.4, slideTo: f * (0.74 + r() * 0.12), filter: 210, filterTo: 120, rev: 0.6 });
      voice(t, f * 1.51, dur, { type: 'sawtooth', vol: 0.03, attack: 1.4, release: 1.4, slideTo: f * 1.2, filter: 260, rev: 0.6 });
    },
  });
  if (p.metal) {
    // far-off iron: a cluster of partials that are not in tune with each other
    out.push({
      first: [10, 20],
      gap: p.metal,
      fire({ voice, hit, r }, t) {
        const f = 110 + r() * 90;
        [1, 1.47, 2.09, 2.56, 3.41].forEach((k, i) =>
          voice(t + i * 0.004, f * k, 5.5 - i * 0.7, { vol: 0.03 / (1 + i * 0.6), attack: 0.012, rev: 1.4, filter: 1400 })
        );
        hit(t, 0.08, { type: 'lowpass', freq: 500, vol: 0.03, rev: 1 });
      },
    });
  }
  // something heavy falls, a long way off
  out.push({
    first: [14, 26],
    gap: [24, 48],
    fire({ voice, hit }, t) {
      voice(t, 72, 0.9, { vol: 0.12, slideTo: 36, rev: 0.9 });
      hit(t, 0.35, { type: 'lowpass', freq: 160, vol: 0.1, rev: 0.9 });
    },
  });
  return out;
}

/** The sounds of a setting's extras; null = a bed only (layers.ts). */
export const EXTRA_SOUNDS: Record<Extra, FarSound | null> = {
  // breath between the tombs
  whisper: {
    first: [5, 10],
    gap: [9, 19],
    fire({ hit, r }, t) {
      const f = 900 + r() * 500;
      const dur = 1.6 + r() * 1.2;
      hit(t, dur, { freq: f, freqTo: f * 0.62, q: 4, vol: 0.035, attack: dur * 0.45, release: dur * 0.45, rev: 1.5 });
      hit(t + 0.05, dur, { freq: f * 2.3, freqTo: f * 1.5, q: 6, vol: 0.012, attack: dur * 0.5, release: dur * 0.4, rev: 1.5 });
    },
  },
  // chains shifting down a shaft
  chain: {
    first: [4, 9],
    gap: [11, 24],
    fire({ voice, hit, r }, t) {
      const n = 3 + Math.floor(r() * 4);
      let at = t;
      for (let i = 0; i < n; i++) {
        const f = 430 + r() * 420;
        voice(at, f, 0.3, { vol: 0.018, rev: 1.6, attack: 0.004 });
        voice(at, f * 1.51, 0.2, { vol: 0.009, rev: 1.6, attack: 0.004 });
        at += 0.06 + r() * 0.16;
      }
      // and a pick striking rock
      if (r() < 0.5) hit(at + 0.6, 0.12, { type: 'lowpass', freq: 380, vol: 0.05, rev: 1.3 });
    },
  },
  // embers cracking
  fire: {
    first: 1,
    gap: [0.12, 0.9],
    fire({ hit, r }, t) {
      hit(t, 0.02 + r() * 0.03, { type: 'bandpass', freq: 900 + r() * 1100, q: 1.5, vol: 0.02 + r() * 0.03 });
    },
  },
  // a slow swallow of water
  water: {
    first: [3, 7],
    gap: [6, 14],
    fire({ voice, r }, t) {
      const f = 150 + r() * 60;
      voice(t, f, 0.34, { vol: 0.05, slideTo: f * 0.6, rev: 1 });
      voice(t + 0.12, f * 1.3, 0.3, { vol: 0.03, slideTo: f * 0.7, rev: 1 });
    },
  },
  // a bell tolling far off across the fields, two or three slow strokes
  toll: {
    first: [10, 20],
    gap: [26, 52],
    fire({ voice, r }, t) {
      const strokes = 2 + Math.floor(r() * 2);
      const f = 98 + r() * 18;
      for (let k = 0; k < strokes; k++) {
        const at = t + k * (3.2 + r() * 0.6);
        [1, 2.0, 2.4, 3.0, 4.2, 5.4].forEach((m, i) =>
          voice(at + i * 0.003, f * m, 7 - i * 0.9, { vol: [0.04, 0.024, 0.018, 0.012, 0.008, 0.005][i], attack: 0.01, rev: 1.6, filter: 1600 }),
        );
        voice(at, f * 0.5, 6, { vol: 0.03, attack: 0.03, rev: 1.2 });
      }
    },
  },
  // a drop falling a long way into a pool, and the cave answering twice
  echo: {
    first: [4, 8],
    gap: [7, 16],
    fire({ voice, hit, r }, t) {
      const f = 520 + r() * 400;
      for (let k = 0; k < 3; k++) {
        const at = t + k * (0.42 + r() * 0.1);
        voice(at, f * (1 - k * 0.04), 0.3, { vol: 0.045 / (1 + k * 1.6), slideTo: f * 0.62, rev: 2 });
      }
      // now and then a stone knocked loose, far down a gallery
      if (r() < 0.35) {
        hit(t + 1.4, 0.1, { type: 'lowpass', freq: 300, vol: 0.06, rev: 2 });
        hit(t + 1.9, 0.1, { type: 'lowpass', freq: 260, vol: 0.025, rev: 2 });
      }
    },
  },
  // a wave slapping on stone, then running back
  lap: {
    first: [2, 5],
    gap: [3, 7],
    fire({ hit, r }, t) {
      const f = 340 + r() * 220;
      hit(t, 0.35, { freq: f, freqTo: f * 0.55, q: 1.4, vol: 0.05, attack: 0.08, rev: 0.6 });
      hit(t + 0.3, 0.7, { freq: f * 1.6, freqTo: f * 0.8, q: 2, vol: 0.02, attack: 0.2, release: 0.4, rev: 0.6 });
    },
  },
  // old timbers creaking as the water pushes at them
  creak: {
    first: [6, 12],
    gap: [12, 26],
    fire({ voice, r }, t) {
      const f = 140 + r() * 120;
      const dur = 0.8 + r() * 1.2;
      voice(t, f, dur, { type: 'sawtooth', vol: 0.022, attack: dur * 0.3, release: dur * 0.3, slideTo: f * (1.15 + r() * 0.3), filter: 900, rev: 0.8 });
      voice(t, f * 2.03, dur, { type: 'square', vol: 0.007, attack: dur * 0.4, release: dur * 0.3, slideTo: f * 2.5, filter: 1300, rev: 0.8 });
    },
  },
  // a bell rung under the water: dull, wavering, swallowed
  drowned: {
    first: [14, 26],
    gap: [30, 60],
    fire({ voice, r }, t) {
      const f = 150 + r() * 30;
      [1, 2.1, 2.7, 3.6].forEach((m, i) => voice(t + i * 0.005, f * m, 5 - i, { vol: 0.03 / (1 + i), attack: 0.02, rev: 1.4, filter: 420, filterTo: 220, slideTo: f * m * 0.985 }));
    },
  },
  // stone settling high up, then dust trickling down a long way
  settle: {
    first: [5, 10],
    gap: [8, 18],
    fire({ hit, r }, t) {
      hit(t, 0.12, { type: 'lowpass', freq: 240, vol: 0.06, rev: 2 });
      const n = 6 + Math.floor(r() * 8);
      for (let k = 0; k < n; k++) hit(t + 0.2 + k * (0.08 + r() * 0.12), 0.03, { freq: 2200 + r() * 1800, q: 2, vol: 0.006 + r() * 0.008, rev: 1.6 });
      hit(t + 0.3, 2.2, { freq: 1400, freqTo: 700, q: 0.8, vol: 0.012, attack: 0.6, release: 1.2, rev: 1.6 });
    },
  },
  // wind through the broken gate
  gust: {
    first: [4, 9],
    gap: [10, 22],
    fire({ hit, r }, t) {
      const dur = 4 + r() * 3;
      const f = 240 + r() * 120;
      hit(t, dur, { freq: f, freqTo: f * 1.9, q: 2.2, vol: 0.085, attack: dur * 0.5, release: dur * 0.45, rev: 0.5 });
    },
  },
  // a bigger wave comes in, breaks, and runs back over the stones
  surf: {
    first: [2, 5],
    gap: [7, 13],
    fire({ hit, r }, t) {
      const f = 380 + r() * 160;
      const up = 1.4 + r() * 0.8;
      hit(t, up + 1.6, { type: 'lowpass', freq: f, freqTo: f * 2.6, q: 0.7, vol: 0.09, attack: up, release: 1.4, rev: 0.4 });
      hit(t + up, 2.8, { freq: 2600, freqTo: 1300, q: 0.8, vol: 0.016, attack: 0.5, release: 2, rev: 0.4 });
    },
  },
  // a gull or two, somewhere over the water: each cry breaks and falls
  gulls: {
    first: [5, 12],
    gap: [13, 30],
    fire({ voice, r }, t) {
      const f = 880 + r() * 260;
      let at = t;
      for (let k = 0, n = 2 + Math.floor(r() * 4); k < n; k++) {
        const dur = (k ? 0.24 : 0.42) + r() * 0.1;
        voice(at, f * 1.25, dur, { type: 'triangle', vol: 0.016, attack: 0.04, release: dur * 0.5, slideTo: f * 0.8, rev: 1.4 });
        voice(at, f * 2.52, dur, { vol: 0.005, attack: 0.04, release: dur * 0.5, slideTo: f * 1.62, rev: 1.4 });
        at += dur + 0.08 + r() * 0.12;
      }
    },
  },
  // sand let go by the crest of a dune: a hiss, and under it the dune hums
  sand: {
    first: [6, 12],
    gap: [14, 30],
    fire({ voice, hit, r }, t) {
      const dur = 3 + r() * 2;
      hit(t, dur, { type: 'highpass', freq: 3400, freqTo: 2400, q: 0.5, vol: 0.011, attack: dur * 0.4, release: dur * 0.5, rev: 0.4 });
      if (r() < 0.4) voice(t + 0.6, 78 + r() * 14, dur, { type: 'triangle', vol: 0.03, attack: dur * 0.4, release: dur * 0.5, filter: 240, rev: 0.7 });
    },
  },
  // the ice gives: a crack that runs off, high to low, and the deep note after it
  ice: {
    first: [6, 12],
    gap: [12, 28],
    fire({ voice, hit, r }, t) {
      const f = 1500 + r() * 900;
      hit(t, 0.05, { type: 'highpass', freq: 1800, vol: 0.03, rev: 2 });
      voice(t, f, 0.5, { vol: 0.026, attack: 0.003, slideTo: f * 0.12, rev: 2 });
      if (r() < 0.5) voice(t + 0.16, f * 1.3, 0.4, { vol: 0.012, attack: 0.003, slideTo: f * 0.16, rev: 2 });
      voice(t + 0.3, 92, 3.4, { vol: 0.05, attack: 0.5, release: 2, slideTo: 58, rev: 1.6 });
    },
  },
  // the wood's small voices: one frog, and another answers; or a bird nobody has seen
  night: {
    first: [3, 7],
    gap: [6, 15],
    fire({ voice, r }, t) {
      if (r() < 0.65) {
        for (const [at, f] of [[0, 190 + r() * 60], [0.9 + r() * 0.5, 150 + r() * 40]])
          for (let k = 0; k < 4; k++) voice(t + at + k * 0.075, f, 0.07, { type: 'sawtooth', vol: 0.016, attack: 0.01, slideTo: f * 1.25, filter: 720, rev: 0.9 });
        return;
      }
      const f = 700 + r() * 500;
      voice(t, f, 0.5, { vol: 0.016, attack: 0.08, release: 0.2, slideTo: f * 1.05, rev: 1.8 });
      voice(t + 0.62, f * 1.34, 0.8, { vol: 0.014, attack: 0.08, release: 0.5, slideTo: f * 0.9, rev: 1.8 });
    },
  },
  choir: null,
};
