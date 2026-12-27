// A pack of the level editor played as a campaign of its own: its company, what it did and what comes
// next. The player's campaign, book and deeds know nothing of it. Quest ids are the author's here;
// the game may play a chapter under another (content/customScenarios.ts).

import { nextChapter } from '../../editor/core/campaign';
import type { LocaleText, ScenarioPack } from '../../editor/core/types';
import { BLESSING_IDS, type BlessingId } from '../content/blessings';
import { hashStr } from '../lib/math';
import { finishQuest, newCampaign, pendingOffer, type Campaign } from './campaign';
import type { Difficulty, GameState, PartyHero } from './types';

/** A chapter won, for the summary at the end. */
export interface ChapterTale {
  quest: string;
  rounds: number;
  slain: number;
  fallen: number;
}

export interface ScenarioRun {
  v: 1;
  pack: string;
  /** To name it by once its pack is gone. */
  title: LocaleText;
  /** The pack as it was when the company last set out (`packPrint`). */
  print: string;
  /** The company, its gold and its market. */
  campaign: Campaign;
  /** Chapters played or passed over. */
  done: string[];
  /** What the chapters gave to remember, `won:<quest id>` of each among it. */
  facts: string[];
  tales: ChapterTale[];
  /** No chapter is left. */
  over?: true;
}

/** One chapter is a quest to play with the company one has; several are a campaign. */
export const isCampaign = (pack: ScenarioPack): boolean => pack.chapters.length > 1;

export const hasCamp = (pack: ScenarioPack): boolean => isCampaign(pack) && (pack.campaign?.camp ?? true);

const print = (x: unknown): string => hashStr(JSON.stringify(x)).toString(36);
/** What a chapter under way depends on: its quest, not its words. */
export const chapterPrint = (pack: ScenarioPack, chapter: number): string => print(pack.chapters[chapter].quest);
export const packPrint = (pack: ScenarioPack): string => print(pack.chapters.map((c) => [c.quest, c.when ?? null]));

/** The victories the pack's own company comes with (as many as the kits of content/companies.json go by). */
export const pastOf = (pack: ScenarioPack): number =>
  ({ fresh: 0, mid: 4, veteran: 9, chapter: Math.min(10, pack.chapters[0].quest.order) })[pack.partyPreset];

/** A new run with this company (a copy of it: whose it was, stays as it was). */
export function newRun(pack: ScenarioPack, company: { party: readonly PartyHero[]; past: number }, difficulty: Difficulty, now: number): ScenarioRun {
  const campaign: Campaign = { ...newCampaign(undefined, difficulty), party: structuredClone([...company.party]), past: company.past, started: now };
  const run: ScenarioRun = { v: 1, pack: pack.id, title: pack.title, print: packPrint(pack), campaign, done: [], facts: [], tales: [] };
  return chapterOf(pack, run) < 0 ? { ...run, over: true } : run;
}

/** The chapter the company stands before (-1: there is none left). */
export const chapterOf = (pack: ScenarioPack, run: ScenarioRun): number => nextChapter(pack, run.done, run.facts);

/** The run in a pack its author may have changed since: what was won stays, and there may be a chapter more, or none left. */
export function onPack(pack: ScenarioPack, run: ScenarioRun): ScenarioRun {
  const now = packPrint(pack);
  if (run.print === now) return run;
  const { over: _, ...rest } = run;
  return { ...rest, title: pack.title, print: now, ...(chapterOf(pack, run) < 0 ? { over: true } : {}) };
}

/** The run once `chapter` was won; as it was after a defeat, to try again. A trinket offered at the end waits in the campaign. */
export function afterScenarioChapter(pack: ScenarioPack, run: ScenarioRun, chapter: number, end: GameState): ScenarioRun {
  if (end.phase !== 'won') return run;
  const before = run.campaign;
  const { quest } = pack.chapters[chapter];
  const won = finishQuest(before, end, quest.reward);
  const learnt = [...new Set([...run.facts, ...(end.facts ?? []), `won:${quest.id}`])];
  // (as in the vale: the last blessing somebody gave)
  const given = learnt.filter((f) => f.startsWith('bless:')).at(-1)?.slice('bless:'.length) as BlessingId | undefined;
  const campaign: Campaign = {
    ...won,
    completed: [...new Set([...before.completed, quest.id])],
    pendingTrinket: pendingOffer(end) ?? before.pendingTrinket,
    // a peaceful walk brings no new wares, and what rests on the company stays
    ...(quest.peaceful ? { market: before.market, blessing: before.blessing } : {}),
  };
  if (given && BLESSING_IDS.includes(given)) campaign.blessing = given;
  // the scenes of the road are the game's own story
  delete campaign.road;
  delete campaign.roads;
  const next: ScenarioRun = {
    ...run,
    campaign,
    done: pack.chapters.slice(0, chapter + 1).map((c) => c.quest.id),
    facts: learnt.filter((f) => !f.startsWith('bless:')),
    tales: [...run.tales, { quest: quest.id, rounds: end.round, slain: end.monsters.filter((m) => !m.alive).length, fallen: end.heroes.filter((h) => !h.alive).length }],
  };
  return chapterOf(pack, next) < 0 ? { ...next, over: true } : next;
}
