// The weather over the lands: one kind a day, told by the campaign's day alone, so the map and the
// boards played that day agree, and a saved game finds the same sky. For the eyes only, but for a land whose rules say otherwise (./region.ts `slow`).

import { hashStr, rng } from '../../lib/math';
import { OPEN_AIR, type Biome } from '../../engine/types';
import { isWorld } from './ids';
import { regionOfQuest } from './regions';

export type Weather = 'clear' | 'mist' | 'rain' | 'snow';

/** How often each comes; `snow` falls on the heights, and leaves the lowland cold and grey. */
const ODDS: ReadonlyArray<[Weather, number]> = [['clear', 0.5], ['mist', 0.2], ['rain', 0.18], ['snow', 0.12]];

/** A share of a day's clear skies that are snow in the frost marches. */
const FROST = 0.2;

export function weatherOf(day: number): Weather {
  // a company sets out in the sun
  if (day <= 1) return 'clear';
  let k = rng(hashStr(`weather:${day}`))();
  for (const [w, share] of ODDS) if ((k -= share) < 0) return w;
  return 'clear';
}

/** What a day's weather is on the boards: besides the vale's kinds, the waste's blown sand and the great wood's fine warm rain. */
export type BoardWeather = Weather | 'sand' | 'drizzle';

const COLD = { rain: 'snow' } as const;
const DRY = { rain: 'sand', mist: 'clear', snow: 'clear' } as const;
const WARM = { rain: 'drizzle', snow: 'mist' } as const;
/** What the day brings a land that has not the lowland's weather. */
const MET: Partial<Record<Biome, Partial<Record<Weather, BoardWeather>>>> = { peaks: COLD, tundra: COLD, glacier: COLD, dunes: DRY, canyon: DRY, greendeep: WARM, mire: WARM };

/** The day's weather as it is met on one kind of land: rain is snow in the peaks, and snow never comes down to the city. */
export function weatherOn(day: number, land: Biome): BoardWeather {
  const w = weatherOf(day);
  if (w === 'clear' && day > 1 && (land === 'tundra' || land === 'glacier') && rng(hashStr(`frost:${day}`))() < FROST) return 'snow';
  return (MET[land] ?? { snow: 'mist' as const })[w] ?? w;
}

/** The sky over a quest's board: the day's on the lands' own and on a chapter in the open, none under the vaults (nor on somebody's own scenario). */
export const weatherOver = (questId: string, land: Biome, day: number): BoardWeather | undefined => (isWorld(questId) || (regionOfQuest(questId) && (OPEN_AIR as readonly Biome[]).includes(land)) ? weatherOn(day, land) : undefined);
