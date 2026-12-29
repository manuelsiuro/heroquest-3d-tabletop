// What changes from one game of a quest to the next. A written quest keeps its map, its story foes
// (`fixed`, named, bosses, key carriers) and what its author put in the chests; the other foes are drawn
// from its habitats, room by room and about as hard, and the other chests may hold a find. The
// traders' stock and an open prize are drawn too. Dice of its own, from the game's seed.

import type { CreatureId } from '../content/bestiary/creatures';
import type { HabitatId } from '../content/bestiary/habitats';
import { threatOf } from '../content/bestiary/threat';
import { habitatsFor, hauntRooms } from '../content/bestiary/haunting';
import { chestFind, drawFind } from '../content/finds/placing';
import { lootDepth, questDepth } from '../content/depth';
import { answerAt, answerOf, isLesson, luckOf, type Again } from '../content/reckoning';
import { isDelve } from '../content/delve/spec';
import type { FindId } from '../content/finds/finds';
import { isRelic, strangeFinds } from '../content/finds/legends';
import { DELVE_ANSWER, findsBorne, hardenAgain, hardenFloor, HARDENED, hardenQuest, sharpness } from '../content/elites';
import { isCreature } from '../content/monsters';
import { regionOfQuest } from '../content/world/regions';
import type { Rand } from '../lib/draw';
import { hashStr, rng } from '../lib/math';
import { boardOf, furnitureTiles } from './board';
import { isRune, ownsFind } from './finds/carry';
import { leanOf } from './finds/sets';
import { rationed, traderStock } from './market';
import type { ChestDef, Difficulty, MonsterPlacement, MonsterType, PartyHero, QuestDef, TraderState } from './types';

export interface Cast {
  monsters: MonsterPlacement[];
  chests: ChestDef[];
  habitats: HabitatId[];
  wanderer: MonsterType;
  prize: FindId | null;
  traders: TraderState[];
}

/**
 * How often a written quest's rooms are held by its habitats; how much harder than the band it
 * replaces theirs may be, by depth (more and more: the company wears more finds); and the same for
 * one alone in a corridor, and for a wanderer (less: they keep coming).
 */
const CASTING = { share: 0.85, room: [1.2, 1.8, 2.5], corridor: 1.4, wanderer: 1.1 };

/** A monster every game of the quest has. */
export const isStoryFoe = (m: MonsterPlacement) => Boolean(m.fixed || m.boss || m.key || m.id || m.name);

/** The room, or on open ground the band, whose foes are drawn together with this one; '.' for one that stands alone in a corridor or on a path. */
export function bandOf(q: QuestDef, m: MonsterPlacement): string {
  const tile = m.band ?? q.map[m.y]?.[m.x] ?? '.';
  return tile === ',' ? '.' : tile;
}

export function castQuest(q: QuestDef, party: readonly PartyHero[], seed: number, again: Again & { difficulty?: Difficulty } = {}): Cast {
  const r = rng(hashStr(`${q.id}:${seed}:cast`));
  const written = !isDelve(q.id);
  const answer = answerOf(again);
  const depth = questDepth(q);
  const riches = lootDepth(q, again);
  const luck = luckOf(again);
  const met = new Set<FindId>([...strangeFinds(regionOfQuest(q.id)), ...q.chests.flatMap((c) => c.finds ?? [])]);
  if (q.prize && q.prize !== 'random') met.add(q.prize);
  const lean = leanOf(party);
  const draw = () => {
    const id = drawFind(riches, r, met, luck, lean);
    met.add(id);
    return id;
  };
  // a rune the whole company knows makes way for another find, and so does a relic it has (there is one of each); in a later Reckoning, whatever it has already
  const known = (id: FindId) => lean.never.has(id) || (isRune(id) ? party.every((h) => ownsFind(h, id)) : answer !== null && party.some((h) => ownsFind(h, id)));
  const fresh = (id: FindId) => (known(id) ? draw() : id);

  const monsters = q.monsters.map((m) => ({ ...m }));
  // the lesson is over: its foes are cast as any other's
  if (answer && q.tutorial) for (const m of monsters) delete m.fixed;
  let habitats = q.habitats ?? [];
  if (written && habitats.length) {
    const room = (m: MonsterPlacement) => (isStoryFoe(m) ? '.' : bandOf(q, m));
    const later = [q.wanderer, ...(q.triggers ?? []).flatMap((t) => t.spawn.map((x) => x.type))];
    // a later Reckoning lets in strangers from other habitats, and named foes
    const wild = answer ? Math.max(depth, answer.depth) : depth;
    const homes = answer ? strangers(q, habitats, wild, r) : habitats;
    habitats = hauntRooms(monsters, { r, depth: wild, homes, share: CASTING.share, named: answer?.named ?? 0, room: answer ? answerAt(answer.room, q.order) : CASTING.room[depth], later, roomOf: room });
    // the corridors are walked by the kinds the rooms hold
    for (const m of monsters) {
      if (room(m) !== '.' || isStoryFoe(m) || r() >= CASTING.share) continue;
      const type = localOf(m.type, CASTING.corridor, monsters, r);
      if (type === m.type) continue;
      m.type = type;
      delete m.body;
      delete m.atk;
      delete m.def;
    }
  }

  // (a quest without habitats stays as its author wrote it)
  if (answer && written && !q.peaceful) {
    // (the first gate has three foes only: each brings one more)
    for (let more = answerAt(answer.more, q.order) + (q.tutorial ? 1 : 0); more > 0; more--) reinforce(q, monsters, more, r);
    hardenAgain(monsters, answer, q.order, r, sharpness(again));
  } else if (written && q.habitats?.length) hardenQuest(monsters.filter((m) => !isStoryFoe(m)), q.order, r, monsters.filter((m) => m.boss), sharpness(again));
  // a place of the vale is played at any time: all its foes answer how far the company has come
  else if (q.world) hardenQuest(monsters.filter((m) => !m.boss), q.order, r, monsters.filter((m) => m.boss), sharpness(again) * (HARDENED.vale[q.order] ?? 1));
  if (!written) {
    const borne = findsBorne(party);
    reinforce(q, monsters, borne * DELVE_ANSWER.more, r);
    hardenFloor(monsters, borne, r);
  }

  const chests = q.chests.map((c): ChestDef => {
    if (c.finds) return { ...c, finds: c.finds.map(fresh) };
    if (!written || c.relic || isLesson(q, again)) return c.bounty ? { ...c, finds: [draw()] } : c;
    const id = c.bounty ? draw() : chestFind(c.kind ?? 'small', riches, r, met, luck, lean);
    if (id) met.add(id);
    return id ? { ...c, finds: [id] } : c;
  });

  const prize = q.prize === 'random' ? draw() : q.prize ? fresh(q.prize) : null;
  return { monsters, chests, habitats, wanderer: written ? localOf(q.wanderer, CASTING.wanderer, monsters, r) : q.wanderer, prize, traders: tradersOf(q, riches, r, again, new Set([...lean.never, ...met])) };
}

