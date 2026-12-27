// The relics' deeds (content/finds/legends.ts), counted from a step's events for the hero who wears one, as the
// quest's tally is; and the moment a relic wakes.

import type { FindId } from '../../content/finds/finds';
import { isRelic, RELIC_IDS, RELICS, type DeedKind, type RelicId } from '../../content/finds/legends';
import { NAMED } from '../../content/bestiary/habitats';
import type { CreatureId } from '../../content/bestiary/creatures';
import { findsHeld, isAwake, type FindsOwner } from '../../content/finds/sum';
import { cheb } from '../board';
import type { Ctx } from '../ctx';
import { isUndead, onBoard } from '../queries';
import { newTally, tally, type HeroTally } from '../tally';
import type { HeroClass, HeroState, MonsterState } from '../types';

/** The deeds that are what the tally counts. */
const TALLIED: Partial<Record<DeedKind, keyof HeroTally>> = { slain: 'slain', blocked: 'blocked', raised: 'raised', spells: 'spells', traps: 'traps' };

/** What felling foe m counts for. */
const FELLED: Partial<Record<DeedKind, (ctx: Ctx, h: HeroState, m: MonsterState, streak: number) => boolean>> = {
  undead: (_, _h, m) => isUndead(m),
  worthy: (_, _h, m) => Boolean(m.boss || m.elite || NAMED.includes(m.type as CreatureId)),
  brink: (_, h) => h.body * 2 <= h.maxBody,
  // (once a turn, however many follow)
  streak: (_c, _h, _m, streak) => streak === 2,
  beside: ({ s }, h, m) => s.heroes.some((o) => o !== h && onBoard(o) && cheb(o.x, o.y, m.x, m.y) <= 1),
};

/** How often hero h did a deed in the step just played. */
function doneBy(ctx: Ctx, h: HeroState, deed: DeedKind, counts: HeroTally): number {
  const { s, ev } = ctx;
  const tallied = TALLIED[deed];
  if (tallied) return counts[tallied];
  if (deed === 'home') return s.phase === 'won' && !ctx.q.peaceful && h.alive ? s.heroes.filter((o) => o.alive).length : 0;
  if (deed === 'afar') return ev.filter((e) => e.t === 'attack' && e.ranged && !e.spell && e.damage > 0 && e.from.kind === 'hero' && e.from.id === h.id).length;
  return ev.filter((e) => {
    if (e.t !== 'death' || e.by !== h.id || e.who.kind !== 'monster') return false;
    const { id } = e.who;
    const m = s.monsters.find((x) => x.id === id);
    return m && FELLED[deed]?.(ctx, h, m, e.streak ?? 1);
  }).length;
}

/** After a step: the deeds of the relics worn and still asleep move on, and those that are done wake. */
export function countDeeds(ctx: Ctx) {
  const sleeping = ctx.s.heroes.flatMap((h) => Object.values(h.finds.worn).flatMap((id): Array<[HeroState, RelicId]> => (isRelic(id) && !isAwake(h, id) ? [[h, id]] : [])));
  if (!sleeping.length) return;
  const tl = newTally();
  tally(tl, ctx.ev, ctx.s);
  for (const [h, id] of sleeping) {
    const { deed, n } = RELICS[id];
    const done = doneBy(ctx, h, deed, tl.heroes[h.id]);
    if (!done) continue;
    const now = Math.min(n, (h.finds.deeds?.[id] ?? 0) + done);
    h.finds.deeds = { ...h.finds.deeds, [id]: now };
    if (now === n) ctx.ev.push({ t: 'relicWake', hero: h.id, id });
  }
}

/** How far a relic's deed is in a company, whoever has it. */
export const deedDone = (party: readonly FindsOwner[], id: FindId): number => Math.max(0, ...party.map((h) => h.finds.deeds?.[id] ?? 0));

const awakeIn = (party: readonly FindsOwner[]): RelicId[] => RELIC_IDS.filter((id) => party.some((h) => isAwake(h, id) && findsHeld(h).includes(id)));

/** The relics that woke between two states of a company, each with the hero who wears it (or has it). */
export const wokenSince = (before: readonly FindsOwner[], after: ReadonlyArray<FindsOwner & { cls: HeroClass }>): Array<{ id: RelicId; hero: HeroClass; worn: boolean }> => {
  const had = new Set(awakeIn(before));
  return awakeIn(after).filter((id) => !had.has(id)).map((id) => {
    const h = after.find((o) => isAwake(o, id) && findsHeld(o).includes(id))!;
    return { id, hero: h.cls, worn: Object.values(h.finds.worn).includes(id) };
  });
};
