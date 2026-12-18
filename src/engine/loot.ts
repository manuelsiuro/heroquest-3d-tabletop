// Loot piles on the board: what a slain monster leaves, and heroes gathering it.

import { DROP_CHANCE, DROP_ITEMS, LOOT } from '../content/loot';
import { foundGold } from '../content/trinkets';
import type { Ctx } from './ctx';
import { int, next } from './rng';
import { ConsumableId, HeroState, MonsterState, PartyHero } from './types';

/** Puts a consumable in the hero's pack. */
export function addConsumable(h: PartyHero, item: ConsumableId, n = 1) {
  if (item === 'draught') h.draughts += n;
  else if (item === 'holy_water') h.holyWater += n;
  else if (item === 'trap_kit') h.trapKits += n;
  else h.belt = { ...h.belt, [item]: (h.belt?.[item] ?? 0) + n };
}

/** Leaves a pile of loot on a tile (merged into one already there). */
export function placeLoot(ctx: Ctx, i: number, gold: number, items: ConsumableId[], from: string) {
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
  ctx.ev.push({ t: 'loot', id: pile.id, x, y, gold: pile.gold, items: pile.items.slice(), from });
}

/** A slain monster may leave gold and a consumable on its tile (see content/loot.ts). A boss or an elite always does. */
export function rollDrop(ctx: Ctx, m: MonsterState) {
  const { s } = ctx;
  const sure = m.boss || Boolean(m.elite);
  const drops = sure || s.dry >= LOOT.pity || next(s) < DROP_CHANCE[m.type];
  if (!drops) {
    s.dry += 1;
    return;
  }
  s.dry = 0;
  const gold = LOOT.goldPerBody * (m.maxBody + 1) + LOOT.goldStep * int(s, LOOT.goldSteps + 1) + (m.boss ? LOOT.bossGold : 0);
  const items: ConsumableId[] = [];
  if (sure || next(s) < LOOT.itemChance) {
    const total = DROP_ITEMS.reduce((t, [, w]) => t + w, 0);
    let roll = int(s, total);
    for (const [item, w] of DROP_ITEMS) {
      if (roll < w) {
        items.push(item);
        break;
      }
      roll -= w;
    }
  }
  let pile = s.loot.find((l) => l.x === m.x && l.y === m.y);
  if (pile) {
    pile.gold += gold;
    pile.items.push(...items);
  } else {
    pile = { id: `l${s.nextId++}`, x: m.x, y: m.y, gold, items };
    s.loot.push(pile);
  }
  ctx.ev.push({ t: 'loot', id: pile.id, x: pile.x, y: pile.y, gold: pile.gold, items: pile.items.slice(), from: m.id });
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
}

/** A hero stepping on a loot pile gathers it. */
export function gatherAt(ctx: Ctx, h: HeroState, x: number, y: number) {
  const i = ctx.s.loot.findIndex((l) => l.x === x && l.y === y);
  if (i >= 0) takeLoot(ctx, h, i, false);
}

/** At victory every pile goes to the nearest living hero (an escaped hero counts from where they left). */
export function gatherAll(ctx: Ctx) {
  const { s } = ctx;
  const living = s.heroes.filter((h) => h.alive);
  if (!living.length) return;
  while (s.loot.length) {
    const pile = s.loot[0];
    const d = (h: HeroState) => Math.abs(h.x - pile.x) + Math.abs(h.y - pile.y);
    const h = living.reduce((best, o) => (d(o) < d(best) ? o : best));
    takeLoot(ctx, h, 0, true);
  }
}
