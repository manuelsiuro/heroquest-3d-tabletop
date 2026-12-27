// The bot (tests/bot.ts) plays a pack's chapters as one campaign, with one kept company that trades between them
// as scripts/campaignRun.ts has it do in the game's own. One campaign at a time: ./campaignRunner.ts plays many
// off the main thread, and adds them up.

import { questDepth } from '../../src/content/depth';
import { finishQuest, newCampaign, pendingOffer, type Campaign } from '../../src/engine/campaign';
import { createGame } from '../../src/engine/state';
import type { MonsterType, PartyHero } from '../../src/engine/types';
import { kitFor, playQuest } from '../../tests/bot';
import { betweenQuests, findsOf, noLog } from '../../tests/botCamp';
import { nextChapter } from '../core/campaign';
import { wonFact } from '../core/conditions';
import { factsSaid } from '../core/facts';
import { mapSize } from '../core/grid';
import type { PartyPreset, ScenarioChapter, ScenarioPack } from '../core/types';
import { registerEditorQuest } from './questRegistry';
import { addTrace, byRoom, noTrace, traceGame, type Trace } from './trace';

export interface CampaignOptions {
  /** What the company sets out with; `chapter`: what suits the first chapter's level. */
  preset: PartyPreset;
  /** The answers given in conversations, by the facts they add: the bot does not talk. */
  said: string[];
  /** Tries at one chapter before the campaign is given up. */
  tries: number;
  maxRounds: number;
  /** Stops as the company comes to this chapter, or past it. */
  until?: number;
}

export interface ChapterRun {
  chapter: number;
  tries: number;
  won: boolean;
  /** Of the first try, the others being the same company once more. */
  first: { won: boolean; deaths: number; rounds: number };
  /** The company as it set out. */
  company: Campaign;
  trace: Trace;
}

export interface CampaignRun {
  seed: number;
  chapters: ChapterRun[];
  /** The chapter where it was given up, or null. */
  lostAt: number | null;
  /** The company at the end. */
  company: Campaign;
  /** What it remembers, and the chapters played or passed over (quest ids). */
  facts: string[];
  done: string[];
}

const order = { fresh: 0, mid: 4, veteran: 9 };

/** The company of a preset as it sets out on a pack; another one for each seed. */
export function startingCompany(pack: ScenarioPack, preset: PartyPreset, seed: number): Campaign {
  const level = preset === 'chapter' ? (pack.chapters[0]?.quest.order ?? 0) : order[preset];
  // `started` makes the luck of the camp and the road
  const c: Campaign = { ...newCampaign(), started: seed * 1000 };
  return level ? { ...c, party: kitFor(level, seed) } : c;
}

/** The answers a chapter's people may be given, among those asked for. */
const answersIn = (c: ScenarioChapter, said: readonly string[]) => factsSaid(c.quest).filter((f) => said.includes(f));

/** After a chapter is won: its rewards, its facts and, if there is one, the camp (stocked for the chapter to come). */
export function afterWin(c: Campaign, end: Parameters<typeof finishQuest>[1], reward: number, camp: { depth: number } | null): Campaign {
  const next = finishQuest(c, end, reward, pendingOffer(end)?.options[0]);
  return camp ? betweenQuests(next, noLog(), camp.depth) : next;
}

/** The chapter whose turn comes, those passed over on the way added to `done`; -1 at the end. */
export function comeTo(pack: ScenarioPack, done: string[], facts: readonly string[]): number {
  const i = nextChapter(pack, done, facts);
  for (const c of pack.chapters.slice(0, i < 0 ? undefined : i)) if (!done.includes(c.quest.id)) done.push(c.quest.id);
  return i;
}