/** The habitats of a quest with as many others that suit its setting: which of them hold the rooms is drawn from both. */
function strangers(q: QuestDef, own: readonly HabitatId[], depth: number, r: Rand): HabitatId[] {
  const others = habitatsFor(q.biome, depth).filter((id) => !own.includes(id));
  return [...own, ...own.flatMap(() => others.splice(Math.floor(r() * others.length), 1))];
}

/** Some foes of the rooms (`share` of them) are joined by another of their kind, on a free tile next to them. */
function reinforce(q: QuestDef, monsters: MonsterPlacement[], share: number, r: Rand) {
  const b = boardOf(q);
  const taken = new Set([...monsters, ...q.chests, ...q.traps, ...(q.props ?? []), ...(q.pieces ?? []), ...(q.keys ?? []), ...(q.companion ? [q.companion] : [])].map((o) => o.y * b.w + o.x));
  if (q.exit) taken.add(q.exit[1] * b.w + q.exit[0]);
  for (const [x, y] of q.start) taken.add(y * b.w + x);
  // never over a chasm nor on embers, which foes keep off
  for (const t of q.terrain ?? []) if (t.type === 'chasm' || t.type === 'embers') for (const [x, y] of furnitureTiles(t)) taken.add(y * b.w + x);
  for (const m of monsters.slice()) {
    if (isStoryFoe(m) || r() >= share) continue;
    const at = m.y * b.w + m.x;
    const free = NEAR.map(([dx, dy]) => at + dy * b.w + dx).filter((i) => b.region[i] > 0 && b.region[i] === b.region[at] && !b.solid[i] && !taken.has(i));
    if (!free.length) continue;
    const i = free[Math.floor(r() * free.length)];
    taken.add(i);
    monsters.push({ ...m, x: i % b.w, y: Math.floor(i / b.w) });
  }
}
const NEAR = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [dx, dy] as const));

/** One of the habitats' kinds met in the rooms, to stand in for a lone `type`: `type` itself when none is weak enough. */
function localOf(type: MonsterType, harder: number, monsters: readonly MonsterPlacement[], r: Rand): MonsterType {
  const most = threatOf([{ type }]) * harder;
  const kinds = [...new Set(monsters.filter((m) => !isStoryFoe(m) && isCreature(m.type)).map((m) => m.type as CreatureId))].filter((k) => threatOf([{ type: k }]) <= most);
  return kinds.length ? kinds[Math.floor(r() * kinds.length)] : type;
}

/** (No relic the company has, or may find here.) */
const tradersOf = (q: QuestDef, depth: number, r: Rand, again: Again, not: ReadonlySet<FindId>): TraderState[] =>
  (q.traders ?? []).map((t, i) => ({ ...t, id: `v${i + 1}`, stock: rationed(traderStock(t.trader, depth, r), again).filter((o) => !('find' in o.goods && isRelic(o.goods.find) && not.has(o.goods.find))) }));

// the editor marks them, and shows them apart from what is drawn
