// Deeds: things worth telling, earned once and written in the company's book. A picture and the
// test each one takes; words: `deed.<id>` and `deed.<id>.desc` texts.

import type { LedgerWay } from './ending';
import { cycleOf, swore } from './reckoning';
import type { Tally } from '../engine/tally';
import type { GameState } from '../engine/types';
import { easiestOf, type Campaign } from '../engine/campaign';
import { regionIn } from './world/regions';

/** What a deed is judged on, once a quest is over and the book is written. */
export interface DeedFacts {
  won: boolean;
  end: GameState;
  tally: Tally;
  campaign: Campaign;
  /** A quest of the campaign's place in it (0: the prologue), or null in the Deep Vaults. */
  order: number | null;
  /** The delve's last floor was won. */
  delveDone: boolean;
  floors: number;
  /** Today's vault: won now, and how many days have been. */
  days: number;
  /** Kinds of foes felled, foes felled and kinds of finds found, all in all. */
  kinds: number;
  slain: number;
  finds: number;
  bosses: number;
  /** Lands whose last chapter the book has as won. */
  lands: number;
}

const heroes = (f: DeedFacts) => Object.values(f.tally.heroes);
const falls = (f: DeedFacts) => heroes(f).reduce((n, h) => n + h.falls, 0);
/** Past the prologue and the first quest, where everything is easy. */
const real = (f: DeedFacts) => f.won && (f.order === null || f.order >= 2);

/** What was decided about the king's ledger: earned as it is said (`earnDeed`, game/book.ts), or with the next quest. */
const ledger = (way: LedgerWay) => (f: DeedFacts) => f.campaign.world?.facts.includes(`ledger:${way}`) ?? false;

/** A quest won that ends a land's campaign. */
const ends = (chapter: string) => (f: DeedFacts) => f.won && f.end.questId === chapter;

/** The campaign's last chapter won, in whatever land, with something more to it (an oath is sworn before the first chapter only: one held here was held all along). */
const throne = (more: (f: DeedFacts) => boolean) => (f: DeedFacts) => f.won && f.end.questId === regionIn(f.campaign).ending.chapter && more(f);

export const DEEDS = {
  first_light: (f) => f.won,
  all_home: (f) => real(f) && !f.tally.partial && falls(f) === 0,
  untouched: (f) => real(f) && !f.tally.partial && heroes(f).some((h) => h.taken === 0),
  swift: (f) => real(f) && f.end.round <= 12,
  still_waters: (f) => real(f) && f.end.dread <= 3,
  high_tide: (f) => real(f) && f.end.dread >= 16,
  shoulders: (f) => f.won && f.tally.carried >= 2,
  lifeline: (f) => heroes(f).some((h) => h.raised >= 3),
  whirlwind: (f) => f.tally.streak >= 3,
  heavy_hand: (f) => heroes(f).some((h) => h.blow >= 7),
  safe_steps: (f) => heroes(f).some((h) => h.traps >= 5),
  mender: (f) => heroes(f).some((h) => h.healed >= 10),
  lords: (f) => f.bosses >= 10,
  king: ends('throne'),
  grim_king: (f) => ends('throne')(f) && f.end.difficulty === 'grimdark' && easiestOf(f.campaign) === 'grimdark',
  ledger_burned: ledger('burned'),
  ledger_read: ledger('read'),
  ledger_kept: ledger('kept'),
  bell: ends('fathom'),
  noon: ends('noonthrone'),
  winter: ends('winterkeep'),
  grove: ends('rootthrone'),
  five_lands: (f) => f.lands >= 5,
  reckoning_2: throne((f) => cycleOf(f.end) === 2),
  reckoning_3: throne((f) => cycleOf(f.end) === 3),
  reckoning_4: throne((f) => cycleOf(f.end) >= 4),
  oath_lamp: throne((f) => swore(f.end, 'lamp')),
  oath_water: throne((f) => swore(f.end, 'water')),
  oath_worthy: throne((f) => swore(f.end, 'worthy')),
  oath_bare: throne((f) => swore(f.end, 'bare')),
  oath_scars: throne((f) => swore(f.end, 'scars')),
  oath_cup: throne((f) => swore(f.end, 'cup')),
  oath_stone: throne((f) => swore(f.end, 'stone')),
  oath_drums: throne((f) => swore(f.end, 'drums')),
  wayfarers: (f) => (f.campaign.roads?.length ?? 0) >= 6,
  masters: (f) => f.campaign.party.every((h) => (h.talents?.length ?? 0) >= 3),
  purse: (f) => f.campaign.party.reduce((n, h) => n + h.gold, 0) >= 1500,
  delvers: (f) => f.delveDone && f.floors >= 3,
  daily_one: (f) => f.days >= 1,
  daily_seven: (f) => f.days >= 7,
  slain_100: (f) => f.slain >= 100,
  slain_1000: (f) => f.slain >= 1000,
  kinds_30: (f) => f.kinds >= 30,
  kinds_100: (f) => f.kinds >= 100,
  finds_30: (f) => f.finds >= 30,
  finds_100: (f) => f.finds >= 100,
} as const satisfies Record<string, (f: DeedFacts) => boolean>;

export type DeedId = keyof typeof DEEDS;
export const DEED_IDS = Object.keys(DEEDS) as DeedId[];

/** The deed a campaign's last choice earns as it is made (none in most lands: there the last chapter is one). */
export const deedOfWay = (fact: string, way: string): DeedId | null => DEED_IDS.find((id) => id === `${fact}_${way}`) ?? null;
