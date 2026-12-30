// Several players who are bots, around one table (src/table/): they fight, trade and vote through orders
// only, as devices do. What carries the orders is left to the caller: the rules themselves
// (tests/table.test.ts) or a host behind real sockets (tests/host.test.ts).

import { chaptersOf } from '../src/content/world/regions';
import type { CampAction } from '../src/engine/camp/actions';
import { campDepth } from '../src/engine/campaign';
import { onBoard } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import type { Action, GameState, HeroClass } from '../src/engine/types';
import { chapterNow, companyOf } from '../src/table/plays';
import { COMPANION, companionsAct, companionsOf, heroesOf, keeperOf, playerOf } from '../src/table/seats';
import type { Order, PlayerId, Room } from '../src/table/types';
import { heroTurn } from './turn';
import { betweenQuests, noLog } from './botCamp';
import type { BotRun } from './run';

/** The way to a table: how it stands, and an order to it (refused: why). */
export interface Wire {
  room(): Room;
  send(by: PlayerId, order: Order): Promise<string | null>;
  /** Has the companions do what they can now, where no host does it. */
  companions?(): Promise<void>;
}

/** An order is given, and whoever has not answered the question it opens is for it. */
export async function together(w: Wire, by: PlayerId, order: Order): Promise<string | null> {
  const no = await w.send(by, order);
  if (no) return no;
  for (const p of w.room().here) {
    const { vote } = w.room();
    if (!vote) break;
    if (p in vote.picks) continue;
    const why = await w.send(p, { o: 'pick', option: vote.picks[by] ?? 0 });
    if (why) return why;
  }
  return null;
}

const heroOf = (s: GameState, a: Action): HeroClass => (a.a === 'pick' ? s.offer!.hero : 'hero' in a ? a.hero : s.active);

/** Plays the quest under way to its end, or gives it up after so many rounds. */
async function playOut(w: Wire, maxRounds = 60): Promise<void> {
  // (beside companions a bot sees to nobody's gear)
  const run: BotRun = { plain: companionsOf(w.room()).length > 0, state: w.room().quest!.state, events: [], actions: [] };
  for (let turns = 0; w.room().quest; turns++) {
    if (companionsAct(w.room())) {
      // (a real host plays them by itself: its lines need a moment to say so)
      await (w.companions?.() ?? new Promise((ok) => setTimeout(ok, 5)));
      continue;
    }
    const found = w.room().quest!.state;
    const next = found.heroes.find((h) => onBoard(h) && !h.turn.done && playerOf(w.room(), h.id) !== COMPANION);
    const from = next && found.active !== next.id ? step(found, { a: 'select', hero: next.id }).state : found;
    if (from.round > maxRounds || turns > 5000) {
      await must(w, w.room().here[0], { o: 'abandon' });
      return;
    }
    // the turn is thought out on a copy (the dice are the state's own), then played at the table
    Object.assign(run, { state: from, actions: [], events: [] });
    heroTurn(run);
    for (const a of run.actions) {
      if (a.a === 'select') continue;
      const { state } = w.room().quest!;
      const hero = heroOf(state, a);
      await must(w, playerOf(w.room(), hero), { o: 'act', hero, a });
    }
  }
}

async function must(w: Wire, by: PlayerId | null, order: Order) {
  if (!by) throw new Error(`nobody to say ${JSON.stringify(order)}`);
  const why = await together(w, by, order);
  if (why) throw new Error(`${by}: ${JSON.stringify(order)} is refused: ${why}`);
}

/** Between two quests, as a careful company does. */
async function campOut(w: Wire): Promise<void> {
  const { pendingTrinket } = companyOf(w.room())!;
  if (pendingTrinket) await must(w, keeperOf(w.room(), pendingTrinket.hero), { o: 'camp', a: { t: 'trinket', hero: pendingTrinket.hero, pick: pendingTrinket.options[0] } });
  const log = { ...noLog(), did: [] as CampAction[] };
  const company = companyOf(w.room())!;
  betweenQuests(company, log, campDepth(company));
  for (const a of log.did) await must(w, 'hero' in a ? keeperOf(w.room(), a.hero) : w.room().here[0], { o: 'camp', a });
}

/** Plays the story from where it is, `quests` chapters at most; gives back how many were won. */
export async function playStory(w: Wire, quests = Infinity, tries = 12): Promise<number> {
  let won = 0;
  for (const q of chaptersOf(w.room().campaign!)) {
    if (w.room().campaign!.completed.includes(q.id)) continue;
    if (won >= quests) break;
    for (let k = 0; !w.room().campaign!.completed.includes(q.id); k++) {
      if (k >= tries) return won;
      // (everybody opens a quest in turn)
      await must(w, w.room().here[k % w.room().here.length], { o: 'setOut', quest: q.id });
      await playOut(w);
      await campOut(w);
    }
    won++;
  }
  return won;
}

/** Plays today's vault once. */
export async function playDay(w: Wire, day: string): Promise<void> {
  await must(w, w.room().here[0], { o: 'daily', day });
  await playOut(w);
}

/** Goes down a delve from its first floor, trying each floor again a few times; gives back how many floors were won. */
export async function playDelve(w: Wire, first: string, next: (r: Room) => string | null, tries = 6): Promise<number> {
  let won = 0;
  for (let floor: string | null = first, k = 0; floor && k < tries; ) {
    await must(w, w.room().here[k % w.room().here.length], { o: 'setOut', quest: floor });
    await playOut(w);
    // (given up: there is no way back to that floor)
    if (!w.room().over) break;
    if (w.room().over?.won) {
      won++;
      k = 0;
      floor = next(w.room());
    } else k++;
    await campOut(w);
  }
  return won;
}

/** Plays a scenario to its end, or until a chapter was lost too often; gives back whether its last chapter was reached. */
export async function playTale(w: Wire, pack: string, tries = 12): Promise<boolean> {
  await must(w, w.room().here[0], { o: 'tale', pack });
  for (let k = 0; k < tries && !w.room().run!.over; k++) {
    if (!w.room().quest) await must(w, w.room().here[k % w.room().here.length], { o: 'chapter' });
    const before = chapterNow(w.room());
    await playOut(w);
    if (w.room().run!.over) return true;
    if (chapterNow(w.room()) !== before) k = 0;
    await campOut(w);
  }
  return Boolean(w.room().run!.over);
}

/** A sitting for tests: the four heroes shared out between those who play. */
export async function sitDown(w: Wire): Promise<void> {
  const { players, seats } = w.room();
  for (const [i, hero] of (Object.keys(seats) as HeroClass[]).entries()) await must(w, players[i % players.length].id, { o: 'seat', hero, to: players[i % players.length].id });
}

/** Whether everybody has somebody to play. */
export const allPlay = (r: Room): boolean => r.players.every((p) => heroesOf(r, p.id).length > 0);