export function playCampaign(pack: ScenarioPack, o: CampaignOptions, seed: number): CampaignRun {
  let company = startingCompany(pack, o.preset, seed);
  const chapters: ChapterRun[] = [];
  const facts: string[] = [];
  const done: string[] = [];
  let lostAt: number | null = null;
  for (;;) {
    const passed = done.slice();
    const i = comeTo(pack, passed, facts);
    if (i < 0 || (o.until !== undefined && i >= o.until)) break;
    done.splice(0, done.length, ...passed);
    const run = playChapter(pack.chapters[i], i, company, o, seed);
    chapters.push(run.chapter);
    if (!run.end) {
      lostAt = i;
      break;
    }
    const q = pack.chapters[i].quest;
    done.push(q.id);
    facts.push(wonFact(q.id), ...answersIn(pack.chapters[i], o.said));
    const next = nextChapter(pack, done, facts);
    company = afterWin(company, run.end, q.reward, next >= 0 && pack.campaign?.camp !== false ? { depth: questDepth(pack.chapters[next].quest) } : null);
  }
  return { seed, chapters, lostAt, company, facts, done };
}

function playChapter(c: ScenarioChapter, chapter: number, company: Campaign, o: CampaignOptions, seed: number) {
  const trace = noTrace();
  const { w } = mapSize(c.quest);
  const out: ChapterRun = { chapter, tries: 0, won: false, first: { won: false, deaths: 0, rounds: 0 }, company, trace };
  const reg = registerEditorQuest(c);
  try {
    while (out.tries < o.tries) {
      out.tries++;
      const dice = seed * 100 + out.tries;
      const run = playQuest(reg.questId, company.party, dice, o.maxRounds, company.blessing);
      addTrace(trace, traceGame(createGame(reg.quest, company.party, dice, { blessing: company.blessing }), run.events, w));
      const won = run.state.phase === 'won';
      if (out.tries === 1) out.first = { won, deaths: run.state.heroes.filter((h) => !h.alive).length, rounds: run.state.round };
      if (won) {
        out.won = true;
        return { chapter: out, end: run.state };
      }
    }
  } finally {
    reg.dispose();
  }
  return { chapter: out, end: null };
}

// ---------------------------------------------------------------- many campaigns together

export interface ChapterReport {
  /** Campaigns that came to it, and that ended there. */
  reached: number;
  lost: number;
  /** Campaigns that went by without playing it, its condition not holding. */
  passed: number;
  /** Of the first tries: won, heroes fallen, rounds. */
  winRate: number;
  deaths: number;
  rounds: number;
  /** Tries it takes. */
  tries: number;
  /** What the company holds as it sets out. */
  gold: number;
  finds: number;
  /** All the tries together, and how many there were. */
  trace: Trace;
  games: number;
  /** Body lost in a try, and the rooms and foes that cost the most of it. */
  body: number;
  rooms: Array<{ room: string; share: number }>;
  foes: Array<{ type: MonsterType; share: number }>;
}

export interface CampaignReport {
  options: CampaignOptions;
  runs: number;
  /** The share of campaigns won to the end. */
  finished: number;
  chapters: ChapterReport[];
  /** What the company holds at the end of a campaign won. */
  end: { gold: number; finds: number } | null;
  /** The pack it was played on. */
  pack: ScenarioPack;
}

const goldOf = (p: readonly PartyHero[]) => p.reduce((n, h) => n + h.gold, 0);
const mean = <T>(list: readonly T[], of: (x: T) => number) => (list.length ? list.reduce((n, x) => n + of(x), 0) / list.length : 0);
const held = (list: readonly Campaign[]) => ({ gold: mean(list, (c) => goldOf(c.party)), finds: mean(list, (c) => findsOf(c.party).all.length) });

