// The heroes nobody plays at a table of several: who they are, when they act, what they leave to the
// players, and whole quests beside them.
import { describe, expect, it } from 'vitest';
import { companionTurn } from '../bot/companion';
import { playDay, playDelve, playStory, together, type Wire } from '../bot/botTable';
import { kitFor } from '../bot/bot';
import { flaws, freeze } from '../bot/fuzz';
import { Companions } from '../server/companions';
import { questById } from '../src/content/quests';
import { chaptersOf } from '../src/content/world/regions';
import { REGION_IDS } from '../src/content/world/region';
import { dayOf } from '../src/engine/daily';
import { boardOfState, onBoard } from '../src/engine/queries';
import { createGame } from '../src/engine/state';
import { DX, DY, type HeroClass } from '../src/engine/types';
import { hostStep, newRoom, roomStep, stairs, type Clock } from '../src/table/room';
import { allSeated, COMPANION, companionsAct, companionsOf, heroesOf, keeperOf, LEND_AFTER, playerOf } from '../src/table/seats';
import { COLOURS, type HostOrder, type Order, type PlayerId, type Room, type RoomResult } from '../src/table/types';

const FIRST = chaptersOf({ region: 'vale' })[0].id;

/** A table in memory whose host plays the companions, as server/host.ts does. */
class Table implements Wire {
  now = 1_000_000;
  seeds = 0;
  room_: Room = freeze(newRoom('t', 'Test'));
  brain = new Companions();
  /** What the companions did, and what the rules refused them. */
  did: string[] = [];
  refused: string[] = [];
  constructor(players: number) {
    for (let i = 0; i < players; i++) this.host({ h: 'join', player: { id: `p${i}`, name: `Player ${i}`, colour: COLOURS[i] } });
  }
  room = () => this.room_;
  private clock = (): Clock => ({ now: this.now, seed: () => ++this.seeds, pack: () => null });
  private take({ turns, error }: RoomResult) {
    if (turns.length) this.room_ = freeze(turns.at(-1)!.room);
    return error ?? null;
  }
  give = (by: PlayerId, order: Order) => this.take(roomStep(this.room_, by, order, this.clock()));
  host = (order: HostOrder) => this.take(hostStep(this.room_, order, this.clock()));
  send = async (by: PlayerId, order: Order) => this.give(by, order);
  companions = async () => {
    for (let n = 0; companionsAct(this.room_); n++) {
      if (n > 300) throw new Error(`the companions never end: ${this.did.slice(-12).join(' ')}`);
      const next = this.brain.next(this.room_)!;
      const why = this.host({ h: 'companion', ...next });
      this.did.push(next.a.a);
      if (!why) continue;
      this.refused.push(`${JSON.stringify(next)}: ${why}`);
      this.brain.forget();
      expect(this.host({ h: 'companion', hero: next.hero, a: { a: 'end' } })).toBeNull();
    }
    if (this.room_.quest) expect(flaws(this.room_.quest.state)).toEqual([]);
  };
  async begun(region: (typeof REGION_IDS)[number] = 'vale') {
    expect(this.give('p0', { o: 'begin', region, difficulty: 'standard' })).toBeNull();
    return this;
  }
  async inQuest() {
    await this.begun();
    expect(await together(this, 'p0', { o: 'setOut', quest: FIRST })).toBeNull();
    return this;
  }
}

