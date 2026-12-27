// What a game of the quest would draw (engine/casting.ts): one seed to look at, and what turns up over many.
// The dice come from the quest's id and the seed, so a playtest or a simulation of that seed meets the same.

import { companyOf, HAUNT } from '../../src/content/bestiary/haunting';
import type { FindId } from '../../src/content/finds/finds';
import { figureKind, isCreature } from '../../src/content/monsters';
import { castQuest, type Cast } from '../../src/engine/casting';
import { freshParty } from '../../src/engine/state';
import type { MonsterPlacement, MonsterType, QuestDef } from '../../src/engine/types';

/** A quest as its author placed it: no foe is drawn anew. */
export const asWritten = (q: QuestDef): QuestDef => ({ ...q, habitats: undefined });

/** The draw of one seed, or null when the map is too broken to draw from. */
export function castOf(q: QuestDef, seed: number): Cast | null {
  if (q.monsters.some((m) => q.map[m.y]?.[m.x] === undefined)) return null;
  return castQuest(q, freshParty(), seed);
}

/** Every model a game must hold for its foes: those on the map, all they call, the triggers' and the wanderer. */
function modelsOf(q: QuestDef, cast: Cast): Set<MonsterType> {
  const kinds = new Set<MonsterType>();
  for (const m of cast.monsters) for (const k of [m.type, ...(m.phase2Summon ?? [])]) companyOf(k, kinds);
  for (const tr of q.triggers ?? []) for (const sp of tr.spawn) companyOf(sp.type, kinds);
  companyOf(cast.wanderer, kinds);
  return new Set([...kinds].map(figureKind));
}

/** The catalogue's models are the heavy ones, and the ones HAUNT.figures counts. */
export const catalogueModels = (q: QuestDef, cast: Cast): number => [...modelsOf(q, cast)].filter(isCreature).length;

/** What stands on a tile in this draw: the foe there, or null where a band shrank and left it empty. */
export const castAt = (cast: Cast, m: Pick<MonsterPlacement, 'x' | 'y'>): MonsterPlacement | null =>
  cast.monsters.find((c) => c.x === m.x && c.y === m.y) ?? null;

/** How many of the games met a thing. */
export type Tally<T> = Array<{ id: T; games: number }>;

export interface CastReport {
  games: number;
  foes: Tally<MonsterType>;
  finds: Tally<FindId>;
  prizes: Tally<FindId>;
  wanderers: Tally<MonsterType>;
  stock: Tally<FindId>;
  /** Finds lying in chests, a game on average. */
  findsPerGame: number;
  /** Catalogue models a game must hold: the fewest, the usual and the most, and the seeds with too many. */
  models: { min: number; mean: number; max: number; limit: number; over: number[] };
}

/** What the games of the first seeds meet, seed 1 on; null when the map is too broken to draw from. */
export function castReport(q: QuestDef, games = 50): CastReport | null {
  const tallies = { foes: new Map<MonsterType, number>(), finds: new Map<FindId, number>(), prizes: new Map<FindId, number>(), wanderers: new Map<MonsterType, number>(), stock: new Map<FindId, number>() };
  const count = <T>(into: Map<T, number>, ids: Iterable<T>) => {
    for (const id of new Set(ids)) into.set(id, (into.get(id) ?? 0) + 1);
  };
  const models: number[] = [];
  let lying = 0;
  for (let i = 0; i < games; i++) {
    const cast = castOf(q, i + 1);
    if (!cast) return null;
    const inChests = cast.chests.flatMap((c) => c.finds ?? []);
    lying += inChests.length;
    count(tallies.foes, cast.monsters.map((m) => m.type));
    count(tallies.finds, inChests);
    count(tallies.prizes, cast.prize ? [cast.prize] : []);
    count(tallies.wanderers, [cast.wanderer]);
    count(tallies.stock, cast.traders.flatMap((t) => t.stock.flatMap((o) => ('find' in o.goods ? [o.goods.find] : []))));
    models.push(catalogueModels(q, cast));
  }
  const sorted = <T extends string>(m: Map<T, number>): Tally<T> => [...m].map(([id, n]) => ({ id, games: n })).sort((a, b) => b.games - a.games || a.id.localeCompare(b.id));
  return {
    games,
    foes: sorted(tallies.foes),
    finds: sorted(tallies.finds),
    prizes: sorted(tallies.prizes),
    wanderers: sorted(tallies.wanderers),
    stock: sorted(tallies.stock),
    findsPerGame: lying / games,
    models: {
      min: Math.min(...models),
      mean: models.reduce((a, b) => a + b, 0) / games,
      max: Math.max(...models),
      limit: HAUNT.figures,
      over: models.flatMap((n, i) => (n > HAUNT.figures ? [i + 1] : [])),
    },
  };
}
