// A quest at a table of several (src/table/room.ts) and the same quest in a game alone (useQuestPlay, questEnd,
// recordEnd) must come to the same: the state, the company's count, what is written down of it, and the book.
import { expect, it } from 'vitest';
import { playStory, sitDown, together, type Wire } from '../bot/botTable';
import { questById } from '../src/content/quests';
import { questGame } from '../src/engine/camp/quest';
import type { Campaign } from '../src/engine/campaign';
import { goldOf } from '../src/engine/play';
import { step } from '../src/engine/reducer';
import { newTally, tally } from '../src/engine/tally';
import type { GameState } from '../src/engine/types';
import { recordEnd } from '../src/game/record';
import { firstLine, telling, withLines, type LogLine } from '../src/ui/chronicle';
import { questEnd } from '../src/ui/screens/game/questEnd';
import { hostStep, newRoom, roomStep, type Clock } from '../src/table/room';
import { COLOURS, type Room, type Turn } from '../src/table/types';
import { memoryStorage } from './helpers';

const NOW = 1_000_000;
const SEED = 41;
const clock: Clock = { now: NOW, seed: () => SEED, pack: () => null };
const words = (lines: readonly LogLine[]) => lines.map(({ id: _, ...line }) => line);

/** The first quest of a land, played by two bots at a table: every turn of it. */
async function atTheTable(region: 'vale' | 'coast'): Promise<Turn[]> {
  let room: Room = newRoom('t', 'Test');
  const turns: Turn[] = [];
  const take = (r: { turns: Turn[]; error?: string }) => {
    turns.push(...r.turns);
    room = r.turns.at(-1)?.room ?? room;
    return r.error ?? null;
  };
  for (const i of [0, 1]) take(hostStep(room, { h: 'join', player: { id: `p${i}`, name: `Player ${i}`, colour: COLOURS[i] } }, clock));
  const wire: Wire = { room: () => room, send: async (by, order) => take(roomStep(room, by, order, clock)) };
  await sitDown(wire);
  await together(wire, 'p0', { o: 'begin', region, difficulty: 'standard' });
  await playStory(wire, 1, 1);
  return turns;
}

it.each(['vale', 'coast'] as const)('a quest of the %s comes to the same alone and at a table', async (region) => {
  memoryStorage();
  const turns = await atTheTable(region);
  const from = turns.findIndex((t) => t.news.n === 'setOut');
  const to = turns.findIndex((t) => t.news.n === 'over');
  expect(to).toBeGreaterThan(from);
  const first = turns[from].room;
  const last = turns[to - 1].room.quest!;
  const after = turns[to].room;

  // alone: the same company, the same seed, the same actions
  const before: Campaign = first.campaign!;
  const start: GameState = questGame(before, first.quest!.state.questId, SEED);
  expect(first.quest!.state).toEqual(start);
  const counted = newTally();
  let log: LogLine[] = [firstLine(start.questId)];
  let s = start;
  const act = (a: Parameters<typeof step>[1], told = true) => {
    const { round } = s;
    const r = step(s, a);
    expect(r.error).toBeUndefined();
    s = r.state;
    if (!told) return;
    tally(counted, r.events, s);
    const linesOf = telling(round, s);
    for (const e of r.events) log = withLines(log, linesOf(e));
  };
  for (const { news } of turns.slice(from + 1, to)) {
    if (news.n !== 'quest') continue;
    // (the table turns to the hero who acts by itself)
    if (!('hero' in news.a) && news.a.a !== 'pick' && news.a.a !== 'depart' && s.active !== news.hero) act({ a: 'select', hero: news.hero }, false);
    act(news.a);
  }
  expect(s).toEqual(last.state);
  expect(['won', 'lost']).toContain(s.phase);
  expect(counted).toEqual(last.tally);
  expect(words(log)).toEqual(words(last.log));

  const end = questEnd(s, goldOf(before.party), counted);
  expect(end.stats.gold).toBe(after.over!.gold);
  const { next, written } = recordEnd(before, s, { tally: counted, gold: end.stats.gold, now: NOW });
  expect(next).toEqual(after.campaign);
  expect(questById(s.questId).peaceful).toBeFalsy();
  expect(written!.book).toEqual(after.book);
});
