// Every sound effect of the game, by name: what each one is made of. audio.ts carries them out.

interface Common {
  vol?: number;
  attack?: number;
  /** Seconds from now. */
  delay?: number;
  /** Share sent to the vault's reverb. */
  rev?: number;
}
export interface ToneOptions extends Common {
  type?: OscillatorType;
  /** The pitch it glides to, as a share of its own. */
  slide?: number;
  /** Low-pass cutoff. */
  filter?: number;
}
export interface HissOptions extends Common {
  type?: BiquadFilterType;
  freq?: number;
  q?: number;
  /** The frequency the filter sweeps to, as a share of its own. */
  sweep?: number;
}

/** What an effect is built with. */
export interface Kit {
  /** A note. */
  tone(freq: number, dur: number, o?: ToneOptions): void;
  /** Filtered noise. */
  hiss(dur: number, o?: HissOptions): void;
  /** Notes together, a breath apart. */
  chord(freqs: number[], dur: number, o?: ToneOptions): void;
  /** The background gives way for so many seconds. */
  duck(sec: number): void;
  /** The collapse's tense layer starts in the background. */
  collapse(): void;
}

const r = Math.random;

/** Someone let go, or a seal undone. */
const setFree = ({ tone, duck }: Kit) => {
  duck(1.6);
  [392, 494, 587, 784].forEach((f, i) => tone(f, 1.2, { type: 'triangle', vol: 0.08, delay: i * 0.1, rev: 0.7 }));
};

