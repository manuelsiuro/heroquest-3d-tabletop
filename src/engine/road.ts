// The road between two quests (content/road.ts): what a choice brings. Drawn from the campaign
// itself, so loading a save again changes nothing. Which scene is met: campaign.ts finishQuest.

import { MAX_WOUNDS } from '../content/difficulty';
import { drawFind } from '../content/finds/placing';
import type { FindId } from '../content/finds/finds';
import { ROAD_GOLD_GROWTH, roadOption, type RoadChoice, type RoadEffect, type RoadId } from '../content/road';
import type { BlessingId } from '../content/blessings';
import { strangeFinds } from '../content/finds/legends';
import { campDepth, companyGets, companyGold, companyPays, roadRng, stepOf, type Campaign } from './campaign';
import { regionIn } from '../content/world/regions';
import { markNew, receiveFind } from './finds/carry';
import { leanOf } from './finds/sets';
import { addConsumable, withHero } from './party';
import { int, next } from './rng';
import type { ConsumableId, HeroClass } from './types';

/** What the company got (or lost), for the screen to tell. */
export type RoadGain =
  | { t: 'gold'; n: number }
  | { t: 'item'; id: ConsumableId; n: number; hero: HeroClass }
  | { t: 'find'; id: FindId; hero: HeroClass }
  | { t: 'wound'; hero: HeroClass }
  | { t: 'rest' }
  | { t: 'blessing'; id: BlessingId }
  /** An omen the company's blessing turned aside: both are gone. */
  | { t: 'averted' };

/** Gold on the road, at this point of the campaign. */
export const roadGold = (c: Campaign, base: number): number => Math.round((base * (1 + ROAD_GOLD_GROWTH * (stepOf(c) - 1))) / 5) * 5;

/** Why the company cannot choose this, or null. */
export function cannotChoose(c: Campaign, id: RoadId, choice: RoadChoice): string | null {
  const o = roadOption(id, choice);
  if (o.gold && companyGold(c) < roadGold(c, o.gold)) return 'shop.tooPoor';
  if (o.draught && !c.party.some((h) => h.draughts > 0)) return 'err.noDraught';
  return null;
}

/** The company does something about the scene it met. The same campaign and choice always end the same way. */
export function chooseRoad(c: Campaign, choice: RoadChoice | null): { campaign: Campaign; ok: boolean; gains: RoadGain[] } {
  const id = c.road;
  const { road: _met, ...on } = c;
  if (!id || !choice) return { campaign: on, ok: true, gains: [] };
  if (cannotChoose(c, id, choice)) return { campaign: c, ok: false, gains: [] };
  const o = roadOption(id, choice);
  const r = roadRng(c, `${id}:${choice}`);
  const ok = o.odds === undefined || next(r) < o.odds;
  let out: Campaign = on;
  if (o.gold) out = companyPays(out, roadGold(c, o.gold));
  if (o.draught) {
    const giver = out.party.reduce((a, b) => (b.draughts > a.draughts ? b : a));
    out = withHero(out, giver.cls, (h) => addConsumable(h, 'draught', -1));
  }
  return { ok, ...bring(out, ok ? o.ok : (o.bad ?? []), r) };
}

/** What these effects do to the company, with the luck of `r`. */
export function bring(c: Campaign, effects: readonly RoadEffect[], r: { rng: number }): { campaign: Campaign; gains: RoadGain[] } {
  const gains: RoadGain[] = [];
  for (const e of effects) c = EFFECTS[e[0]](c, e, r, gains);
  return { campaign: c, gains };
}

type Does = (c: Campaign, e: RoadEffect, r: { rng: number }, gains: RoadGain[]) => Campaign;

const EFFECTS: Record<RoadEffect[0], Does> = {
  gold: (c, e, _r, gains) => {
    const n = roadGold(c, e[1] as number);
    gains.push({ t: 'gold', n });
    return companyGets(c, n);
  },
  item: (c, e, _r, gains) => {
    const [, id, n] = e as ['item', ConsumableId, number];
    // to those with the fewest draughts: a rough guess at who lacks supplies
    const to = [...c.party].sort((a, b) => a.draughts - b.draughts).slice(0, n);
    for (const h of to) {
      gains.push({ t: 'item', id, n: 1, hero: h.cls });
      c = withHero(c, h.cls, (p) => addConsumable(p, id, 1));
    }
    return c;
  },
  find: (c, _e, r, gains) => {
    const id = drawFind(campDepth(c), () => next(r), strangeFinds(regionIn(c)), 0, leanOf(c.party));
    const hero = c.party[int(r, c.party.length)].cls;
    gains.push({ t: 'find', id, hero });
    return withHero(c, hero, (h) => {
      receiveFind(h, id);
      markNew(h, id);
    });
  },
  wound: (c, _e, r, gains) => {
    const able = c.party.filter((h) => (h.wounds ?? 0) < MAX_WOUNDS);
    if (!able.length) return c;
    const hero = able[int(r, able.length)].cls;
    gains.push({ t: 'wound', hero });
    return withHero(c, hero, (h) => {
      h.wounds = (h.wounds ?? 0) + 1;
    });
  },
  rest: (c, _e, r, gains) => {
    if (!c.party.some((h) => h.wounds)) return EFFECTS.item(c, ['item', 'draught', 1], r, gains);
    gains.push({ t: 'rest' });
    return { ...c, party: c.party.map(({ wounds: _w, ...h }) => h) };
  },
  blessing: (c, e, _r, gains) => {
    const id = e[1] as BlessingId;
    // a blessing the company has wards an omen off
    if (id === 'omen' && c.blessing && c.blessing !== 'omen') {
      const { blessing: _b, ...rest } = c;
      gains.push({ t: 'averted' });
      return rest;
    }
    gains.push({ t: 'blessing', id });
    return { ...c, blessing: id };
  },
};
