// What comes of a meeting on the vale's roads (content/world/meetings.ts). Its luck is the campaign's
// own, so loading a save again changes nothing. Who is met, and when: vale.ts `walkRoad`.

import { VALE, type PlaceId } from '../content/world/places';
import { MEETINGS, meetOption, type MeetEffect } from '../content/world/meetings';
import type { RoadChoice, RoadEffect } from '../content/road';
import { companyGold, companyPays, type Campaign } from './campaign';
import { fed, withWorld, worldOf } from './journey';
import { bring, roadGold, type RoadGain } from './road';
import { hash, next } from './rng';
import { arrive, passTime, recall, type World } from './vale';

export type MeetGain = RoadGain | { t: 'food'; n: number } | { t: 'scout'; n: number } | { t: 'place'; at: PlaceId } | { t: 'mark' };

/** A place somebody would show that is already on the company's map (told of before, or seen from the Crown). */
export const known = (w: World, e: MeetEffect): boolean => e[0] === 'place' && (w.facts.includes(`know:${e[1]}`) || w.seen.includes(e[1]));

/** Why the company cannot choose this, or null. */
export function cannotSettle(c: Campaign, choice: RoadChoice): string | null {
  const w = worldOf(c);
  if (!w.meeting) return null;
  const o = meetOption(w.meeting.id, choice);
  if (o.gold && companyGold(c) < roadGold(c, o.gold)) return 'shop.tooPoor';
  return o.meals && w.food < o.meals ? 'meet.noFood' : null;
}

/** The company does something about whom it met (null: walks on), and reaches the place it was going to. */
export function settle(c: Campaign, choice: RoadChoice | null): { campaign: Campaign; ok: boolean; gains: MeetGain[] } {
  const { meeting, ...w } = worldOf(c);
  if (!meeting || (choice ? cannotSettle(c, choice) : MEETINGS[meeting.id].held)) return { campaign: c, ok: false, gains: [] };
  const { id, to } = meeting;
  const there = arrive({ ...w, met: [...new Set([...(w.met ?? []), id])], metOn: { ...w.metOn, [id]: w.day } }, to);
  if (!choice) return { campaign: withWorld(c, there), ok: true, gains: [] };
  const o = meetOption(id, choice);
  const dice = { rng: hash(`meet:${c.started}:${id}:${choice}`) };
  const ok = o.odds === undefined || next(dice) < o.odds;
  // what it costs first: a blessing given outlives an empty stomach
  let out = fed(o.gold ? companyPays(c, roadGold(c, o.gold)) : c, passTime({ ...there, food: there.food - (o.meals ?? 0) }, o.watches ?? 0));
  const gains: MeetGain[] = [];
  for (const e of ok ? o.ok : (o.bad ?? [])) {
    const r = effect(out, e, dice);
    out = r.campaign;
    gains.push(...r.gains);
  }
  return { campaign: out, ok, gains };
}

function effect(c: Campaign, e: MeetEffect, dice: { rng: number }): { campaign: Campaign; gains: MeetGain[] } {
  const w = worldOf(c);
  const learnt = (fact: string) => withWorld(c, recall({ ...w, facts: [...new Set([...w.facts, fact])] }, c.completed));
  switch (e[0]) {
    case 'food': {
      const food = Math.min(VALE.maxFood, w.food + e[1]);
      return { campaign: withWorld(c, { ...w, food }), gains: [{ t: 'food', n: food - w.food }] };
    }
    case 'scout':
      return { campaign: withWorld(c, { ...w, scouted: Math.max(w.scouted ?? 0, w.day + e[1]) }), gains: [{ t: 'scout', n: e[1] }] };
    case 'place':
      return known(w, e) ? { campaign: c, gains: [] } : { campaign: learnt(`know:${e[1]}`), gains: [{ t: 'place', at: e[1] }] };
    case 'mark':
      return { campaign: learnt(`road:${e[1]}`), gains: [{ t: 'mark' }] };
    default:
      return bring(c, [e as RoadEffect], dice);
  }
}
