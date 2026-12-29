// What a table plays: the story of a land, with its Deep Vaults; a scenario beside it, with a company of
// its own; or today's vault, whose company is the day's. Only the first is the players' own company.

import { dailyOf, dayOf } from '../engine/daily';
import { newCampaign, type Campaign } from '../engine/campaign';
import { faultsOf } from '../scenario/customScenarios';
import type { ScenarioPack } from '../scenario/pack';
import { chapterOf, isCampaign, pastOf } from '../scenario/run';
import type { PackNote, Room } from './types';

type Playing = Pick<Room, 'campaign' | 'pack' | 'run' | 'at'>;

/** The company the table is with now, between two quests. */
export const companyOf = (r: Playing): Campaign | null => (r.at === 'tale' ? r.run!.campaign : r.campaign);

/** The company as it set out on the quest under way. */
export const companyOut = (r: Playing & { quest: { day?: string } | null }): Campaign => (r.quest?.day ? { ...newCampaign(), party: dailyOf(r.quest.day).party } : companyOf(r)!);

/** The chapter the table's scenario stands before (-1: none is left, or there is no scenario). */
export const chapterNow = (r: Pick<Playing, 'pack' | 'run'>): number => (r.pack && r.run ? chapterOf(r.pack, r.run) : -1);

/** Whether a scenario was put aside, to be gone on with. */
export const talePaused = (r: Playing): boolean => r.at === 'land' && r.run !== null && !r.run.over;

const HALF_DAY = 12 * 3600_000;
/** Whether a day's vault may be played now: whoever looks at midnight plays the one they are looking at. */
export const isToday = (day: string, now: number): boolean => [now - HALF_DAY, now, now + HALF_DAY].some((at) => dayOf(new Date(at)) === day);

/** What the devices are told of a scenario before it is played. */
export const noteOf = (pack: ScenarioPack): PackNote => {
  const [first] = pack.chapters;
  const several = isCampaign(pack);
  return {
    id: pack.id,
    title: pack.title,
    author: pack.author,
    about: [several ? pack.description : first.i18n.brief, pack.description].find((x) => x.en || x.fr) ?? pack.title,
    chapters: pack.chapters.length,
    foes: pack.chapters.reduce((n, c) => n + c.quest.monsters.length, 0),
    past: pastOf(pack),
    ...(faultsOf(pack).length ? { faulty: true as const } : {}),
  };
};