describe('who is a companion', () => {
  it('gives each player a hero as the quest begins, and leaves the others to the host', async () => {
    for (const n of [1, 2, 3, 4]) {
      const r = (await new Table(n).inQuest()).room();
      for (const p of r.players) expect(heroesOf(r, p.id)).toHaveLength(1);
      expect(companionsOf(r)).toHaveLength(4 - n);
    }
  });

  it('leaves what a player chose as it is: two heroes each, and no companion', async () => {
    const t = await new Table(2).begun();
    for (const [hero, to] of [['sellsword', 'p0'], ['ranger', 'p0'], ['runesmith', 'p1'], ['arcanist', 'p1']] as Array<[HeroClass, string]>) expect(t.give(to, { o: 'seat', hero, to })).toBeNull();
    expect(allSeated(t.room())).toEqual(t.room());
    expect(companionsOf(t.room())).toEqual([]);
  });

  it('is nobody’s to command in a quest, and the leader’s to look after at the camp', async () => {
    const t = await new Table(2).inQuest();
    const [hero] = companionsOf(t.room());
    for (const p of ['p0', 'p1']) expect(t.give(p, { o: 'act', hero, a: { a: 'roll' } })).toBe('lan.err.notYours');
    const [own] = heroesOf(t.room(), 'p1');
    expect(t.host({ h: 'companion', hero: own, a: { a: 'roll' } })).toBe('lan.err.notYours');
    const camp = await new Table(2).begun();
    expect(keeperOf(camp.room(), 'arcanist')).toBe('p0');
    expect(camp.give('p1', { o: 'camp', a: { t: 'heal', hero: 'arcanist' } })).toBe('lan.err.notYours');
  });

  it('can be taken over in the middle of a quest and let go again, but somebody has to play', async () => {
    const t = await new Table(2).inQuest();
    const [hero] = companionsOf(t.room());
    expect(t.give('p1', { o: 'seat', hero, to: 'p1' })).toBeNull();
    expect(playerOf(t.room(), hero)).toBe('p1');
    expect(t.give('p1', { o: 'seat', hero, to: null })).toBeNull();
    expect(playerOf(t.room(), hero)).toBe(COMPANION);
    const alone = await new Table(1).inQuest();
    expect(alone.give('p0', { o: 'seat', hero: heroesOf(alone.room(), 'p0')[0], to: null })).toBe('lan.err.last');
  });
});

describe('when they act', () => {
  it('waits for the players who are here, or goes ahead when sent', async () => {
    const t = await new Table(2).inQuest();
    expect(companionsAct(t.room())).toBe(false);
    expect(t.give('p1', { o: 'ahead' })).toBeNull();
    expect(companionsAct(t.room())).toBe(true);
    await t.companions();
    const { heroes, round } = t.room().quest!.state;
    expect(heroes.filter((h) => h.turn.done).map((h) => h.id)).toEqual(companionsOf(t.room()));
    expect(round).toBe(1);
    // the next round they wait again
    for (const p of ['p0', 'p1']) expect(t.give(p, { o: 'act', hero: heroesOf(t.room(), p)[0], a: { a: 'end' } })).toBeNull();
    expect(t.room().quest!.state.round).toBe(2);
    expect(companionsAct(t.room())).toBe(false);
  });

  it('plays for whoever has been gone a minute, until they are back', async () => {
    const t = await new Table(2).inQuest();
    const [hero] = heroesOf(t.room(), 'p1');
    t.host({ h: 'left', id: 'p1' });
    t.host({ h: 'tick' });
    expect(playerOf(t.room(), hero)).toBe('p1');
    t.now += LEND_AFTER;
    t.host({ h: 'tick' });
    expect(playerOf(t.room(), hero)).toBe(COMPANION);
    // (nor does the leader sell what is theirs)
    expect(keeperOf(t.room(), hero)).toBe('p1');
    // the leader may still take them on
    expect(t.give('p0', { o: 'seat', hero, to: 'p0' })).toBeNull();
    t.host({ h: 'tick' });
    expect(playerOf(t.room(), hero)).toBe('p0');
    t.host({ h: 'came', id: 'p1' });
    expect(playerOf(t.room(), hero)).toBe('p1');
  });

  it('gives everybody a minute to come back when the table is opened again', async () => {
    const t = await new Table(2).inQuest();
    t.host({ h: 'left', id: 'p0' });
    t.host({ h: 'left', id: 'p1' });
    t.now += 50 * LEND_AFTER;
    t.host({ h: 'tick' });
    expect(t.room().lent).toEqual({});
    t.host({ h: 'came', id: 'p0' });
    t.host({ h: 'tick' });
    expect(t.room().lent).toEqual({});
  });
});

