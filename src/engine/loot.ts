// Loot piles on the board: what a slain monster leaves, and heroes gathering it.

import { BLESSING } from '../content/blessings';
import { consumableTable } from '../content/chests';
import { lootDepth } from '../content/depth';
import { LOOT, dropChance } from '../content/loot';
import { isRelic, strangeFinds } from '../content/finds/legends';
import { regionOfQuest } from '../content/world/regions';
import { FIND_LOOT, findTable, tableFor } from '../content/finds/placing';
import type { FindId } from '../content/finds/finds';
import { foundGold } from '../content/trinkets';
import { isNamed, TROPHY, trophyOf, type TrophyId } from '../content/trophies';
import type { Ctx } from './ctx';
import { gainFind } from './finds/carry';
import { leanOf } from './finds/sets';
import { addConsumable } from './party';
import { plusParts } from './pouch';
import { nearestHero } from './queries';
import { hash, int, next, weighted } from './rng';
import { ConsumableId, GameState, HeroState, MonsterState } from './types';

/** Leaves a pile of loot on a tile (merged into one already there). */
export function placeLoot(ctx: Ctx, i: number, gold: number, items: ConsumableId[], from: string, finds: FindId[] = [], trophy?: TrophyId) {
  const { s, b } = ctx;
  const x = i % b.w;
  const y = (i - x) / b.w;
  let pile = s.loot.find((l) => l.x === x && l.y === y);
  if (pile) {
    pile.gold += gold;
    pile.items.push(...items);
  } else {
    pile = { id: `l${s.nextId++}`, x, y, gold, items: items.slice() };
    s.loot.push(pile);
  }
  if (finds.length) pile.finds = [...(pile.finds ?? []), ...finds];
  if (trophy) pile.trophies = [...(pile.trophies ?? []), trophy];
  ctx.ev.push({ t: 'loot', id: pile.id, x, y, gold: pile.gold, items: pile.items.slice(), from, ...(pile.finds ? { finds: pile.finds.slice() } : {}), ...(pile.trophies ? { trophies: pile.trophies.slice() } : {}), ...(trophy ? { left: trophy } : {}) });
}

/**
 * The trophy in a foe's loot: `sure` ones (a boss, a named foe, an elite) always leave one, the others
 * now and then, as long as the quest has any left to give. Its dice are its own: the quest's fall as they would without.
 */
function trophyFrom({ s }: Ctx, m: MonsterState, sure: boolean): TrophyId | undefined {
  const { hunt } = s;
  if (!hunt?.left) return;
  if (!sure) {
    if (!hunt.common || next({ rng: hash(`trophy:${s.rng}:${m.id}`) }) >= TROPHY.chance) return;
    hunt.common -= 1;
  }
  hunt.left -= 1;
  return trophyOf(m.type);
}

/** What this land has none of, and the relics that lie somewhere on the board, or wait as its prize: no foe carries a second one. */
const relicsAbout = (s: GameState): ReadonlySet<FindId> =>
  new Set([...strangeFinds(regionOfQuest(s.questId)), ...[...s.chests.flatMap((c) => c.finds ?? []), ...s.loot.flatMap((l) => l.finds ?? []), ...s.traders.flatMap((t) => t.stock.flatMap((o) => ('find' in o.goods ? [o.goods.find] : []))), ...(s.prize ? [s.prize] : [])].filter(isRelic)]);

/** A slain monster may leave gold, a consumable and a find on its tile (see content/loot.ts). A boss, a named foe or an elite always leaves something; a foe called up by another, nothing. */
export function rollDrop(ctx: Ctx, m: MonsterState) {
  const { s } = ctx;
  if (m.called) return;
  const named = isNamed(m.type);
  const sure = m.boss || named || Boolean(m.elite);
  const drops = sure || s.dry >= LOOT.pity || next(s) < dropChance(m.type, m.maxBody);
  if (!drops) {
    s.dry += 1;
    return;
  }
  s.dry = 0;
  const luck = s.blessing === 'fortune' ? BLESSING.gold : 1;
  const gold = Math.round((LOOT.goldPerBody * (m.maxBody + 1) + LOOT.goldStep * int(s, LOOT.goldSteps + 1) + (m.boss ? LOOT.bossGold : 0)) * luck);
  const items: ConsumableId[] = [];
  const depth = lootDepth(ctx.q, s);
  if (sure || next(s) < LOOT.itemChance) items.push(weighted(s, consumableTable(depth)));
  const leaves = m.boss || named || next(s) < (m.elite ? FIND_LOOT.elite : FIND_LOOT.foe);
  placeLoot(ctx, m.y * ctx.b.w + m.x, gold, items, m.id, leaves ? [weighted(s, tableFor(findTable(depth), leanOf(s.heroes), relicsAbout(s)))] : [], trophyFrom(ctx, m, sure));
  // a blow after the quest was already won (a blast hitting several foes): nothing is left behind
  if (s.phase === 'won') gatherAll(ctx);
}

function takeLoot(ctx: Ctx, h: HeroState, index: number, end: boolean) {
  const pile = ctx.s.loot[index];
  ctx.s.loot.splice(index, 1);
  const gold = foundGold(h, pile.gold);
  h.gold += gold;
  for (const it of pile.items) addConsumable(h, it);
  if (pile.trophies && ctx.s.hunt) for (const id of pile.trophies) ctx.s.hunt.got = plusParts(ctx.s.hunt.got, { [id]: 1 });
  ctx.ev.push({ t: 'gather', hero: h.id, id: pile.id, gold, items: pile.items, ...(pile.finds ? { finds: pile.finds } : {}), ...(pile.trophies ? { trophies: pile.trophies } : {}), ...(end ? { end: true } : {}) });
  for (const id of pile.finds ?? []) gainFind(ctx, h.id, id);
}

/** A hero stepping on a loot pile gathers it. */
export function gatherAt(ctx: Ctx, h: HeroState, x: number, y: number) {
  const i = ctx.s.loot.findIndex((l) => l.x === x && l.y === y);
  if (i >= 0) takeLoot(ctx, h, i, false);
}

/** At victory every pile goes to the nearest living hero (an escaped hero counts from where they left). */
export function gatherAll(ctx: Ctx) {
  const { s } = ctx;
  while (s.loot.length) {
    const h = nearestHero(s, s.loot[0].x, s.loot[0].y);
    if (!h) return;
    takeLoot(ctx, h, 0, true);
  }
}
