// Setting out again, harder: once the last chapter is won and the last word said, the company may begin
// the story anew, or another land's, with what it has earned (content/reckoning.ts has the numbers). What it takes along
// and what starts again is decided field by field below, for every field a campaign and a hero have.

import type { RegionId } from '../content/world/region';
import { REGION_LIST, regionIn } from '../content/world/regions';
import { RECKONING, cycleOf, type OathId } from '../content/reckoning';
import type { Difficulty, PartyHero } from './types';
import { easiestOf, newCampaign, type Campaign } from './campaign';
import { endingFacts, ledgerOf, valeSums } from './ending';
import { worldOf } from './journey';

/** A story the company has ended: enough of it to read its ending again. */
export interface PastStory {
  cycle: number;
  /** The land it was played in (none: Harrow Vale), and how it was ended there. */
  region?: RegionId;
  way: string;
  /** When it was begun (0: nobody knows) and closed. */
  begun: number;
  ended: number;
  days: number;
  /** Side quests won in the land, and works paid for there. */
  vale: number;
  works: number;
  /** The easiest difficulty a quest was won on. */
  difficulty: Difficulty;
  /** The oaths kept to the end. */
  oaths: OathId[];
  /** What the epilogue is told by. */
  facts: string[];
}

/**
 * `kept`: goes along as it is. `afresh`: starts as a new company's does, or not at all. `own`: beginAgain
 * says how. A field with no line here does not compile: whoever adds one decides.
 */
type Fate = 'kept' | 'afresh' | 'own';

export const CAMPAIGN_FATE: Record<keyof Campaign, Fate> = {
  v: 'kept',
  region: 'own',
  party: 'own',
  difficulty: 'kept',
  // (paid for, or won: neither is lost on the way)
  blessing: 'kept',
  pendingTrinket: 'kept',
  completed: 'afresh',
  past: 'afresh',
  started: 'own',
  market: 'afresh',
  easiest: 'afresh',
  road: 'afresh',
  roads: 'afresh',
  world: 'afresh',
  // (the heroes remember: ranks stay, and a talk they have had is not had again)
  bonds: 'own',
  // (a chapter won again is a first victory again: its trophies too, as many as before; an order made stays made)
  pouch: 'kept',
  log: 'afresh',
  cycle: 'own',
  oaths: 'own',
  stories: 'own',
  lessons: 'afresh',
  ownWay: 'afresh',
};

export const HERO_FATE: Record<keyof PartyHero, Fate> = {
  cls: 'kept',
  equipment: 'kept',
  draughts: 'kept',
  holyWater: 'kept',
  trapKits: 'kept',
  belt: 'kept',
  schools: 'kept',
  spells: 'kept',
  trinket: 'kept',
  level: 'kept',
  rises: 'kept',
  talents: 'kept',
  honed: 'kept',
  finds: 'kept',
  valuables: 'kept',
  gold: 'own',
  // (healed on the way)
  wounds: 'afresh',
  growth: 'afresh',
};

/** The fields of `from` that go along. */
const along = <T extends object>(from: T, fate: Record<keyof T, Fate>): Partial<T> =>
  structuredClone(Object.fromEntries(Object.entries(from).filter(([k, v]) => fate[k as keyof T] === 'kept' && v !== undefined)) as Partial<T>);

/** Whether the company has ended its story, last word and all, and may begin again. */
export const mayBeginAgain = (c: Campaign): boolean => c.completed.includes(regionIn(c).ending.chapter) && ledgerOf(c) !== null;

/** The gold a company leaves behind on setting out again. */
export const goldLeft = (c: Campaign): number => c.party.reduce((n, h) => n + Math.max(0, h.gold - RECKONING.purse), 0);

const TOLD = new Set(REGION_LIST.flatMap((r) => r.ending.cards).flatMap((card) => [...card.tells.flat(), ...Object.values(card.heroes ?? {}).flat()]).flatMap(({ when }) => [...(when?.has ?? []), ...(when?.not ?? [])]));

const storyOf = (c: Campaign, now: number): PastStory => ({
  cycle: cycleOf(c),
  ...(c.region ? { region: c.region } : {}),
  way: ledgerOf(c)!,
  begun: c.started,
  ended: now,
  days: worldOf(c).day,
  ...valeSums(c),
  difficulty: easiestOf(c)!,
  oaths: [...(c.oaths ?? [])],
  facts: endingFacts(c).filter((f) => TOLD.has(f)),
});

/** The same company before the first chapter again, one Reckoning further, under these oaths, in the same land or in another. */
export function beginAgain(c: Campaign, oaths: readonly OathId[], now: number, region: RegionId = regionIn(c).id): Campaign {
  if (!mayBeginAgain(c)) return c;
  return {
    ...newCampaign(undefined, undefined, region),
    ...along(c, CAMPAIGN_FATE),
    party: c.party.map((h) => ({ ...along(h, HERO_FATE), gold: Math.min(RECKONING.purse, h.gold) }) as PartyHero),
    started: now,
    cycle: cycleOf(c) + 1,
    ...(c.bonds ? { bonds: structuredClone({ points: c.bonds.points, told: c.bonds.told }) } : {}),
    ...(oaths.length ? { oaths: [...new Set(oaths)] } : {}),
    stories: [...(c.stories ?? []), storyOf(c, now)],
  };
}

/** Lays an oath down, from the next quest on: not to be taken up again before the next Reckoning. */
export function layDown(c: Campaign, id: OathId): Campaign {
  const { oaths = [], ...rest } = c;
  const left = oaths.filter((o) => o !== id);
  return left.length === oaths.length ? c : { ...rest, ...(left.length ? { oaths: left } : {}) };
}