describe('what they do', () => {
  it('leaves doors, chests and the quest’s own things to the players, and keeps close to them', async () => {
    const t = await new Table(2).begun();
    const asked: string[] = [];
    let far = 0;
    let rounds = 0;
    const send = t.host;
    t.host = (order) => {
      if (order.h === 'companion') {
        const { state } = t.room().quest!;
        if (state.heroes.some((h) => onBoard(h) && playerOf(t.room(), h.id) !== COMPANION)) {
          asked.push(order.a.a);
          if (order.a.a === 'interact') expect(state.heroes.map((h) => h.id)).toContain(order.a.id);
        }
        if (order.a.a === 'end') {
          rounds++;
          const me = state.heroes.find((h) => h.id === order.hero)!;
          const led = state.heroes.filter((h) => onBoard(h) && playerOf(t.room(), h.id) !== COMPANION);
          if (led.length && !led.some((p) => Math.abs(p.x - me.x) + Math.abs(p.y - me.y) <= 12)) far++;
        }
      }
      return send(order);
    };
    expect(await playStory(t, 3)).toBe(3);
    expect(asked.length).toBeGreaterThan(60);
    for (const a of ['door', 'bash', 'searchTreasure', 'searchTraps', 'travel', 'buy', 'sell', 'giveFind']) expect(asked).not.toContain(a);
    expect(asked).toEqual(expect.arrayContaining(['attack', 'move', 'cast']));
    expect(far / rounds).toBeLessThan(0.15);
    expect(t.refused).toEqual([]);
  });

  it('steps off the tile before a shut door, which a player needs to open it', () => {
    // (a chapter that begins in a room whose door only opens from one tile)
    const q = questById('stilltomb');
    const s = createGame(q, kitFor(q.order, 1), 1);
    const b = boardOfState(s);
    const at = s.doors.filter((d) => !d.open).flatMap((d) => [d.y * b.w + d.x, (d.y + DY[d.d]) * b.w + d.x + DX[d.d]]).find((i) => s.explored[i])!;
    const id: HeroClass = 'runesmith';
    const state = { ...s, active: id, heroes: s.heroes.map((h) => (h.id === id ? { ...h, x: at % b.w, y: Math.floor(at / b.w) } : h.x === at % b.w && h.y === Math.floor(at / b.w) ? { ...h, x: s.heroes.find((o) => o.id === id)!.x, y: s.heroes.find((o) => o.id === id)!.y } : h)) };
    const run = { state, events: [], actions: [] };
    companionTurn(run, new Set([id]));
    const me = run.state.heroes.find((h) => h.id === id)!;
    expect(me.y * b.w + me.x).not.toBe(at);
  });

  it('goes after the company when a fight is too far off to run into', () => {
    // (as found on real phones: the company with the bell-ringer, the companion a graveyard away)
    const q = questById('bellfield');
    const s = createGame(q, kitFor(q.order, 1), 1);
    const at: Record<HeroClass, [number, number]> = { sellsword: [21, 4], runesmith: [21, 3], ranger: [20, 4], arcanist: [8, 12] };
    const open = new Set(['d2', 'd3', 'd6', 'd7', 'd9', 'd10']);
    const state = {
      ...s,
      active: 'arcanist' as const,
      explored: s.explored.map(() => 1),
      doors: s.doors.map((d) => (open.has(d.id) ? { ...d, open: true } : d)),
      heroes: s.heroes.map((h) => ({ ...h, x: at[h.id][0], y: at[h.id][1] })),
      monsters: s.monsters.slice(0, 1).map((m) => ({ ...m, x: 20, y: 3, aware: true })),
    };
    const run = { state, events: [], actions: [] };
    companionTurn(run, new Set<HeroClass>(['arcanist']));
    expect(run.state.heroes.find((h) => h.id === 'arcanist')!.x).toBeGreaterThan(10);
  });

  it('does nothing for a hero who is not a companion', async () => {
    const t = await new Table(2).inQuest();
    const { state } = t.room().quest!;
    const theirs = new Set(companionsOf(t.room()));
    const [id] = theirs;
    const run = { state: { ...state, active: id }, events: [], actions: [] };
    companionTurn(run, theirs);
    expect(run.state.active).not.toBe(id);
    for (const h of run.state.heroes) if (!theirs.has(h.id)) expect(h).toEqual(state.heroes.find((o) => o.id === h.id));
  });

  it('sees the first chapters of every land through beside two players, a delve and today’s vault', async () => {
    for (const region of REGION_IDS) {
      const t = await new Table(2).begun(region);
      expect(await playStory(t, 2), region).toBe(2);
      expect(t.refused, region).toEqual([]);
    }
    const t = await new Table(2).begun();
    await playStory(t, 2);
    expect(await playDelve(t, 'delve-long-2-0-7', (r) => stairs(r)?.quest ?? null)).toBeGreaterThan(0);
    await playDay(t, dayOf(new Date(t.now)));
    expect(t.room().quest).toBeNull();
    expect(t.refused).toEqual([]);
  });
});