export const SOUNDS: Readonly<Record<string, (k: Kit) => void>> = {
  click({ tone, hiss }) {
    // a small iron catch: a tick of noise and two inharmonic partials that die at once
    hiss(0.025, { freq: 4200, q: 3, vol: 0.07 });
    tone(1840 + r() * 60, 0.06, { type: 'sine', vol: 0.035 });
    tone(2710 + r() * 80, 0.045, { type: 'sine', vol: 0.02 });
  },
  hover({ hiss }) {
    // the faintest scrape, for the pointer passing over a forged control
    hiss(0.03, { freq: 5200 + r() * 800, q: 5, vol: 0.018 });
  },
  select({ tone, hiss }) {
    // a heavy latch: a low knock and a short ring of struck iron
    tone(118, 0.09, { type: 'sine', vol: 0.16 });
    hiss(0.05, { freq: 1800, q: 1.5, vol: 0.08 });
    [1180, 1730, 2590].forEach((f, i) => tone(f, 0.35 - i * 0.08, { type: 'sine', vol: 0.03 - i * 0.007, delay: 0.01, rev: 0.25 }));
  },
  buy({ tone, hiss }) {
    tone(1318, 0.12, { type: 'square', vol: 0.05, filter: 3000 });
    tone(1760, 0.2, { type: 'square', vol: 0.05, delay: 0.07, filter: 3000 });
    hiss(0.15, { freq: 6000, vol: 0.05, q: 4 });
  },
  error({ tone }) {
    tone(180, 0.18, { type: 'sawtooth', vol: 0.08, filter: 700 });
  },
  dice({ tone, hiss }) {
    for (let i = 0; i < 6; i++) hiss(0.04, { freq: 2500 + r() * 2000, q: 6, vol: 0.18 * (1 - i / 7), delay: i * 0.07 + r() * 0.03 });
    for (let i = 0; i < 4; i++) tone(300 + r() * 200, 0.04, { type: 'triangle', vol: 0.12, delay: i * 0.09 + 0.02 });
  },
  step({ hiss }) {
    hiss(0.07, { freq: 420 + r() * 120, q: 1.4, vol: 0.12, type: 'lowpass' });
  },
  step_water({ tone, hiss }) {
    hiss(0.14, { freq: 520 + r() * 160, sweep: 0.55, q: 1.5, vol: 0.14, type: 'bandpass', rev: 0.2 });
    tone(420 + r() * 200, 0.06, { type: 'sine', vol: 0.04, slide: 1.7, delay: 0.03 });
  },
  step_rubble({ hiss }) {
    hiss(0.09, { freq: 1100 + r() * 400, q: 1.2, vol: 0.11, type: 'bandpass' });
    hiss(0.05, { freq: 2400 + r() * 800, q: 2.5, vol: 0.05, delay: 0.04 });
  },
  step_gravel({ hiss }) {
    hiss(0.075, { freq: 1650 + r() * 550, q: 1.0, vol: 0.095, type: 'bandpass' });
    hiss(0.04, { freq: 3100 + r() * 900, q: 2.2, vol: 0.04, delay: 0.03 });
  },
  step_wood({ tone, hiss }) {
    tone(138 + r() * 28, 0.065, { type: 'triangle', vol: 0.11, slide: 0.72 });
    hiss(0.045, { freq: 620 + r() * 140, q: 2.0, vol: 0.07, type: 'bandpass' });
  },
  stepMonster({ hiss }) {
    hiss(0.09, { freq: 260 + r() * 80, q: 1.2, vol: 0.13, type: 'lowpass' });
  },
  stepMonster_water({ tone, hiss }) {
    hiss(0.16, { freq: 390 + r() * 120, sweep: 0.5, q: 1.3, vol: 0.15, type: 'bandpass', rev: 0.22 });
    tone(290 + r() * 110, 0.08, { type: 'sine', vol: 0.05, slide: 1.5, delay: 0.04 });
  },
  stepMonster_rubble({ hiss }) {
    hiss(0.11, { freq: 720 + r() * 260, q: 1.1, vol: 0.13, type: 'bandpass' });
    hiss(0.06, { freq: 1600 + r() * 500, q: 2.0, vol: 0.06, delay: 0.045 });
  },
  stepMonster_gravel({ tone, hiss }) {
    hiss(0.095, { freq: 1100 + r() * 320, q: 1.0, vol: 0.11, type: 'bandpass' });
    tone(110 + r() * 25, 0.05, { type: 'sine', vol: 0.05, slide: 0.65 });
  },
  stepMonster_wood({ tone, hiss }) {
    tone(92 + r() * 18, 0.085, { type: 'triangle', vol: 0.14, slide: 0.66 });
    hiss(0.06, { freq: 440 + r() * 100, q: 1.8, vol: 0.08, type: 'bandpass' });
  },
  door({ tone, hiss }) {
    tone(95, 0.7, { type: 'sawtooth', vol: 0.1, slide: 0.7, filter: 400, rev: 0.4 });
    hiss(0.6, { freq: 300, q: 3, vol: 0.12, sweep: 0.6, rev: 0.3 });
    tone(70, 0.25, { type: 'sine', vol: 0.3, delay: 0.55 });
  },
  alert({ tone }) {
    tone(220, 0.35, { type: 'sawtooth', vol: 0.09, filter: 1200, rev: 0.4 });
    tone(233, 0.35, { type: 'sawtooth', vol: 0.09, filter: 1200 });
    tone(110, 0.6, { type: 'sine', vol: 0.2 });
  },
  swing({ hiss }) {
    hiss(0.18, { freq: 900, sweep: 3, q: 2, vol: 0.18 });
  },
  swing_blade({ tone, hiss }) {
    hiss(0.16, { freq: 1450, sweep: 2.8, q: 2.4, vol: 0.17 });
    tone(2450 + r() * 300, 0.07, { type: 'sine', vol: 0.025, delay: 0.04 });
  },
  swing_heavy({ tone, hiss }) {
    hiss(0.26, { freq: 420, sweep: 2.2, q: 1.2, vol: 0.24 });
    tone(92, 0.18, { type: 'sawtooth', vol: 0.055, slide: 0.6, filter: 320 });
  },
  swing_blunt({ tone, hiss }) {
    hiss(0.2, { freq: 600, sweep: 1.9, q: 1.4, vol: 0.19 });
    tone(135, 0.12, { type: 'triangle', vol: 0.06, slide: 0.65 });
  },
  bow({ tone, hiss }) {
    tone(160, 0.12, { type: 'triangle', vol: 0.18, slide: 0.6 });
    hiss(0.25, { freq: 3000, sweep: 0.4, q: 3, vol: 0.1, delay: 0.03 });
  },
  crossbow({ tone, hiss }) {
    hiss(0.06, { freq: 3200, q: 2, vol: 0.22 });
    tone(240, 0.08, { type: 'square', vol: 0.11, slide: 0.5, filter: 1600 });
    hiss(0.18, { freq: 4200, sweep: 0.45, q: 3, vol: 0.1, delay: 0.02 });
  },
  ash({ tone, hiss }) {
    hiss(0.4, { freq: 600, sweep: 2.5, q: 1.5, vol: 0.14 });
    tone(140, 0.3, { type: 'sawtooth', vol: 0.06, filter: 600 });
  },
  hit({ tone, hiss }) {
    hiss(0.12, { freq: 1800, q: 1, vol: 0.28 });
    tone(120, 0.18, { type: 'square', vol: 0.12, slide: 0.5, filter: 900 });
    tone(2400 + r() * 600, 0.15, { type: 'triangle', vol: 0.05 });
  },
  hit_blade({ tone, hiss }) {
    hiss(0.1, { freq: 2600, sweep: 0.55, q: 1.4, vol: 0.26 });
    tone(150, 0.12, { type: 'square', vol: 0.09, slide: 0.5, filter: 1200 });
    [1850, 2720].forEach((f, i) => tone(f + r() * 140, 0.18 - i * 0.04, { type: 'triangle', vol: 0.045 - i * 0.012, rev: 0.2 }));
  },
  hit_heavy({ tone, hiss }) {
    tone(72, 0.28, { type: 'sine', vol: 0.34, slide: 0.45 });
    hiss(0.16, { freq: 1100, sweep: 0.4, q: 0.8, vol: 0.3 });
    tone(140, 0.2, { type: 'sawtooth', vol: 0.11, slide: 0.42, filter: 700, rev: 0.28 });
  },
  hit_blunt({ tone, hiss }) {
    tone(96, 0.18, { type: 'sine', vol: 0.28, slide: 0.5 });
    hiss(0.11, { freq: 860, sweep: 0.5, q: 1.3, vol: 0.24 });
    tone(410 + r() * 90, 0.07, { type: 'triangle', vol: 0.08, slide: 0.6 });
  },
  hit_pierce({ tone, hiss }) {
    hiss(0.08, { freq: 3800, sweep: 0.4, q: 2.2, vol: 0.25 });
    tone(185, 0.1, { type: 'triangle', vol: 0.14, slide: 0.45 });
    tone(3100 + r() * 400, 0.09, { type: 'sine', vol: 0.035 });
  },
  hurt({ tone, hiss }) {
    hiss(0.14, { freq: 900, q: 1, vol: 0.26 });
    tone(200, 0.25, { type: 'sawtooth', vol: 0.1, slide: 0.6, filter: 800 });
  },
  block({ tone, hiss }) {
    tone(1800, 0.3, { type: 'triangle', vol: 0.1, rev: 0.3 });
    tone(2650, 0.22, { type: 'sine', vol: 0.07 });
    hiss(0.05, { freq: 4000, q: 2, vol: 0.15 });
  },
  heal({ tone }) {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, { type: 'sine', vol: 0.08, delay: i * 0.07, rev: 0.5 }));
  },
  death({ tone, hiss }) {
    tone(140, 0.6, { type: 'sawtooth', vol: 0.1, slide: 0.4, filter: 700, rev: 0.4 });
    hiss(0.9, { freq: 500, sweep: 0.3, vol: 0.12, rev: 0.3 });
  },
  heroDeath({ tone, duck }) {
    duck(2);
    [392, 349, 311, 262].forEach((f, i) => tone(f, 0.9, { type: 'triangle', vol: 0.1, delay: i * 0.28, rev: 0.6 }));
  },
  heroDown({ tone, duck }) {
    duck(1.2);
    tone(98, 0.5, { type: 'sine', vol: 0.2, slide: 0.55 });
    [349, 262].forEach((f, i) => tone(f, 0.8, { type: 'triangle', vol: 0.09, delay: 0.12 + i * 0.3, rev: 0.6 }));
  },
  raise({ tone }) {
    [262, 330, 392, 523].forEach((f, i) => tone(f, 0.55, { type: 'triangle', vol: 0.07, delay: i * 0.09, rev: 0.5 }));
  },
  /** The company reaches a level: a low bell, and a chord opening over it. */
  levelUp({ tone, hiss, duck }) {
    duck(1.8);
    tone(131, 1.8, { type: 'triangle', vol: 0.13, rev: 0.7 });
    [262, 392, 523, 659].forEach((f, i) => tone(f, 1.3 - i * 0.12, { type: 'triangle', vol: 0.06, delay: 0.12 + i * 0.13, rev: 0.6 }));
    hiss(1.1, { freq: 1800, sweep: 2.6, q: 2.5, vol: 0.04, attack: 0.35, rev: 0.6 });
  },
  /** Each hero takes what they chose, one after the other. */
  levels({ tone, hiss, duck }) {
    duck(1.4);
    [392, 494, 587, 784].forEach((f, i) => {
      tone(f, 0.7, { type: 'triangle', vol: 0.075, delay: i * 0.16, rev: 0.6 });
      tone(f * 2, 0.5, { type: 'sine', vol: 0.025, delay: i * 0.16, rev: 0.7 });
    });
    hiss(0.9, { freq: 2600, sweep: 2, q: 3, vol: 0.05, attack: 0.2, rev: 0.5 });
  },
  spell_ember({ tone, hiss }) {
    hiss(0.8, { freq: 400, sweep: 4, q: 0.8, vol: 0.22, rev: 0.3 });
    tone(90, 0.6, { type: 'sawtooth', vol: 0.1, slide: 1.6, filter: 900 });
  },
  spell_frost({ tone, hiss }) {
    [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, 0.7, { type: 'sine', vol: 0.05, delay: i * 0.05, rev: 0.7 }));
    hiss(0.6, { freq: 7000, q: 2, vol: 0.06 });
  },
  spell_storm({ tone, hiss }) {
    hiss(0.08, { freq: 5000, q: 0.6, vol: 0.4 });
    hiss(0.9, { freq: 200, type: 'lowpass', vol: 0.35, delay: 0.05, rev: 0.6 });
    tone(55, 0.8, { type: 'sawtooth', vol: 0.12, filter: 300, delay: 0.05 });
  },
  spell_grove({ tone, hiss }) {
    [587, 740, 880, 1175].forEach((f, i) => tone(f, 0.8, { type: 'triangle', vol: 0.06, delay: i * 0.09, rev: 0.6 }));
    hiss(0.6, { freq: 2500, q: 0.6, vol: 0.05 });
  },
  spell_wind({ hiss }) {
    hiss(0.75, { freq: 650, sweep: 2.8, q: 1.8, vol: 0.2, attack: 0.08, rev: 0.5 });
    hiss(0.55, { freq: 1800, sweep: 0.4, q: 2.2, vol: 0.12, delay: 0.12, rev: 0.4 });
  },
  spell_kindle({ tone, hiss }) {
    tone(220, 0.45, { type: 'triangle', vol: 0.12, slide: 1.9, filter: 1400, rev: 0.4 });
    hiss(0.45, { freq: 700, sweep: 3.2, q: 1.1, vol: 0.14, attack: 0.04, rev: 0.35 });
  },
  spell_lance({ tone, hiss }) {
    tone(2400, 0.22, { type: 'sine', vol: 0.09, slide: 0.45, rev: 0.4 });
    hiss(0.24, { freq: 5200, sweep: 0.35, q: 2.4, vol: 0.18, rev: 0.3 });
  },
  resist({ tone, hiss }) {
    [660, 990].forEach((f, i) => tone(f, 0.28, { type: 'sine', vol: 0.07, delay: i * 0.04, rev: 0.45 }));
    hiss(0.14, { freq: 3800, q: 3, vol: 0.06 });
  },
  thaw({ tone, hiss }) {
    hiss(0.18, { freq: 4400, sweep: 0.4, q: 2.5, vol: 0.1 });
    for (let i = 0; i < 4; i++) tone(1900 + r() * 900, 0.08, { type: 'sine', vol: 0.035, delay: i * 0.04 });
  },
  buff({ tone }) {
    [440, 554, 659].forEach((f, i) => tone(f, 0.36, { type: 'triangle', vol: 0.06, delay: i * 0.05, rev: 0.45 }));
  },
  // a blade brought up against a shield's rim
  guard({ tone, hiss }) {
    hiss(0.12, { freq: 2600, sweep: 1.6, q: 2.2, vol: 0.12 });
    tone(620, 0.28, { type: 'triangle', vol: 0.09, delay: 0.07, rev: 0.35 });
    tone(1240, 0.2, { type: 'sine', vol: 0.05, delay: 0.07, rev: 0.4 });
  },
  battle_cry({ tone, hiss, duck }) {
    duck(0.8);
    tone(147, 0.5, { type: 'sawtooth', vol: 0.11, slide: 1.25, filter: 900, rev: 0.45 });
    tone(220, 0.48, { type: 'triangle', vol: 0.09, slide: 1.2, delay: 0.06, rev: 0.5 });
    hiss(0.35, { freq: 900, sweep: 1.8, q: 1.2, vol: 0.12 });
  },
  rune_aegis({ tone, hiss, duck }) {
    duck(0.8);
    [392, 587, 784, 1175].forEach((f, i) => tone(f, 0.65, { type: 'sine', vol: 0.07, delay: i * 0.05, rev: 0.65 }));
    hiss(0.5, { freq: 4800, q: 2.2, vol: 0.06, attack: 0.06, rev: 0.5 });
  },
  enemyTurn({ tone }) {
    tone(73, 0.65, { type: 'sawtooth', vol: 0.08, slide: 0.72, filter: 320, rev: 0.5 });
    tone(110, 0.55, { type: 'triangle', vol: 0.05, slide: 0.85, delay: 0.08, rev: 0.5 });
  },
  round({ tone }) {
    tone(294, 0.4, { type: 'triangle', vol: 0.06, rev: 0.55 });
    tone(440, 0.5, { type: 'sine', vol: 0.045, delay: 0.08, rev: 0.6 });
  },
  freeze({ tone, hiss }) {
    hiss(0.5, { freq: 6000, sweep: 0.5, q: 3, vol: 0.12 });
    tone(3000, 0.4, { type: 'sine', vol: 0.04, rev: 0.5 });
  },
  trap_pit({ tone, hiss }) {
    hiss(0.7, { freq: 300, sweep: 0.3, vol: 0.3, type: 'lowpass', rev: 0.4 });
    tone(70, 0.4, { vol: 0.35, delay: 0.4 });
  },
  trap_spear({ tone, hiss }) {
    for (let i = 0; i < 3; i++) hiss(0.08, { freq: 3500, q: 4, vol: 0.2, delay: i * 0.05 });
    tone(900, 0.2, { type: 'square', vol: 0.06, filter: 2500 });
  },
  trap_glyph({ tone, hiss }) {
    hiss(1, { freq: 300, sweep: 5, q: 0.7, vol: 0.3, rev: 0.4 });
    tone(60, 0.8, { type: 'sawtooth', vol: 0.15, filter: 400 });
  },
  trap_net({ hiss }) {
    hiss(0.35, { freq: 900, sweep: 0.4, q: 1, vol: 0.2 });
    hiss(0.12, { freq: 400, type: 'lowpass', vol: 0.25, delay: 0.3 });
  },
  trap_gas({ hiss }) {
    hiss(1.3, { freq: 2600, sweep: 0.5, q: 1.5, vol: 0.2, attack: 0.08 });
  },
  trap_alarm({ tone }) {
    for (let i = 0; i < 7; i++) tone(1500 + (i % 3) * 330, 0.35, { type: 'triangle', vol: 0.08, delay: i * 0.07, rev: 0.5 });
  },
  trap_frost({ tone, hiss }) {
    hiss(0.7, { freq: 5200, sweep: 0.5, q: 3, vol: 0.14 });
    tone(2600, 0.5, { type: 'sine', vol: 0.05, rev: 0.6 });
  },
  trap_boulder({ tone, hiss }) {
    hiss(1.4, { freq: 160, sweep: 1.5, type: 'lowpass', vol: 0.45, rev: 0.4 });
    tone(48, 1.2, { type: 'sine', vol: 0.4 });
  },
  trap_whirl({ tone }) {
    [330, 495, 742, 1113].forEach((f, i) => tone(f, 0.5, { type: 'sine', vol: 0.07, delay: i * 0.07, slide: 1.4, rev: 0.7 }));
  },
  trap_drain({ tone, hiss }) {
    tone(620, 0.9, { type: 'sine', vol: 0.1, slide: 0.3, rev: 0.6 });
    hiss(0.8, { freq: 1800, sweep: 0.3, q: 2, vol: 0.08 });
  },
  trap_lodestone({ tone }) {
    tone(70, 0.9, { type: 'sawtooth', vol: 0.12, filter: 500 });
    tone(1180, 0.5, { type: 'triangle', vol: 0.08, delay: 0.35, rev: 0.5 });
  },
  trap_maw({ tone, hiss }) {
    hiss(0.3, { freq: 500, q: 1.5, vol: 0.25 });
    tone(110, 0.15, { type: 'square', vol: 0.2, delay: 0.25, filter: 700 });
  },
  trap_ash({ hiss }) {
    hiss(1.1, { freq: 420, sweep: 2, type: 'lowpass', vol: 0.32, rev: 0.3 });
  },
  gong({ tone }) {
    [98, 147, 233, 370, 554].forEach((f, i) => tone(f, 2.6 - i * 0.35, { type: 'sine', vol: 0.16 - i * 0.022, rev: 0.8 }));
  },
  pour({ tone, hiss }) {
    hiss(0.15, { freq: 1900, q: 1, vol: 0.25 });
    for (let i = 0; i < 6; i++) tone(190 + r() * 120, 0.12, { type: 'sine', vol: 0.1, delay: 0.12 + i * 0.09, slide: 0.7 });
  },
  steam({ hiss }) {
    hiss(1.2, { freq: 3800, sweep: 0.7, q: 0.8, vol: 0.3, attack: 0.03, rev: 0.3 });
  },
  whet({ hiss }) {
    for (let i = 0; i < 3; i++) hiss(0.24, { freq: 4200 + i * 400, sweep: 1.4, q: 5, vol: 0.12, delay: i * 0.26 });
  },
  ballista({ tone, hiss }) {
    tone(120, 0.12, { type: 'square', vol: 0.25, filter: 900 });
    hiss(0.35, { freq: 1600, sweep: 0.4, q: 1.2, vol: 0.22, delay: 0.04 });
    tone(55, 0.5, { type: 'sine', vol: 0.4, delay: 0.24 });
  },
  rope({ hiss }) {
    for (let i = 0; i < 4; i++) hiss(0.12, { freq: 650 + (i % 2) * 180, q: 2.5, vol: 0.09, delay: i * 0.13 });
  },
  slide({ hiss }) {
    hiss(0.45, { freq: 2400, sweep: 0.6, q: 1.4, vol: 0.12 });
  },
  boneCrack({ tone, hiss }) {
    for (let i = 0; i < 4; i++) {
      hiss(0.04, { freq: 1700 + r() * 900, q: 3, vol: 0.16, delay: i * 0.05 });
      tone(420 + r() * 200, 0.04, { type: 'square', vol: 0.05, delay: i * 0.05, filter: 1800 });
    }
  },
  search({ hiss }) {
    for (let i = 0; i < 3; i++) hiss(0.1, { freq: 1500 + i * 300, q: 3, vol: 0.06, delay: i * 0.12 });
  },
  found({ tone }) {
    tone(659, 0.15, { type: 'triangle', vol: 0.1 });
    tone(988, 0.3, { type: 'triangle', vol: 0.1, delay: 0.1, rev: 0.4 });
  },
  disarm({ tone }) {
    tone(1200, 0.05, { type: 'square', vol: 0.06, filter: 3000 });
    tone(800, 0.05, { type: 'square', vol: 0.06, delay: 0.1, filter: 3000 });
    tone(600, 0.2, { type: 'triangle', vol: 0.1, delay: 0.2 });
  },
  chest({ tone, hiss }) {
    tone(140, 0.4, { type: 'sawtooth', vol: 0.07, slide: 1.4, filter: 600 });
    hiss(0.35, { freq: 500, q: 2, vol: 0.1 });
  },
  gold({ tone }) {
    for (let i = 0; i < 6; i++) tone(1800 + r() * 1600, 0.12, { type: 'triangle', vol: 0.05, delay: i * 0.05 + r() * 0.03 });
  },
  drop({ tone }) {
    tone(440, 0.3, { type: 'triangle', vol: 0.08, slide: 0.5 });
  },
  coins({ tone, hiss }) {
    // a spill of coins: clinks that crowd together and settle, each a pair of inharmonic partials
    for (let i = 0; i < 10; i++) {
      const at = 0.03 + Math.pow(i / 10, 0.8) * 0.42 + r() * 0.02;
      const f = 2300 + r() * 1900;
      const v = 0.045 * (1 - i / 14);
      tone(f, 0.09 + r() * 0.06, { type: 'sine', vol: v, delay: at });
      tone(f * 1.48, 0.06, { type: 'sine', vol: v * 0.5, delay: at });
      hiss(0.02, { freq: 6500, q: 4, vol: v * 1.4, delay: at });
    }
  },
  glass({ tone, hiss }) {
    // a flask shattering: a bright crack, glass tinkling down, a dull thud under it
    hiss(0.16, { freq: 5200, q: 0.8, vol: 0.24, sweep: 0.6 });
    tone(95, 0.16, { type: 'sine', vol: 0.18, slide: 0.6 });
    for (let i = 0; i < 9; i++) tone(3200 + r() * 3600, 0.05 + r() * 0.12, { type: 'sine', vol: 0.03 + r() * 0.025, delay: 0.02 + r() * 0.3 });
  },
  smoke({ tone, hiss }) {
    // a soft clay pop, then a long hiss of smoke rolling out
    tone(140, 0.12, { type: 'sine', vol: 0.18, slide: 0.5 });
    hiss(0.08, { freq: 900, q: 0.8, vol: 0.14 });
    hiss(1.4, { freq: 1400, sweep: 0.25, q: 0.5, vol: 0.12, attack: 0.15, delay: 0.04, rev: 0.4 });
  },
  crit({ tone, hiss }) {
    // a crushing blow: a deep thump, a crack, and a short ring of struck steel
    tone(78, 0.35, { type: 'sine', vol: 0.32, slide: 0.45 });
    hiss(0.09, { freq: 2600, q: 0.7, vol: 0.32 });
    tone(160, 0.22, { type: 'square', vol: 0.08, slide: 0.5, filter: 1100 });
    [1320, 1980, 2970].forEach((f, i) => tone(f + r() * 30, 0.5 - i * 0.1, { type: 'triangle', vol: 0.05 - i * 0.012, delay: 0.015, rev: 0.4 }));
  },
  scroll({ tone, hiss }) {
    // parchment catching fire: a whoosh of flame and crackles as it burns away
    hiss(0.7, { freq: 500, sweep: 3.5, q: 0.9, vol: 0.18, attack: 0.05, rev: 0.3 });
    for (let i = 0; i < 7; i++) hiss(0.015, { freq: 3000 + r() * 2500, q: 3, vol: 0.09, delay: 0.08 + r() * 0.55 });
    tone(220, 0.4, { type: 'sawtooth', vol: 0.04, slide: 1.8, filter: 1200 });
  },
  spawn({ tone, hiss }) {
    hiss(0.9, { freq: 150, sweep: 6, q: 1.5, vol: 0.2, rev: 0.6 });
    tone(55, 0.9, { type: 'sawtooth', vol: 0.1, filter: 300 });
  },
  free: setFree,
  seal: setFree,
  escape({ tone }) {
    [523, 659, 784].forEach((f, i) => tone(f, 0.4, { type: 'triangle', vol: 0.08, delay: i * 0.12 }));
  },
  cleave({ tone, hiss }) {
    hiss(0.2, { freq: 1200, sweep: 3, q: 2, vol: 0.2 });
    tone(330, 0.2, { type: 'square', vol: 0.06, filter: 1500 });
  },
  boss({ tone, hiss, duck }) {
    duck(2.5);
    tone(41, 2, { type: 'sawtooth', vol: 0.25, filter: 300, rev: 0.6 });
    tone(61.7, 2, { type: 'sawtooth', vol: 0.15, filter: 300 });
    hiss(2, { freq: 120, type: 'lowpass', vol: 0.3, rev: 0.4 });
  },
  holy({ tone, hiss }) {
    [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.9, { type: 'sine', vol: 0.07, delay: i * 0.04, rev: 0.8 }));
    hiss(0.6, { freq: 2000, sweep: 0.5, vol: 0.1 });
  },
  victory({ chord, duck }) {
    duck(4);
    [
      [262, 330, 392],
      [294, 370, 440],
      [330, 415, 494],
      [392, 494, 587, 784],
    ].forEach((ch, i) => chord(ch, i === 3 ? 2.2 : 0.45, { type: 'triangle', vol: 0.07, delay: i * 0.32, rev: 0.6 }));
  },
  defeat({ chord, duck }) {
    duck(4);
    [
      [220, 262, 330],
      [196, 233, 294],
      [175, 208, 262],
      [147, 175, 220],
    ].forEach((ch, i) => chord(ch, i === 3 ? 2.5 : 0.7, { type: 'sawtooth', vol: 0.04, delay: i * 0.55, rev: 0.7, filter: 900 }));
  },
  page({ hiss }) {
    hiss(0.18, { freq: 3000, sweep: 0.5, q: 0.7, vol: 0.06 });
  },
  tide({ tone, hiss, duck }) {
    // the Ash Tide rises: a low boom far below, a slow breath of wind, a cold beating pair
    duck(1.8);
    tone(46, 1.8, { type: 'sine', vol: 0.34, slide: 0.7, attack: 0.04, rev: 0.6 });
    tone(69, 1.4, { type: 'sawtooth', vol: 0.06, slide: 0.75, filter: 260, attack: 0.08 });
    hiss(2.2, { freq: 180, type: 'lowpass', vol: 0.22, attack: 0.3, rev: 0.5 });
    hiss(1.8, { freq: 900, sweep: 0.3, q: 0.8, vol: 0.05, attack: 0.5, delay: 0.2, rev: 0.6 });
    tone(110, 1.6, { type: 'triangle', vol: 0.04, delay: 0.3, filter: 500, rev: 0.6 });
    tone(116.5, 1.6, { type: 'triangle', vol: 0.04, delay: 0.3, filter: 500 });
  },
  ebb({ tone, hiss }) {
    // the tide falls back: a soft, rising breath with a warm glint
    hiss(1.1, { freq: 300, sweep: 3, q: 0.7, vol: 0.06, attack: 0.3, rev: 0.5 });
    [392, 587].forEach((f, i) => tone(f, 0.9, { type: 'sine', vol: 0.035, delay: 0.15 + i * 0.12, rev: 0.6 }));
  },
  stir({ tone, hiss }) {
    // something moving far off in the dark: a distant scrape and a dragging step
    hiss(0.6, { freq: 700 + r() * 200, sweep: 0.6, q: 2.5, vol: 0.05, attack: 0.15, rev: 0.8 });
    hiss(0.35, { freq: 380, q: 1.6, vol: 0.05, type: 'bandpass', delay: 0.55, attack: 0.05, rev: 0.8 });
    tone(62, 0.5, { type: 'sine', vol: 0.08, delay: 0.6, rev: 0.6 });
  },
  rumble({ tone, hiss }) {
    // stone grinding: a deep rolling roar with grit falling through it
    tone(38, 1.4, { type: 'sawtooth', vol: 0.16, filter: 140, attack: 0.1, rev: 0.4 });
    hiss(1.5, { freq: 120, type: 'lowpass', vol: 0.4, attack: 0.12, rev: 0.4 });
    for (let i = 0; i < 6; i++) hiss(0.05, { freq: 1500 + r() * 1500, q: 2, vol: 0.06, delay: 0.2 + r() * 1.0 });
  },
  cart({ tone, hiss }) {
    // iron wheels on iron rails: a rolling clatter that rushes past and away
    hiss(1.6, { freq: 500, sweep: 0.5, q: 1.2, vol: 0.2, attack: 0.2, rev: 0.4 });
    tone(55, 1.5, { type: 'sawtooth', vol: 0.1, slide: 0.6, filter: 300, attack: 0.15 });
    for (let i = 0; i < 12; i++) tone(900 + r() * 300, 0.04, { type: 'square', vol: 0.025 * (1 - i / 14), delay: 0.1 + i * 0.11, filter: 2200 });
    hiss(0.3, { freq: 5000, q: 3, vol: 0.06, delay: 0.5, sweep: 0.5 });
  },
  erupt({ tone, hiss }) {
    // a vent bursts: a thump, a roar of flame, crackling embers
    tone(52, 0.7, { type: 'sine', vol: 0.36, slide: 0.5 });
    hiss(1.4, { freq: 350, sweep: 3, q: 0.7, vol: 0.32, attack: 0.04, rev: 0.4 });
    hiss(0.9, { freq: 160, type: 'lowpass', vol: 0.3 });
    for (let i = 0; i < 10; i++) hiss(0.02, { freq: 2500 + r() * 3000, q: 3, vol: 0.07, delay: 0.2 + r() * 1.1 });
  },
  kindle({ tone, hiss }) {
    // fire caught: a soft whump and a rising roar of flame
    tone(80, 0.3, { type: 'sine', vol: 0.22, slide: 1.5 });
    hiss(1.0, { freq: 300, sweep: 4, q: 0.8, vol: 0.2, attack: 0.06, rev: 0.4 });
    for (let i = 0; i < 6; i++) hiss(0.015, { freq: 3000 + r() * 2500, q: 3, vol: 0.07, delay: 0.25 + r() * 0.6 });
  },
  pray({ tone, duck }) {
    // a held, hushed chord and a small bell
    duck(1.6);
    [294, 440, 587].forEach((f, i) => tone(f, 1.6, { type: 'sine', vol: 0.05, attack: 0.25, delay: i * 0.08, rev: 0.8 }));
    tone(1175, 1.2, { type: 'sine', vol: 0.04, delay: 0.5, rev: 0.8 });
    tone(1762, 0.8, { type: 'sine', vol: 0.015, delay: 0.5 });
  },
  splash({ tone, hiss }) {
    // water welling up: a low gurgle and a few drops
    hiss(1.2, { freq: 400, sweep: 0.5, q: 1.5, vol: 0.14, attack: 0.25, rev: 0.4 });
    for (let i = 0; i < 6; i++) tone(500 + r() * 700, 0.08, { type: 'sine', vol: 0.05, slide: 1.8, delay: 0.1 + r() * 0.8 });
  },
  gloom({ tone, hiss }) {
    // darkness creeping in: a cold, falling whisper
    hiss(1.4, { freq: 2400, sweep: 0.25, q: 1.2, vol: 0.07, attack: 0.4, rev: 0.7 });
    tone(98, 1.4, { type: 'triangle', vol: 0.05, slide: 0.8, attack: 0.4, filter: 400, rev: 0.6 });
  },
  omen({ tone, hiss }) {
    // an ill omen: a glassy shiver and a hollow tone bending down
    hiss(0.9, { freq: 5000, sweep: 0.4, q: 4, vol: 0.05, attack: 0.2, rev: 0.8 });
    tone(330, 1.2, { type: 'sine', vol: 0.06, slide: 0.94, attack: 0.1, rev: 0.7 });
    tone(349, 1.2, { type: 'sine', vol: 0.05, slide: 0.92, attack: 0.1 });
  },
  fuse({ hiss }) {
    // a fuse spitting down to the powder
    hiss(0.5, { freq: 3800, q: 2.5, vol: 0.07, attack: 0.02, sweep: 0.8 });
    for (let i = 0; i < 6; i++) hiss(0.012, { freq: 4500 + r() * 2500, q: 4, vol: 0.06, delay: r() * 0.45 });
  },
  blast({ tone, hiss, duck }) {
    // a powder barrel: a deep boom, a tearing roar of flame, staves clattering down
    duck(1.2);
    tone(44, 1.1, { type: 'sine', vol: 0.5, slide: 0.45, attack: 0.004, rev: 0.6 });
    hiss(0.12, { freq: 2400, q: 0.5, vol: 0.4 });
    hiss(1.5, { freq: 320, sweep: 0.35, q: 0.6, vol: 0.38, attack: 0.01, rev: 0.6 });
    hiss(1.2, { freq: 130, type: 'lowpass', vol: 0.4, attack: 0.01 });
    for (let i = 0; i < 8; i++) tone(180 + r() * 220, 0.06, { type: 'triangle', vol: 0.06, delay: 0.45 + r() * 0.8, filter: 1400 });
  },
  chain({ tone, hiss }) {
    // a chain letting go: links rattling through a ring
    for (let i = 0; i < 7; i++) tone(1500 + r() * 900, 0.05, { type: 'triangle', vol: 0.045 * (1 - i / 9), delay: i * 0.035, filter: 3500 });
    hiss(0.25, { freq: 4200, q: 3, vol: 0.05 });
  },
  crash({ tone, hiss }) {
    // iron and candles hitting stone: a thud, a clang that rings off, grit
    tone(62, 0.5, { type: 'sine', vol: 0.4, slide: 0.55 });
    hiss(0.2, { freq: 1600, q: 0.7, vol: 0.3 });
    [410, 655, 990, 1460].forEach((f, i) => tone(f + r() * 20, 1.1 - i * 0.18, { type: 'triangle', vol: 0.05 - i * 0.008, delay: 0.01, rev: 0.6 }));
    hiss(0.9, { freq: 220, type: 'lowpass', vol: 0.2, delay: 0.05, rev: 0.4 });
    for (let i = 0; i < 6; i++) hiss(0.03, { freq: 2000 + r() * 2000, q: 2, vol: 0.05, delay: 0.1 + r() * 0.5 });
  },
  lever({ tone, hiss }) {
    // a heavy iron lever thrown: a grinding swing, then a clunk as it locks
    hiss(0.35, { freq: 700, sweep: 1.8, q: 2, vol: 0.09 });
    tone(90, 0.18, { type: 'square', vol: 0.12, delay: 0.38, filter: 500 });
    tone(58, 0.3, { type: 'sine', vol: 0.3, delay: 0.38 });
    tone(1240, 0.25, { type: 'triangle', vol: 0.04, delay: 0.39, rev: 0.4 });
  },
  gate({ tone, hiss }) {
    // the portcullis winched up: chains ratcheting through a pawl, iron grating on stone
    for (let i = 0; i < 12; i++) {
      tone(260 + r() * 60, 0.04, { type: 'square', vol: 0.05, delay: i * 0.1, filter: 1600 });
      hiss(0.03, { freq: 2600, q: 3, vol: 0.06, delay: i * 0.1 + 0.01 });
    }
    hiss(1.3, { freq: 380, q: 1.5, vol: 0.1, attack: 0.1, rev: 0.5 });
    tone(48, 1.2, { type: 'sawtooth', vol: 0.06, filter: 160, attack: 0.1 });
  },
  gateDown({ tone, hiss }) {
    // it drops: a rush of chain and a slam of iron bars into the sill
    hiss(0.35, { freq: 1800, sweep: 0.5, q: 1, vol: 0.12 });
    tone(52, 0.6, { type: 'sine', vol: 0.45, delay: 0.3, slide: 0.6 });
    [620, 930, 1390].forEach((f, i) => tone(f, 0.8 - i * 0.15, { type: 'triangle', vol: 0.05, delay: 0.31, rev: 0.6 }));
  },
  scrape({ tone, hiss }) {
    // a stone statue ground across stone: an uneven, gritty drag
    hiss(1.3, { freq: 240, q: 1.2, vol: 0.28, attack: 0.08, rev: 0.4 });
    tone(41, 1.2, { type: 'sawtooth', vol: 0.12, filter: 120, attack: 0.08 });
    for (let i = 0; i < 9; i++) hiss(0.08, { freq: 900 + r() * 900, q: 2, vol: 0.06, delay: 0.05 + i * 0.13 + r() * 0.05 });
  },
  snap({ tone, hiss }) {
    // ropes parting with two cracks, then planks tumbling away into the dark
    hiss(0.06, { freq: 3000, q: 1, vol: 0.35 });
    hiss(0.06, { freq: 2600, q: 1, vol: 0.3, delay: 0.09 });
    tone(140, 0.2, { type: 'triangle', vol: 0.1, slide: 0.5, delay: 0.02 });
    for (let i = 0; i < 6; i++) tone(160 + r() * 120, 0.1, { type: 'triangle', vol: 0.06 * (1 - i / 7), delay: 0.35 + i * 0.16, filter: 900, rev: 0.6 });
  },
  bones({ tone, hiss }) {
    // a skeleton falling apart: a dry rattle of bones on stone
    for (let i = 0; i < 12; i++) {
      const at = Math.pow(i / 12, 0.7) * 0.55 + r() * 0.03;
      tone(700 + r() * 1300, 0.04, { type: 'triangle', vol: 0.05 * (1 - i / 16), delay: at, filter: 3000 });
      hiss(0.02, { freq: 3200, q: 3, vol: 0.05, delay: at });
    }
    tone(95, 0.2, { type: 'sine', vol: 0.12, delay: 0.1 });
  },
  rise({ tone, hiss }) {
    // bones knitting together: a rattle that gathers, under a cold rising breath
    hiss(1.1, { freq: 500, sweep: 4, q: 1.4, vol: 0.09, attack: 0.3, rev: 0.7 });
    for (let i = 0; i < 10; i++) tone(900 + r() * 1100, 0.035, { type: 'triangle', vol: 0.035 + i * 0.003, delay: 0.1 + i * 0.09, filter: 3000 });
    tone(147, 1.0, { type: 'sine', vol: 0.05, slide: 1.5, attack: 0.3, rev: 0.6 });
  },
  crush({ tone, hiss }) {
    // bones crushed under a heel: a crunch and splinters
    hiss(0.1, { freq: 1400, q: 0.8, vol: 0.3 });
    tone(110, 0.15, { type: 'square', vol: 0.08, slide: 0.5, filter: 700 });
    for (let i = 0; i < 6; i++) tone(1200 + r() * 1500, 0.03, { type: 'triangle', vol: 0.04, delay: 0.03 + r() * 0.2 });
  },
  burst({ tone, hiss }) {
    // a stone lid shoved aside from within, a snarl, rubble skittering
    tone(70, 0.5, { type: 'sawtooth', vol: 0.12, slide: 0.6, filter: 300 });
    hiss(0.5, { freq: 450, q: 1.4, vol: 0.25, sweep: 0.6, rev: 0.4 });
    tone(56, 0.4, { type: 'sine', vol: 0.32, delay: 0.42 });
    tone(190, 0.45, { type: 'sawtooth', vol: 0.08, slide: 0.7, filter: 900, delay: 0.45, rev: 0.4 });
    for (let i = 0; i < 6; i++) hiss(0.03, { freq: 1500 + r() * 2000, q: 2, vol: 0.06, delay: 0.45 + r() * 0.4 });
  },
  chant({ tone, hiss }) {
    // a low murmured chant: two voices a dark interval apart, breathing
    tone(98, 1.6, { type: 'sawtooth', vol: 0.05, filter: 420, attack: 0.3, rev: 0.7 });
    tone(104, 1.6, { type: 'sawtooth', vol: 0.045, filter: 420, attack: 0.35, delay: 0.1 });
    tone(147, 1.2, { type: 'triangle', vol: 0.03, attack: 0.4, delay: 0.3, filter: 600, rev: 0.6 });
    hiss(1.4, { freq: 700, q: 4, vol: 0.04, attack: 0.4, rev: 0.6 });
  },
  fizzle({ tone, hiss }) {
    // a broken rite: a crack and a hiss dying down
    hiss(0.08, { freq: 2600, q: 1, vol: 0.2 });
    hiss(1.0, { freq: 1200, sweep: 0.3, q: 0.8, vol: 0.12, attack: 0.02, rev: 0.5 });
    tone(220, 0.8, { type: 'sawtooth', vol: 0.04, slide: 0.5, filter: 800 });
  },
  ward({ tone, hiss, duck }) {
    // the sigil turns death aside: a bright struck chime and a shimmering swell
    duck(1.4);
    tone(70, 0.4, { type: 'sine', vol: 0.25, slide: 0.6 });
    [880, 1320, 1760, 2640].forEach((f, i) => tone(f, 1.3 - i * 0.2, { type: 'sine', vol: 0.07 - i * 0.012, delay: 0.02 + i * 0.03, rev: 0.8 }));
    hiss(0.9, { freq: 6000, q: 2, vol: 0.05, attack: 0.1, sweep: 0.5 });
  },
  drain({ tone, hiss }) {
    // blood drawn off: a wet, falling whisper and a slow low pulse
    hiss(0.8, { freq: 900, sweep: 0.35, q: 2.5, vol: 0.12, attack: 0.1, rev: 0.5 });
    tone(73, 0.25, { type: 'sine', vol: 0.22, delay: 0.35 });
    tone(73, 0.25, { type: 'sine', vol: 0.16, delay: 0.62 });
  },
  collapse({ tone, hiss, duck, collapse }) {
    // the hall gives way: a vast boom, a roar of falling stone that goes on, blocks crashing down
    duck(3);
    collapse();
    tone(40, 2.6, { type: 'sine', vol: 0.45, slide: 0.6, attack: 0.02 });
    tone(62, 2.0, { type: 'sawtooth', vol: 0.12, slide: 0.7, filter: 200, rev: 0.8 });
    hiss(3.2, { freq: 170, type: 'lowpass', vol: 0.36, attack: 0.05, rev: 0.7 });
    hiss(2.4, { freq: 700, sweep: 0.4, q: 0.8, vol: 0.08, attack: 0.3, rev: 0.8 });
    for (let i = 0; i < 9; i++) {
      const at = 0.35 + i * 0.22 + r() * 0.12;
      tone(70 + r() * 50, 0.35, { type: 'sine', vol: 0.18 * (1 - i / 12), slide: 0.5, delay: at, rev: 0.6 });
      hiss(0.1, { freq: 500 + r() * 700, q: 1, vol: 0.12 * (1 - i / 12), delay: at });
    }
    for (let i = 0; i < 14; i++) hiss(0.03, { freq: 2000 + r() * 2500, q: 2, vol: 0.04, delay: 0.5 + r() * 2.4 });
  },
  crack({ tone, hiss, collapse }) {
    // stone splitting under the feet: a sharp report, a groan, grit falling into the dark
    collapse();
    hiss(0.05, { freq: 2600, q: 0.8, vol: 0.32 });
    tone(1300 + r() * 300, 0.06, { type: 'square', vol: 0.03, filter: 3000 });
    hiss(0.7, { freq: 420, sweep: 0.5, type: 'lowpass', vol: 0.16, delay: 0.03, rev: 0.6 });
    tone(52, 1.0, { type: 'sine', vol: 0.26, slide: 0.7, delay: 0.02 });
    tone(46, 1.5, { type: 'sawtooth', vol: 0.06, filter: 170, attack: 0.3, delay: 0.15, rev: 0.6 });
    for (let i = 0; i < 8; i++) hiss(0.025, { freq: 2200 + r() * 2000, q: 2, vol: 0.04, delay: 0.3 + r() * 1.2, rev: 0.8 });
  },
  slabFall({ tone, hiss }) {
    // slabs breaking away: a grinding lurch, the rush of their fall, a dull thud far below
    hiss(0.5, { freq: 260, q: 1.5, vol: 0.24, sweep: 0.6 });
    tone(58, 0.5, { type: 'sawtooth', vol: 0.1, filter: 220, slide: 0.8 });
    hiss(1.1, { freq: 900, sweep: 0.3, q: 0.9, vol: 0.08, delay: 0.25, attack: 0.1, rev: 0.8 });
    tone(38, 1.0, { type: 'sine', vol: 0.3, slide: 0.7, delay: 1.1, rev: 1.2 });
    hiss(0.4, { freq: 150, type: 'lowpass', vol: 0.18, delay: 1.1, rev: 1.2 });
  },
  // the later monsters
  web({ tone, hiss }) {
    // a gloom weaver's web: a wet, sticky spit and a soft tearing of threads
    hiss(0.25, { freq: 2400, sweep: 0.4, q: 2, vol: 0.12 });
    for (let i = 0; i < 4; i++) hiss(0.05, { freq: 3000 + r() * 2000, q: 6, vol: 0.04, delay: 0.12 + i * 0.05 });
    tone(220, 0.2, { type: 'triangle', vol: 0.05, slide: 0.6, delay: 0.05 });
  },
  slam({ tone, hiss }) {
    // a hulk's blow throws a hero back: a deep thump and a skid of boots
    tone(62, 0.35, { type: 'sine', vol: 0.32, slide: 0.55 });
    hiss(0.3, { freq: 700, q: 1, vol: 0.16, sweep: 0.5, delay: 0.08 });
  },
  chill({ tone, hiss }) {
    // a wraith's touch: a thin falling whistle and a breath of frost
    tone(1320, 0.6, { type: 'sine', vol: 0.05, slide: 0.5, rev: 0.6 });
    hiss(0.6, { freq: 5000, sweep: 0.4, q: 3, vol: 0.08, attack: 0.1 });
  },
  tumble({ tone, hiss }) {
    // a hero scrambling clear: boots on gravel, a stumble and a thud
    hiss(0.35, { freq: 800, q: 1, vol: 0.15, sweep: 0.6 });
    for (let i = 0; i < 5; i++) hiss(0.04, { freq: 1500 + r() * 1500, q: 1.5, vol: 0.06, delay: 0.05 + i * 0.06 });
    tone(105, 0.22, { type: 'sine', vol: 0.24, slide: 0.5, delay: 0.42 });
    hiss(0.25, { freq: 300, type: 'lowpass', vol: 0.15, delay: 0.42 });
  },
  masonryWarn({ tone, hiss }) {
    // loose stones above: a creak in the dark and grit pattering down
    tone(170, 0.9, { type: 'sawtooth', vol: 0.04, slide: 1.35, filter: 700, attack: 0.3, rev: 0.6 });
    tone(64, 0.8, { type: 'sine', vol: 0.12, slide: 0.85, attack: 0.2 });
    for (let i = 0; i < 12; i++) hiss(0.02, { freq: 2600 + r() * 2200, q: 2, vol: 0.05, delay: 0.2 + r() * 1.0, rev: 0.5 });
  },
  masonry({ tone, hiss, duck }) {
    // the stones crash down: heavy blows one after another, dust rolling out
    duck(1.2);
    for (let i = 0; i < 4; i++) {
      const at = 0.28 + i * 0.09 + r() * 0.05;
      tone(62 + r() * 30, 0.5, { type: 'sine', vol: 0.32, slide: 0.5, delay: at });
      hiss(0.22, { freq: 800 + r() * 600, q: 0.8, vol: 0.22, delay: at });
    }
    hiss(0.3, { freq: 2000, sweep: 0.3, q: 1, vol: 0.06 });
    hiss(1.4, { freq: 380, type: 'lowpass', vol: 0.12, delay: 0.35, attack: 0.05, rev: 0.6 });
  },
  settle({ hiss }) {
    // rubble settling after the fall
    hiss(0.6, { freq: 300, type: 'lowpass', vol: 0.1, attack: 0.03 });
    for (let i = 0; i < 5; i++) hiss(0.03, { freq: 1800 + r() * 1500, q: 2, vol: 0.04, delay: 0.1 + r() * 0.5 });
  },
  lap({ tone, hiss }) {
    // the water rising over the stones: slow slaps and its draw back
    for (let i = 0; i < 3; i++) {
      const f = 380 + r() * 180;
      hiss(0.45, { freq: f, sweep: 0.55, q: 1.3, vol: 0.09, attack: 0.12, delay: i * 0.42 + r() * 0.1, rev: 0.4 });
    }
    tone(150, 0.3, { type: 'sine', vol: 0.06, slide: 0.6, delay: 0.5 });
  },
  bell({ tone }) {
    // a far bell tolling once
    [1, 2, 2.4, 3, 4.2].forEach((m, i) => tone(104 * m, 4 - i * 0.6, { type: 'sine', vol: [0.1, 0.06, 0.045, 0.03, 0.02][i], attack: 0.01, rev: 1 }));
  },
  offer({ tone, hiss }) {
    // a trinket offered: a soft rising shimmer of bells
    [659, 880, 1109, 1319].forEach((f, i) => tone(f, 1.0, { type: 'sine', vol: 0.045, attack: 0.05, delay: i * 0.12, rev: 0.8 }));
    hiss(1.2, { freq: 5000, q: 2, vol: 0.03, attack: 0.4, rev: 0.6 });
  },
  find_renowned({ tone, hiss }) {
    // a great find: an open fifth struck on a low bell, a bright third over it
    [196, 294, 587, 740].forEach((f, i) => tone(f, 1.5 - i * 0.15, { type: i < 2 ? 'triangle' : 'sine', vol: i < 2 ? 0.09 : 0.05, attack: 0.01, delay: i * 0.09, rev: 0.8 }));
    hiss(1.0, { freq: 4200, sweep: 1.6, q: 2, vol: 0.03, attack: 0.2, rev: 0.6 });
  },
  find_peerless({ tone, hiss }) {
    // the best there is: the same bell lower, and a chord that climbs an octave and stays
    [98, 196, 294, 494, 587, 784, 988].forEach((f, i) => tone(f, 2.3 - i * 0.12, { type: i < 3 ? 'triangle' : 'sine', vol: i < 3 ? 0.1 : 0.05, attack: 0.012, delay: i * 0.1, rev: 0.9 }));
    hiss(1.8, { freq: 3600, sweep: 2.2, q: 1.6, vol: 0.04, attack: 0.5, rev: 0.7 });
  },
  // ---- used finds (render/fx/findLooks.ts)
  item_drink({ tone }) {
    // three swallows, then warmth
    for (let i = 0; i < 3; i++) tone(210 + i * 40, 0.09, { type: 'sine', vol: 0.16, slide: 1.7, delay: i * 0.12 });
    tone(520, 0.5, { type: 'triangle', vol: 0.05, delay: 0.38, rev: 0.5 });
  },
  item_raise({ tone, hiss }) {
    tone(392, 0.4, { type: 'triangle', vol: 0.07, slide: 1.5, rev: 0.5 });
    hiss(0.4, { freq: 3000, sweep: 1.8, q: 3, vol: 0.05, attack: 0.1, rev: 0.4 });
  },
  item_cleanse({ tone, hiss }) {
    [1319, 1760, 2217].forEach((f, i) => tone(f, 0.5, { type: 'sine', vol: 0.045, delay: i * 0.06, rev: 0.7 }));
    hiss(0.5, { freq: 5200, sweep: 0.5, q: 1.5, vol: 0.05, rev: 0.4 });
  },
  item_might({ tone, hiss }) {
    tone(82, 0.5, { type: 'sawtooth', vol: 0.12, slide: 1.6, filter: 600 });
    hiss(0.35, { freq: 500, sweep: 3, q: 1, vol: 0.13, attack: 0.05 });
  },
  item_insight({ tone }) {
    [988, 1480, 1976].forEach((f, i) => tone(f, 0.6, { type: 'sine', vol: 0.045, delay: i * 0.1, rev: 0.8 }));
  },
  item_vanish({ tone, hiss }) {
    hiss(0.32, { freq: 700, sweep: 5, q: 3, vol: 0.14, attack: 0.08, rev: 0.4 });
    tone(330, 0.3, { type: 'sine', vol: 0.08, slide: 3, rev: 0.5 });
  },
  item_lock({ tone }) {
    for (let i = 0; i < 3; i++) tone(620 + i * 130, 0.12, { type: 'square', vol: 0.05, delay: i * 0.09, filter: 2600, rev: 0.3 });
    tone(130, 0.3, { type: 'triangle', vol: 0.14, delay: 0.28 });
  },
  item_curse({ tone, hiss }) {
    tone(185, 0.7, { type: 'sawtooth', vol: 0.07, slide: 0.5, filter: 700, rev: 0.6 });
    tone(196, 0.7, { type: 'sine', vol: 0.08, slide: 0.5, rev: 0.6 });
    hiss(0.6, { freq: 900, sweep: 0.4, q: 3, vol: 0.08, rev: 0.5 });
  },
  item_sunder({ tone, hiss }) {
    hiss(0.12, { freq: 2600, sweep: 0.5, q: 1.4, vol: 0.24 });
    for (let i = 0; i < 4; i++) tone(1100 + r() * 900, 0.1, { type: 'triangle', vol: 0.05, delay: 0.05 + i * 0.05 });
  },
  item_pull({ tone, hiss }) {
    hiss(0.4, { freq: 1800, sweep: 0.3, q: 2.5, vol: 0.13, attack: 0.05 });
    tone(440, 0.38, { type: 'sine', vol: 0.09, slide: 0.4, rev: 0.4 });
  },
  item_charm({ tone }) {
    [622, 740, 932, 740].forEach((f, i) => tone(f, 0.35, { type: 'sine', vol: 0.055, slide: 1.06, delay: i * 0.1, rev: 0.7 }));
  },
  item_acid({ tone, hiss }) {
    tone(260, 0.2, { type: 'sine', vol: 0.12, slide: 0.5 });
    hiss(0.9, { freq: 4600, sweep: 0.6, q: 1.2, vol: 0.12, delay: 0.1 });
  },
  item_thorns({ tone, hiss }) {
    for (let i = 0; i < 5; i++) hiss(0.06, { freq: 2200 + r() * 1200, q: 4, vol: 0.13, delay: i * 0.05 });
    tone(110, 0.3, { type: 'sawtooth', vol: 0.05, slide: 1.4, filter: 500 });
  },
  item_force({ tone, hiss }) {
    tone(190, 0.3, { type: 'square', vol: 0.08, slide: 0.4, filter: 1100, rev: 0.3 });
    hiss(0.16, { freq: 1200, sweep: 2.4, q: 1.6, vol: 0.17 });
  },
  item_quake({ tone, hiss }) {
    tone(48, 0.9, { type: 'sine', vol: 0.4, slide: 0.6 });
    hiss(0.9, { freq: 220, type: 'lowpass', vol: 0.32, rev: 0.4 });
    for (let i = 0; i < 5; i++) hiss(0.07, { freq: 900 + r() * 900, q: 2, vol: 0.12, delay: 0.1 + r() * 0.5 });
  },
};