export function campaignReport(pack: ScenarioPack, options: CampaignOptions, runs: readonly CampaignRun[]): CampaignReport {
  const won = runs.filter((r) => r.lostAt === null);
  return {
    options,
    pack,
    runs: runs.length,
    finished: runs.length ? won.length / runs.length : 0,
    end: won.length ? held(won.map((r) => r.company)) : null,
    chapters: pack.chapters.map((c, i): ChapterReport => {
      const here = runs.flatMap((r) => r.chapters.filter((x) => x.chapter === i));
      const trace = noTrace();
      for (const r of here) addTrace(trace, r.trace);
      const games = here.reduce((n, r) => n + r.tries, 0);
      const rooms = byRoom(c.quest.map, mapSize(c.quest).w, trace.body);
      const body = rooms.reduce((n, r) => n + r.n, 0);
      const share = (n: number) => (body ? n / body : 0);
      return {
        reached: here.length,
        lost: runs.filter((r) => r.lostAt === i).length,
        passed: runs.filter((r) => (r.lostAt === null || r.lostAt > i) && !r.chapters.some((x) => x.chapter === i)).length,
        winRate: mean(here, (r) => Number(r.first.won)),
        deaths: mean(here, (r) => r.first.deaths),
        rounds: mean(here, (r) => r.first.rounds),
        tries: mean(here, (r) => r.tries),
        ...held(here.map((r) => r.company)),
        trace,
        games,
        body: games ? body / games : 0,
        rooms: rooms.map((r) => ({ room: r.room, share: share(r.n) })),
        foes: Object.entries(trace.foes)
          .map(([type, n]) => ({ type: type as MonsterType, share: share(n) }))
          .sort((a, b) => b.share - a.share),
      };
    }),
  };
}

export interface Tuning {
  verdict: 'hard' | 'fair' | 'easy' | 'few';
  /** The level that would bring it nearer, when a level more or less changes something. */
  level?: number;
  advice: string;
}

const TUNE = { few: 5, hard: 0.6, easy: 0.97, deaths: 0.15, room: 0.25, top: 9 };

/** What to change in a chapter that is won too rarely, or too surely. */
export function tune(c: ScenarioChapter, r: ChapterReport, roomName: (room: string) => string, foeName: (type: MonsterType) => string): Tuning {
  const q = c.quest;
  if (r.reached < TUNE.few) return { verdict: 'few', advice: r.reached ? 'Too few companies played it to judge it.' : r.passed ? 'Always passed over: its condition never held with these answers.' : 'No company came this far.' };
  // only a quest that draws from habitats hardens its foes with its level (engine/casting.ts)
  const levels = Boolean(q.habitats?.length) || q.world;
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  if (r.winRate < TUNE.hard) {
    const costly = r.rooms.filter((x, i) => i === 0 || x.share >= TUNE.room).slice(0, 2);
    const worst = r.foes[0];
    const where = costly.map((x) => `${roomName(x.room)} (${pct(x.share)})`).join(' and ');
    const parts = [
      where && `Most Body is lost in ${where}`,
      worst && worst.share >= TUNE.room && `the ${foeName(worst.type)} alone takes ${pct(worst.share)} of it`,
    ].filter(Boolean);
    const cure = levels && q.order > 0 ? `thin those rooms out, or lower its level to ${q.order - 1}` : 'thin those rooms out, or put a draught or a shrine before them';
    return { verdict: 'hard', ...(levels && q.order > 0 && { level: q.order - 1 }), advice: `${parts.length ? `${parts.join('; ')}: ` : 'To make it fairer, '}${cure}.` };
  }
  if (r.winRate >= TUNE.easy && r.deaths < TUNE.deaths) {
    const up = levels && q.order < TUNE.top;
    return { verdict: 'easy', ...(up && { level: q.order + 1 }), advice: `Hardly anyone falls: ${up ? `raise its level to ${q.order + 1}, or ` : ''}add foes to its quietest rooms.${q.order ? '' : ' Fine for a first chapter.'}` };
  }
  return { verdict: 'fair', advice: r.rooms[0] ? `Fair. It costs the most Body in ${roomName(r.rooms[0].room)} (${pct(r.rooms[0].share)}).` : 'Fair.' };
}

/** Whether two states of a pack play the same: what was measured on one holds for the other. */
export const playsTheSame = (a: ScenarioPack, b: ScenarioPack): boolean =>
  a.chapters.length === b.chapters.length && a.campaign?.camp === b.campaign?.camp && a.chapters.every((c, i) => c.quest === b.chapters[i].quest && c.when === b.chapters[i].when);
