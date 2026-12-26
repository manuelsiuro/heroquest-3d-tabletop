// The weather over Harrow Vale: one kind a day, told by the campaign's day alone, so the map and the
// boards played that day agree, and a saved game finds the same sky. For the eyes only: no rule reads it.

import { hashStr, rng } from '../../lib/math';
import type { Biome } from '../../engine/types';
import { isWorld } from './ids';

export type Weather = 'clear' | 'mist' | 'rain' | 'snow';

/** How often each comes; `snow` falls on the heights, and leaves the lowland cold and grey. */
const ODDS: ReadonlyArray<[Weather, number]> = [['clear', 0.5], ['mist', 0.2], ['rain', 0.18], ['snow', 0.12]];

export function weatherOf(day: number): Weather {
  // a company sets out in the sun
  if (day <= 1) return 'clear';
  let k = rng(hashStr(`weather:${day}`))();
  for (const [w, share] of ODDS) if ((k -= share) < 0) return w;
  return 'clear';
}

/** The day's weather as it is met on one kind of land: rain is snow in the peaks, and snow never comes down to the city. */
export function weatherOn(day: number, land: Biome): Weather {
  const w = weatherOf(day);
  if (land === 'peaks') return w === 'rain' ? 'snow' : w;
  return w === 'snow' ? 'mist' : w;
}

/** The sky over a quest's board: the day's on the vale's own, none under the vaults (nor on somebody's own scenario). */
export const weatherOver = (questId: string, land: Biome, day: number): Weather | undefined => (isWorld(questId) ? weatherOn(day, land) : undefined);
