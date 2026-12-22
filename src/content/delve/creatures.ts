// The catalogue's creatures on a generated floor. The generator has placed its bands of ordinary
// monsters; some rooms are then handed to the floor's habitats: a band is swapped for creatures
// that are together about as hard to beat (threatOf), so a room of three goblins may become one
// ogre and a floor stays as hard as it was tuned to be. Sometimes a named foe holds a room alone.
// Dice of its own (STREAM.creatures), so the rest of the floor comes out the same.

import { CATALOGUE } from '../catalogue';
import type { CreatureId } from '../bestiary/creatures';
import { HABITATS, HABITAT_IDS, NAMED, type Habitat, type HabitatId } from '../bestiary/habitats';
import { threatOf } from '../bestiary/threat';
import { MONSTERS } from '../monsters';
import type { Biome, MonsterPlacement, MonsterType } from '../../engine/types';
import { pick, type Rand } from './grid';
import { floorRand, STREAM, type DelveSpec } from './spec';

export const HAUNT = {
  /** The share of a floor's bands handed to its habitats. */
  share: 0.6,
  /** Chance of a second habitat. */
  second: 0.6,
  /** Kinds drawn for a floor, at most, how many of them an ordinary room can hold, and the models they (and all they call) may need: phones hold them all at once. */
  kinds: 6,
  small: 2,
  figures: 9,
  /** A band's threat, times this at most, is what replaces it. */
  room: 1.1,
  /** Chance a floor has a named foe. */
  named: 0.35,
  /** A foe standing alone (named, or a great beast) may be worth its band this many times, */
  lone: 1.8,
  /** or that of the two hardest bands together: both rooms are then its own. */
  two: 1.15,
  /** Chance, by depth, that the floor has a great beast: a kind too strong for any one band. */
  beast: [0, 0.6, 0.9],
};

/** How often a kind of each tier (1 to 5) is drawn, by depth: tiers rise with the floors. */
const TIER_WEIGHT: ReadonlyArray<Record<number, number>> = [
  { 1: 5, 2: 3, 3: 0.4, 4: 0, 5: 0 },
  { 1: 1, 2: 4, 3: 3, 4: 0.4, 5: 0 },
  { 1: 0, 2: 1.5, 3: 4, 4: 3, 5: 0.8 },
];
export const tierWeight = (tier: number, depth: number): number => TIER_WEIGHT[Math.min(depth, TIER_WEIGHT.length - 1)][tier];

const TIER = new Map(CATALOGUE.map((e) => [e.id, e.tier]));
export const tierOf = (id: string): number => TIER.get(id) ?? 1;

/** Every kind a creature may bring with it: itself, what it calls or leaves, and what those call. */
export function companyOf(type: MonsterType, seen = new Set<MonsterType>()): Set<MonsterType> {
  if (seen.has(type)) return seen;
  seen.add(type);
  const { traits, signature } = MONSTERS[type];
  if (traits?.summon) companyOf(traits.summon[0] as MonsterType, seen);
  if (traits?.brood) companyOf(traits.brood[0] as MonsterType, seen);
  for (const st of signature?.steps ?? []) if (st[0] === 'call') companyOf(st[1] as MonsterType, seen);
  return seen;
}

/** The habitats that suit a setting at a depth: those with a few kinds of the right tiers. */
const habitatsFor = (biome: Biome, depth: number): HabitatId[] =>
  HABITAT_IDS.filter((id) => {
    const h: Habitat = HABITATS[id];
    return (biome === 'throne' || h.biomes.includes(biome)) && h.kinds.filter((k) => tierWeight(tierOf(k), depth) >= 1).length >= 3;
  });

/**
 * Hands some of the floor's bands to its habitats (in place) and returns their names. `roomOf`
 * tells the bands apart (a corridor's monsters are left as they are).
 */
