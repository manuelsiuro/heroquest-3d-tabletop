// The company that plays a scenario: one that a played campaign had by then, or a copy of the player's own.

import companies from '../content/companies.json';
import { newCampaign, veteranOf, type Campaign } from '../engine/campaign';
import type { Difficulty, PartyHero } from '../engine/types';
import type { ScenarioPack } from './pack';
import { newRun, pastOf, type ScenarioRun } from './run';

/** What companies held in played campaigns, by the quests they had won (scripts/campaignRun.ts writes them). */
const COMPANIES = companies as unknown as PartyHero[][];

/** A run with the company the pack is made for. */
export function runOfPack(pack: ScenarioPack, difficulty: Difficulty, now: number): ScenarioRun {
  const past = pastOf(pack);
  return newRun(pack, { party: COMPANIES[past], past }, difficulty, now);
}

/** A run with a copy of the campaign's company (none yet: one that has just been hired). */
export function runOfCampaign(pack: ScenarioPack, mine: Campaign | null, difficulty: Difficulty | undefined, now: number): ScenarioRun {
  const c = mine ?? newCampaign();
  return newRun(pack, { party: c.party, past: veteranOf(c) }, difficulty ?? c.difficulty ?? 'standard', now);
}
