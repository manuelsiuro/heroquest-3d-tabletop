// Loot piles on the board: what a slain monster leaves, and heroes gathering it.

import { consumableTable, delveDepth } from '../content/delveLoot';
import { DROP_ITEMS, LOOT, dropChance } from '../content/loot';
import type { CreatureId } from '../content/bestiary/creatures';
import { NAMED } from '../content/bestiary/habitats';
import { FIND_LOOT, findTable } from '../content/delve/finds';
import type { FindId } from '../content/finds/finds';
import { foundGold } from '../content/trinkets';
import type { Ctx } from './ctx';
import { gainFind } from './finds/carry';
import { addConsumable } from './party';
import { nearestHero } from './queries';
import { int, next, weighted } from './rng';
import { ConsumableId, HeroState, MonsterState } from './types';

/** Leaves a pile of loot on a tile (merged into one already there). */
export function placeLoot(ctx: Ctx, i: number, gold: number, items: ConsumableId[], from: string, finds: FindId[] = []) {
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
  ctx.ev.push({ t: 'loot', id: pile.id, x, y, gold: pile.gold, items: pile.items.slice(), from });
}

/** A slain monster may leave gold and a consumable on its tile (see content/loot.ts). A boss or an elite always does. */
export function rollDrop(ctx: Ctx, m: MonsterState) {
  const { s } = ctx;
  const sure = m.boss || Boolean(m.elite);
  const drops = sure || s.dry >= LOOT.pity || next(s) < dropChance(m.type, m.maxBody);
  if (!drops) {
    s.dry += 1;
    return;
  }
  s.dry = 0;
  const gold = LOOT.goldPerBody * (m.maxBody + 1) + LOOT.goldStep * int(s, LOOT.goldSteps + 1) + (m.boss ? LOOT.bossGold : 0);
  const items: ConsumableId[] = [];
  // on a Deep Vaults floor the foes carry what its depth holds (content/delveLoot.ts)
  const depth = delveDepth(s.questId);
  if (sure || next(s) < LOOT.itemChance) items.push(weighted(s, depth === null ? DROP_ITEMS : consumableTable(depth)));
  // a named foe always leaves a find, an elite sometimes (a floor's master ends the delve: no use for one)
  const leaves = depth !== null && !m.boss && (NAMED.includes(m.type as CreatureId) || (m.elite && next(s) < FIND_LOOT.elite));
  placeLoot(ctx, m.y * ctx.b.w + m.x, gold, items, m.id, leaves ? [weighted(s, findTable(depth))] : []);
  // a blow after the quest was already won (a blast hitting several foes): nothing is left behind
  if (s.phase === 'won') gatherAll(ctx);
}

function takeLoot(ctx: Ctx, h: HeroState, index: number, end: boolean) {
  const pile = ctx.s.loot[index];
  ctx.s.loot.splice(index, 1);
  const gold = foundGold(h, pile.gold);
  h.gold += gold;
  for (const it of pile.items) addConsumable(h, it);
  ctx.ev.push({ t: 'gather', hero: h.id, id: pile.id, gold, items: pile.items, ...(end ? { end: true } : {}) });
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
