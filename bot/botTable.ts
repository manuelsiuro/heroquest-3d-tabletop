// Several players who are bots, around one table (src/table/): they fight, trade and vote through orders
// only, as devices do. What carries the orders is left to the caller: the rules themselves
// (tests/table.test.ts) or a host behind real sockets (tests/host.test.ts).

import { parseWorldId } from '../src/content/world/ids';
import { chaptersOf } from '../src/content/world/regions';
import { campDepth } from '../src/engine/campaign';
import { worldOf } from '../src/engine/journey';
import type { Action, GameState, HeroClass } from '../src/engine/types';
import { heroesOf, playerOf } from '../src/table/seats';
import type { Order, PlayerId, Room } from '../src/table/types';
import { heroTurn } from './bot';
import { betweenQuests, noLog } from './botCamp';
import type { BotRun } from './run';

/** The way to a table: how it stands, and an order to it (refused: why). */
export interface Wire {
  room(): Room;
  send(by: PlayerId, order: Order): Promise<string | null>;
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
export async function playOut(w: Wire, maxRounds = 60): Promise<void> {
  const run: BotRun = { state: w.room().quest!.state, events: [], actions: [] };
  for (let turns = 0; w.room().quest; turns++) {
    const from = w.room().quest!.state;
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

async function must(w: Wire, by: PlayerId, order: Order) {
  const why = await together(w, by, order);
  if (why) throw new Error(`${by}: ${JSON.stringify(order)} is refused: ${why}`);
}

/** Between two quests, as a careful company does. */
export async function campOut(w: Wire): Promise<void> {
  const { pendingTrinket } = w.room().campaign!;
  if (pendingTrinket) await must(w, playerOf(w.room(), pendingTrinket.hero), { o: 'camp', a: { t: 'trinket', hero: pendingTrinket.hero, pick: pendingTrinket.options[0] } });
  const log = { ...noLog(), did: [] };
  betweenQuests(w.room().campaign!, log, campDepth(w.room().campaign!));
  for (const a of log.did as NonNullable<ReturnType<typeof noLog>['did']>) await must(w, 'hero' in a ? playerOf(w.room(), a.hero) : w.room().here[0], { o: 'camp', a });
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

/** A sitting for tests: the four heroes shared out between those who play. */
export async function sitDown(w: Wire): Promise<void> {
  const { players, seats } = w.room();
  for (const [i, hero] of (Object.keys(seats) as HeroClass[]).entries()) await must(w, players[i % players.length].id, { o: 'seat', hero, to: players[i % players.length].id });
}

/** Whether everybody has somebody to play. */
export const allPlay = (r: Room): boolean => r.players.every((p) => heroesOf(r, p.id).length > 0);

/** Whether the company is on the road, with somebody or something in its way. */
export const held = (r: Room): boolean => Boolean(r.campaign && (worldOf(r.campaign).ambush || worldOf(r.campaign).meeting || (r.quest && parseWorldId(r.quest.state.questId)?.wild)));
