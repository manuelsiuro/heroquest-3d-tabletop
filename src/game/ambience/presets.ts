// What each setting's background is made of.

import { BIOMES, type Biome } from '../../engine/types';

/** The maps of the other lands (Harrow Vale's is `vale`). */
const MAPS = ['coastmap', 'dunesmap', 'rimemap', 'deepmap'] as const;
export type Ambience = 'title' | 'vale' | (typeof MAPS)[number] | Biome;
export const AMBIENCES: Ambience[] = ['title', 'vale', ...MAPS, ...BIOMES];

export type Extra = 'whisper' | 'chain' | 'fire' | 'water' | 'choir' | 'gust' | 'toll' | 'echo' | 'lap' | 'creak' | 'drowned' | 'settle' | 'surf' | 'gulls' | 'sand' | 'ice' | 'night';

export interface Preset {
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

export const PRESETS: Record<Ambience, Preset> = {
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
  // the other lands seen from above: each its own air, quieter than on its boards
  coastmap: { root: 29, wind: 0.8, windFreq: 420, rumble: 0.1, unease: 0, drip: null, groan: [90, 160], metal: null, motif: [30, 54], extras: ['surf', 'gulls'] },
  dunesmap: { root: 28, wind: 0.8, windFreq: 500, rumble: 0.1, unease: 0.05, drip: null, groan: [90, 160], metal: null, motif: [32, 58], extras: ['gust', 'sand'] },
  rimemap: { root: 27, wind: 1.05, windFreq: 360, rumble: 0.15, unease: 0.05, drip: null, groan: [90, 160], metal: null, motif: [32, 58], extras: ['gust'] },
  deepmap: { root: 28, wind: 0.35, windFreq: 300, rumble: 0.2, unease: 0.08, drip: [4, 10], groan: [80, 140], metal: null, motif: [30, 54], extras: ['creak', 'night'] },
  // the vale, by day: a light wind and hardly any drone; the high pass howls
  village: { root: 31, wind: 0.5, windFreq: 420, rumble: 0.1, unease: 0, drip: null, groan: [90, 160], metal: null, motif: [26, 46], extras: ['gust'] },
  forest: { root: 29, wind: 0.8, windFreq: 380, rumble: 0.2, unease: 0.08, drip: null, groan: [50, 90], metal: null, motif: [28, 50], extras: ['gust', 'creak'] },
  peaks: { root: 26, wind: 1.35, windFreq: 330, rumble: 0.4, unease: 0.12, drip: null, groan: [36, 64], metal: null, motif: [32, 56], extras: ['gust', 'settle'] },
  streets: { root: 24, wind: 0.9, windFreq: 260, rumble: 0.5, unease: 0.35, drip: null, groan: [24, 44], metal: [40, 70], motif: [28, 50], extras: ['gust', 'settle'] },
  // the coast: surf on sand; against the black rocks it booms
  shore: { root: 29, wind: 0.9, windFreq: 420, rumble: 0.15, unease: 0.05, drip: null, groan: [70, 120], metal: null, motif: [30, 54], extras: ['surf', 'gulls'] },
  skerries: { root: 26, wind: 1.2, windFreq: 340, rumble: 0.45, unease: 0.18, drip: null, groan: [40, 70], metal: null, motif: [32, 56], extras: ['gust', 'surf', 'gulls'] },
  // the waste: a dry high wind; between the red walls it hums, and stones come loose
  dunes: { root: 28, wind: 0.95, windFreq: 520, rumble: 0.15, unease: 0.12, drip: null, groan: [60, 110], metal: null, motif: [32, 58], extras: ['gust', 'sand'] },
  canyon: { root: 25, wind: 0.8, windFreq: 250, rumble: 0.4, unease: 0.2, drip: null, groan: [36, 64], metal: null, motif: [32, 58], extras: ['gust', 'settle'] },
  // the marches: wind over snow; under the ice something groans
  tundra: { root: 27, wind: 1.25, windFreq: 360, rumble: 0.25, unease: 0.1, drip: null, groan: [50, 90], metal: null, motif: [32, 58], extras: ['gust'] },
  glacier: { root: 23, wind: 0.9, windFreq: 280, rumble: 0.7, unease: 0.3, drip: [6, 14], groan: [14, 28], metal: null, motif: [32, 58], extras: ['gust', 'ice'] },
  // the great wood: hardly a breath of wind under it, drops from leaf to leaf, old wood creaking
  greendeep: { root: 28, wind: 0.35, windFreq: 300, rumble: 0.3, unease: 0.15, drip: [2.5, 6], groan: [40, 70], metal: null, motif: [28, 50], extras: ['creak', 'night'] },
  mire: { root: 25, wind: 0.25, windFreq: 240, rumble: 0.45, unease: 0.35, drip: [2, 5], groan: [30, 54], metal: null, motif: [30, 54], extras: ['water', 'night'] },
};

/** The pitch of a MIDI note, in Hz. */
export const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