export function hauntFloor(monsters: MonsterPlacement[], spec: DelveSpec, attempt: number, depth: number, biome: Biome, roomOf: (m: MonsterPlacement) => string): HabitatId[] {
  const r: Rand = floorRand(spec, attempt, STREAM.creatures);
  const drawn: HabitatId[] = [];
  const homes = habitatsFor(biome, depth);
  const wanted = r() < HAUNT.second ? 2 : 1;
  while (drawn.length < wanted && homes.length) drawn.push(...homes.splice(Math.floor(r() * homes.length), 1));

  // the bands, room by room
  const bands = new Map<string, MonsterPlacement[]>();
  for (const m of monsters) {
    const c = roomOf(m);
    if (m.boss || c === '.') continue;
    (bands.get(c) ?? bands.set(c, []).get(c)!).push(m);
  }
  const rooms = [...bands.values()];
  const figures = new Set<MonsterType>();
  for (const m of monsters) if (m.boss) for (const k of [m.type, ...(m.phase2Summon ?? [])]) if (TIER.has(k)) companyOf(k, figures);
  const fits = (k: CreatureId) => new Set([...figures, ...companyOf(k)]).size <= HAUNT.figures;
  const gone = new Set<MonsterPlacement>();
  const swap = (band: MonsterPlacement[], kinds: MonsterType[]) => {
    band.forEach((m, i) => {
      if (i >= kinds.length) return gone.add(m);
      m.type = kinds[i];
      delete m.body;
      delete m.atk;
      delete m.def;
    });
  };

  /** One foe takes the hardest band's room (and the next one's, when it is worth both). */
  const alone = (who: readonly CreatureId[]) => {
    const [first, second] = [...rooms].sort((a, b) => threatOf(b) - threatOf(a));
    if (!first) return;
    const one = threatOf(first) * HAUNT.lone;
    const both = second ? (threatOf(first) + threatOf(second)) * HAUNT.two : 0;
    const able = who.filter((k) => tierWeight(tierOf(k), depth) > 0 && threatOf([{ type: k }]) <= Math.max(one, both) && fits(k));
    if (!able.length) return;
    const k = pick(r, able.map((id) => [id, tierWeight(tierOf(id), depth)] as [CreatureId, number]));
    companyOf(k, figures);
    swap(first, [k]);
    rooms.splice(rooms.indexOf(first), 1);
    if (threatOf([{ type: k }]) <= one) return;
    swap(second, []);
    rooms.splice(rooms.indexOf(second), 1);
  };
  const locals = drawn.flatMap((id): CreatureId[] => (HABITATS[id] as Habitat).kinds);
  if (r() < HAUNT.named) alone(NAMED);
  if (r() < HAUNT.beast[Math.min(depth, HAUNT.beast.length - 1)]) {
    const room = Math.max(0, ...rooms.map((b) => threatOf(b))) * HAUNT.room;
    alone(locals.filter((k) => threatOf([{ type: k }]) > room));
  }

  // the kinds met on this floor
  const pool = locals.filter((k) => tierWeight(tierOf(k), depth) > 0);
  const kinds: CreatureId[] = [];
  const usual = (rooms.map((b) => threatOf(b)).sort((a, b) => a - b)[Math.floor(rooms.length / 2)] ?? 0) * HAUNT.room;
  while (kinds.length < HAUNT.kinds && pool.length) {
    // the first few are such as an ordinary room can hold, so that the habitat is met at all
    const small = kinds.length < HAUNT.small ? locals.filter((k) => !kinds.includes(k) && fits(k) && threatOf([{ type: k }]) <= usual) : [];
    const k = pick(r, (small.length ? small : pool).map((id) => [id, tierWeight(tierOf(id), depth) + (small.length ? 0.3 : 0)] as [CreatureId, number]));
    if (pool.includes(k)) pool.splice(pool.indexOf(k), 1);
    if (!fits(k)) continue;
    kinds.push(k);
    companyOf(k, figures);
  }

  let held = false;
  for (const band of rooms) {
    // (at least one room is theirs)
    if (held && r() >= HAUNT.share) continue;
    const most = threatOf(band) * HAUNT.room;
    const group: MonsterType[] = [];
    while (group.length < band.length) {
      const next = kinds.filter((k) => threatOf([...group, k].map((type) => ({ type }))) <= most);
      if (!next.length) break;
      group.push(next[Math.floor(r() * next.length)]);
    }
    // nothing of theirs is weak enough for so small a band: it stays as it was
    if (group.length) {
      swap(band, group);
      held = true;
    }
  }
  for (let i = monsters.length - 1; i >= 0; i--) if (gone.has(monsters[i])) monsters.splice(i, 1);
  return drawn;
}
