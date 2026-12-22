// What changes from one game of a quest to the next. A written quest keeps its map, its story foes
// (`fixed`, named, bosses, key carriers) and what its author put in the chests; the other foes are drawn
// from its habitats, room by room and about as hard, and the other chests may hold a find. The
// traders' stock and an open prize are drawn too. Dice of its own, from the game's seed.

import type { CreatureId } from '../content/bestiary/creatures';
import type { HabitatId } from '../content/bestiary/habitats';
import { threatOf } from '../content/bestiary/threat';
import { hauntRooms } from '../content/bestiary/haunting';
import { chestFind, drawFind } from '../content/finds/placing';
import { questDepth } from '../content/depth';
import { isDelve } from '../content/delve/spec';
import type { FindId } from '../content/finds/finds';
import { isCreature } from '../content/monsters';
import { hashStr, rng } from '../lib/math';
import { isRune, ownsFind } from './finds/carry';
import { traderStock } from './market';
import type { ChestDef, MonsterPlacement, MonsterType, PartyHero, QuestDef, TraderState } from './types';

export interface Cast {
  monsters: MonsterPlacement[];
  chests: ChestDef[];
  habitats: HabitatId[];
  wanderer: MonsterType;
  prize: FindId | null;
  traders: TraderState[];
}

/**
 * How often a written quest's rooms are held by its habitats, and how much harder than the monster it
 * replaces one alone in a corridor may be, and a wanderer (less: they keep coming).
 */
const CASTING = { share: 0.85, corridor: 1.4, wanderer: 1.1 };

/** A monster every game of the quest has. */
const story = (m: MonsterPlacement) => Boolean(m.fixed || m.boss || m.key || m.id || m.name);

export function castQuest(q: QuestDef, party: readonly PartyHero[], seed: number): Cast {
  const r = rng(hashStr(`${q.id}:${seed}:cast`));
  const depth = questDepth(q);
  const written = !isDelve(q.id);
  const met = new Set<FindId>(q.chests.flatMap((c) => c.finds ?? []));
  if (q.prize && q.prize !== 'random') met.add(q.prize);
  const draw = () => {
    const id = drawFind(depth, r, met);
    met.add(id);
    return id;
  };
  // a rune the whole company knows makes way for another find
  const fresh = (id: FindId) => (isRune(id) && party.every((h) => ownsFind(h, id)) ? draw() : id);

  const monsters = q.monsters.map((m) => ({ ...m }));
  let habitats = q.habitats ?? [];
  if (written && habitats.length) {
    const room = (m: MonsterPlacement) => (story(m) ? '.' : q.map[m.y][m.x]);
    const later = [q.wanderer, ...(q.triggers ?? []).flatMap((t) => t.spawn.map((x) => x.type))];
    habitats = hauntRooms(monsters, { r, depth, homes: habitats, share: CASTING.share, named: 0, later, roomOf: room });
    // the corridors are walked by the kinds the rooms hold
    for (const m of monsters) {
      if (room(m) !== '.' || story(m) || r() >= CASTING.share) continue;
      const type = localOf(m.type, CASTING.corridor, monsters, r);
      if (type === m.type) continue;
      m.type = type;
      delete m.body;
      delete m.atk;
      delete m.def;
    }
  }

  const chests = q.chests.map((c): ChestDef => {
    if (c.finds) return { ...c, finds: c.finds.map(fresh) };
    if (!written || c.relic || q.tutorial) return c.bounty ? { ...c, finds: [draw()] } : c;
    const id = c.bounty ? draw() : chestFind(c.kind ?? 'small', depth, r, met);
    if (id) met.add(id);
    return id ? { ...c, finds: [id] } : c;
  });

  const prize = q.prize === 'random' ? draw() : q.prize ? fresh(q.prize) : null;
  return { monsters, chests, habitats, wanderer: written ? localOf(q.wanderer, CASTING.wanderer, monsters, r) : q.wanderer, prize, traders: tradersOf(q, depth, r) };
}

/** One of the habitats' kinds met in the rooms, to stand in for a lone `type`: `type` itself when none is weak enough. */
function localOf(type: MonsterType, harder: number, monsters: readonly MonsterPlacement[], r: () => number): MonsterType {
  const most = threatOf([{ type }]) * harder;
  const kinds = [...new Set(monsters.filter((m) => !story(m) && isCreature(m.type)).map((m) => m.type as CreatureId))].filter((k) => threatOf([{ type: k }]) <= most);
  return kinds.length ? kinds[Math.floor(r() * kinds.length)] : type;
}

const tradersOf = (q: QuestDef, depth: number, r: () => number): TraderState[] =>
  (q.traders ?? []).map((t, i) => ({ ...t, id: `v${i + 1}`, stock: traderStock(t.trader, depth, r) }));

// the editor marks them, and shows them apart from what is drawn
export { story as isStoryFoe };
