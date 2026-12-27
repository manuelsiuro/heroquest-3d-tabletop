// What a hero gains and loses by wearing something, against what they wear now: told by every item
// card (ui/finds/Change.tsx), the same in the bags, at the traders' and on the results screen.

import type { School } from '../types';
import type { Ail } from '../../content/bestiary/traits';
import { FINDS, type FindId } from '../../content/finds/finds';
import { slotOf, type PowerId, type Powers } from '../../content/finds/powers';
import { activePowers, findSum } from '../../content/finds/sum';
import { ITEMS } from '../../content/items';
import { wearFree } from '../gear';
import { maxMana } from '../mana';
import { heroAtk, heroDef, heroRanged, heroReach, heroSpeed } from '../stats';
import type { Goods, ItemId, PartyHero } from '../types';
import { putOnFind, wearable } from './carry';

export const CHANGING = ['attack', 'ranged', 'defence', 'speed', 'body', 'mind', 'mana'] as const;
export type ChangingStat = (typeof CHANGING)[number];

/** A power and its value. */
export type PowerPart = { [K in PowerId]: [K, NonNullable<Powers[K]>] }[PowerId];

export interface WornChange {
  /** What comes off, or stops counting: the find worn there, else the plain gear a find stands in for. */
  off: FindId | ItemId | null;
  /** The stats that change, and by how much. */
  stats: Partial<Record<ChangingStat, number>>;
  gained: PowerPart[];
  lost: PowerPart[];
}

/** Told as stats, not as powers. */
const STATS: ReadonlySet<string> = new Set<PowerId>(['atk', 'shot', 'aim', 'def', 'move', 'body', 'mind', 'mana', 'reach']);

/** Every power at work on the hero, added up as the rules do; a school's and an ailment's each under a key of its own. */
function powersOf(h: PartyHero): Map<string, PowerPart> {
  const out = new Map<string, PowerPart>();
  const add = (key: string, id: PowerId, n: number, part: (n: number) => unknown) => {
    const had = out.get(key)?.[1];
    const was = Array.isArray(had) ? (had[1] as number) : ((had as number | undefined) ?? 0);
    // healing every n rounds does not add up: the shortest counts
    const sum = id === 'regen' && was ? Math.min(was, n) : was + n;
    out.set(key, [id, part(sum)] as PowerPart);
  };
  for (const { powers } of activePowers(h))
    for (const [k, v] of Object.entries(powers) as PowerPart[]) {
      if (STATS.has(k)) continue;
      if (k === 'school') add(`school:${(v as [School, number])[0]}`, k, (v as [School, number])[1], (n) => [(v as [School, number])[0], n]);
      else if (k === 'proof') for (const ail of v as Ail[]) out.set(`proof:${ail}`, ['proof', [ail]]);
      else if (typeof v === 'number') add(k, k, v, (n) => n);
      else out.set(k, [k, v] as PowerPart);
    }
  if (heroReach(h)) out.set('reach', ['reach', true]);
  return out;
}

const size = ([, v]: PowerPart): number => (typeof v === 'number' ? v : typeof v === 'object' && typeof v[1] === 'number' ? v[1] : 1);
const sized = ([k, v]: PowerPart, n: number): PowerPart => [k, typeof v === 'number' ? n : k === 'school' ? [(v as [School, number])[0], n] : v] as PowerPart;

/** What `a` has over `b`. */
function over(a: Map<string, PowerPart>, b: Map<string, PowerPart>): PowerPart[] {
  const out: PowerPart[] = [];
  const ails: Ail[] = [];
  for (const [key, part] of a) {
    const other = b.get(key);
    const more = size(part) - (other ? size(other) : 0);
    if (part[0] === 'proof') {
      if (!other) ails.push(...part[1]);
    } else if (part[0] === 'regen') {
      if (more) out.push(part);
    } else if (more > 0) out.push(sized(part, more));
  }
  if (ails.length) out.push(['proof', ails]);
  return out;
}

const statsOf = (h: PartyHero): Record<ChangingStat, number> => ({
  attack: heroAtk(h),
  ranged: heroRanged(h),
  defence: heroDef(h),
  speed: heroSpeed(h),
  body: findSum(h, 'body'),
  mind: findSum(h, 'mind'),
  mana: maxMana(h),
});

/** The hero as they fight unhurt: dice that count only in some cases are powers, not stats. */
function unhurt(h: PartyHero): PartyHero {
  const n = structuredClone(h) as PartyHero & { body?: number };
  delete n.body;
  return n;
}

/** The plain gear a find in this slot stands in for. */
function stoodIn({ equipment: e }: PartyHero, id: FindId): ItemId | null {
  const slot = slotOf(FINDS[id]);
  return (slot === 'weapon' ? e.weapon : slot === 'armour' ? e.body : slot === 'offhand' && e.shield ? 'buckler' : null) ?? null;
}

/** What wearing something changes for a hero, or null when they do not wear it. */
export function wornChange(h: PartyHero, g: Goods): WornChange | null {
  if ('valuable' in g) return null;
  const was = unhurt(h);
  let now = unhurt(h);
  let off: WornChange['off'] = null;
  if ('item' in g) {
    if (ITEMS[g.item].slot === 'consumable' || ITEMS[g.item].forbidden?.includes(h.cls)) return null;
    now = wearFree(now, g.item);
  } else {
    const slot = slotOf(FINDS[g.find]);
    if (!slot || !wearable(h.cls, g.find)) return null;
    off = h.finds.worn[slot] ?? stoodIn(h, g.find);
    now.finds.spare.push(g.find);
    putOnFind(now, g.find);
  }
  const [a, b] = [statsOf(was), statsOf(now)];
  const [had, has] = [powersOf(was), powersOf(now)];
  const stats = Object.fromEntries(CHANGING.filter((k) => a[k] !== b[k]).map((k) => [k, b[k] - a[k]]));
  return { off, stats, gained: over(has, had), lost: over(had, has) };
}
