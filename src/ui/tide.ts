// The Ash Tide as the interface shows it: the gauge's bands, what each level does and what
// pushes the tide back. Every number comes from content/dread.ts.

import { DREAD, DREAD_EFFECT_LEVEL, dreadLevelOf } from '../content/dread';
import { EVENTS } from '../content/events';
import { TextRef, ref } from './text';

/** Colour of each level's band, from cold ash to a red blaze. */
export const TIDE_COLORS = ['#c9a36a', '#ff9a3c', '#ff6424', '#ff2e12'];

/** One band of the gauge: the dread values of a level, as fractions of the ring (0..1), and how full it is. */
export interface TideBand {
  level: number;
  from: number;
  to: number;
  /** 0..1: how much of this band the current value fills. */
  fill: number;
}

/** The gauge split at the level thresholds: one band per level (0 to levels.length). */
export function tideBands(value: number, max = DREAD.max, levels = DREAD.levels): TideBand[] {
  const edges = [0, ...levels, max];
  const v = Math.max(0, Math.min(max, value));
  const out: TideBand[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const a = edges[i];
    const b = edges[i + 1];
    out.push({ level: i, from: a / max, to: b / max, fill: b > a ? Math.max(0, Math.min(1, (v - a) / (b - a))) : 0 });
  }
  return out;
}

/** How the gauge reacts to a new value: a flare when the level rises, a pulse for any other change. */
export function tideChange(before: number, after: number): 'none' | 'pulse' | 'flare' {
  if (before === after) return 'none';
  return dreadLevelOf(after) > dreadLevelOf(before) ? 'flare' : 'pulse';
}

export type TideEffect = keyof typeof DREAD_EFFECT_LEVEL;

/** What each level adds, with the dread value it starts at. */
export const TIDE_EFFECTS: Array<{ effect: TideEffect; level: number; from: number; text: TextRef }> = (
  [
    ['walk', ref('hud.tide.walk', { n: DREAD.walkBonus })],
    ['tide', ref('hud.tide.wander', { n: DREAD.tideEvery })],
    ['attack', ref('hud.tide.attack', { n: DREAD.attackBonus })],
  ] as const
).map(([effect, text]) => ({ effect, level: DREAD_EFFECT_LEVEL[effect], from: DREAD.levels[DREAD_EFFECT_LEVEL[effect] - 1], text }));

/** What pushes the tide back, and by how much (positive numbers). */
export const TIDE_FALLS: Array<{ key: string; n: number }> = [
  { key: 'hud.tide.kindle', n: -DREAD.kindle },
  { key: 'hud.tide.seal', n: -DREAD.seal },
  { key: 'hud.tide.shrine', n: -DREAD.shrine },
  { key: 'hud.tide.oil', n: -DREAD.oil },
  { key: 'hud.tide.omen', n: -EVENTS.omen },
];

/** What makes it rise, as one line. */
export const tideRises = (): TextRef => ref('hud.tide.risesText', { round: DREAD.round, from: DREAD.roundFrom, search: DREAD.search, trap: DREAD.trap });
