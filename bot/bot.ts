// A scripted party that plays quests through the real rules, used to prove
// every quest can be won and to measure the difficulty curve.

import type { BlessingId } from '../src/content/blessings';
import { questById } from '../src/content/quests';
import type { Again } from '../src/content/reckoning';
import type { QuestBonds } from '../src/engine/bonds';
import { createGame } from '../src/engine/state';
import type { Difficulty, PartyHero, QuestDef } from '../src/engine/types';
import kits from './kits.json';
import type { BotRun } from './run';
import { heroTurn } from './turn';

/** What a company comes with: what it did in the vale, what its heroes are to each other, what is left to hunt, and its Reckoning and oaths when it is not the first time through. */
export interface Past extends Again {
  facts?: readonly string[];
  bonds?: QuestBonds;
  /** The most trophies the quest may give (engine/orders.ts). */
  hunt?: number;
  difficulty?: Difficulty;
  /** Played by somebody who makes little of what they have: finds stay where they were first put on, nobody stands guard (and see plainCamp, ./botCamp.ts). */
  plain?: boolean;
}

export function playQuest(questId: string, party: PartyHero[], seed: number, maxRounds = 60, blessing?: BlessingId, { plain, ...past }: Past = {}): BotRun {
  const q = questById(questId);
  const run: BotRun = { plain, state: createGame(q, party, seed, { blessing, ...past }), events: [], actions: [] };
  let guard = 0;
  while (run.state.phase === 'heroes' && run.state.round <= maxRounds && guard++ < 5000) heroTurn(run);
  return run;
}

/**
 * What the companies of a few played campaigns held as they set out for each quest, by its order (and
 * after the last one): gear, finds, gold and all. Written by `npx tsx scripts/campaignRun.ts 20 --jobs=8 --kits`,
 * to run again when the traders, the loot or the quests change much.
 */
export const KITS = kits as unknown as PartyHero[][][];

/** The kit of a company reaching quest `order`; each seed's is that of one of the campaigns, in turn. */
export function kitFor(order: number, seed = 0): PartyHero[] {
  const held = KITS[Math.max(0, Math.min(KITS.length - 1, order))];
  return structuredClone(held[seed % held.length]);
}

/** How the bot fares in quest q over seeds 1..n, with a company of this past (none: nothing behind it): win rate, heroes fallen per run, rounds per win. */
export function measureQuest(q: QuestDef, seeds: number, past?: Past): { win: number; deaths: number; rounds: number } {
  let wins = 0;
  let deaths = 0;
  let rounds = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const run = playQuest(q.id, kitFor(q.order, seed), seed, undefined, undefined, past);
    if (run.state.phase === 'won') {
      wins++;
      rounds += run.state.round;
    }
    deaths += run.state.heroes.filter((h) => !h.alive).length;
  }
  return { win: wins / seeds, deaths: deaths / seeds, rounds: rounds / Math.max(1, wins) };
}
