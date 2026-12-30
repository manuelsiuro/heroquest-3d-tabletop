// A table of several players (src/table/): whose hands each hero is in, what the company decides
// together, who comes and goes, and whole quests played by bots who only have orders to give.
import { describe, expect, it } from 'vitest';
import { allPlay, playDay, playDelve, playStory, playTale, sitDown, together, type Wire } from '../bot/botTable';
import { badValue, flaws, freeze, pick, randomAction, unlike } from '../bot/fuzz';
import { randomCampAction } from '../bot/randomCamp';
import { VALUABLE_GOLD } from '../src/content/chests';
import type { PlaceId } from '../src/content/world/places';
import { REGION_IDS } from '../src/content/world/region';
import { chaptersOf, regionIn } from '../src/content/world/regions';
import { companyGets } from '../src/engine/campaign';
import { questHere, returnBoard, worldOf } from '../src/engine/journey';
import { wayTo } from '../src/engine/vale';
import { dayOf } from '../src/engine/daily';
import { DIFFICULTIES, HERO_ORDER, type HeroClass, type ValuableId } from '../src/engine/types';
import { rng } from '../src/lib/math';
import { getBundledScenarios } from '../src/scenario/bundled';
import { checkOrder } from '../src/table/orders';
import { patchOf, readMessage, shown } from '../src/table/protocol';
import { hostStep, newRoom, roomStep, stairs, type Clock } from '../src/table/room';
import { headOf, keeperOf, LEND_AFTER, playerOf } from '../src/table/seats';
import { WRONG } from '../src/table/shape';
import { COLOURS, PHRASES, type HostOrder, type Order, type Player, type PlayerId, type Room, type RoomResult } from '../src/table/types';
import { FOLLOW, LONG, PATIENCE } from '../src/table/votes';

const VALUABLES = Object.keys(VALUABLE_GOLD) as ValuableId[];
/** The first chapter of the vale. */
const FIRST = chaptersOf({ region: 'vale' })[0].id;

const who = (i: number): Player => ({ id: `p${i}`, name: `Player ${i}`, colour: COLOURS[i] });

/** A table in memory, with a clock that is wound by hand. */
class Table implements Wire {
  now = 1_000_000;
  seeds = 0;
  room_: Room;
  clock: Clock = { now: 0, seed: () => ++this.seeds, pack: (id) => PACKS.find((p) => p.id === id) ?? null };
  constructor(players = 2) {
    this.room_ = freeze(newRoom('t', 'Test'));
    for (let i = 0; i < players; i++) this.host({ h: 'join', player: who(i) });
  }
  room = () => this.room_;
  private take({ turns, error }: RoomResult) {
    if (turns.length) this.room_ = freeze(turns.at(-1)!.room);
    return error ?? null;
  }
  try(by: PlayerId, order: Order, id?: string) {
    // (as it would come through the network)
    const read = checkOrder(JSON.parse(JSON.stringify(order)));
    // (a random one may ask for what no message can say)
    if (read === WRONG) return { turns: [], error: 'unread' };
    expect(read, JSON.stringify(order)).toEqual(order);
    return roomStep(this.room_, by, read as Order, { ...this.clock, now: this.now }, id);
  }
  give(by: PlayerId, order: Order, id?: string) {
    return this.take(this.try(by, order, id));
  }
  host(order: HostOrder) {
    return this.take(hostStep(this.room_, order, { ...this.clock, now: this.now }));
  }
  send = async (by: PlayerId, order: Order) => this.give(by, order);
  /** Seated, with a company. */
  async begun(region: (typeof REGION_IDS)[number] = 'vale') {
    await sitDown(this);
    expect(this.give('p0', { o: 'begin', region, difficulty: 'standard' })).toBeNull();
    return this;
  }
  /** In the land's first quest. */
  async inQuest() {
    await this.begun();
    expect(await together(this, 'p0', { o: 'setOut', quest: FIRST })).toBeNull();
    expect(this.room_.quest?.state.questId).toBe(FIRST);
    return this;
  }
}

/** A bundled scenario of one chapter, and two of them as one campaign, with a camp between. */
const [ONE] = getBundledScenarios();
const BOTH = { ...ONE, id: 'both', chapters: getBundledScenarios().slice(0, 2).map((p) => p.chapters[0]), campaign: { camp: true, prologue: { en: 'Once.', fr: '' }, epilogue: { en: 'The end.', fr: '' } } };
const PACKS = [ONE, BOTH];

const mine = (r: Room, id: PlayerId) => HERO_ORDER.filter((h) => playerOf(r, h) === id);

describe('seats', () => {
  it('shares the four heroes out, and leaves nobody without one', async () => {
    for (const n of [2, 3, 4]) {
      const t = await new Table(n).begun();
      expect(allPlay(t.room())).toBe(true);
      expect(HERO_ORDER.every((h) => t.room().seats[h])).toBe(true);
    }
  });

  it('lends the heroes of whoever has been gone a minute, and gives them back', async () => {
    const t = await new Table(3).begun();
    const [hero] = mine(t.room(), 'p1');
    expect(t.give('p0', { o: 'seat', hero, to: 'p2' })).toBe('lan.err.here');
    t.host({ h: 'left', id: 'p1' });
    expect(t.give('p0', { o: 'seat', hero, to: 'p2' })).toBe('lan.err.wait');
    t.now += LEND_AFTER;
    expect(t.give('p2', { o: 'seat', hero, to: 'p2' })).toBe('lan.err.taken');
    expect(t.give('p0', { o: 'seat', hero, to: 'p2' })).toBeNull();
    expect(playerOf(t.room(), hero)).toBe('p2');
    expect(t.room().seats[hero]).toBe('p1');
    t.host({ h: 'came', id: 'p1' });
    expect(playerOf(t.room(), hero)).toBe('p1');
  });

  it('has somebody to break ties while the leader is away, and frees the heroes of who will not be back', async () => {
    const t = await new Table(3).begun();
    t.host({ h: 'left', id: 'p0' });
    expect(headOf(t.room())).toBe('p1');
    const theirs = mine(t.room(), 'p0');
    expect(t.give('p2', { o: 'drop', id: 'p0' })).toBe('lan.err.leader');
    expect(t.give('p1', { o: 'drop', id: 'p2' })).toBe('lan.err.here');
    expect(t.give('p1', { o: 'drop', id: 'p0' })).toBeNull();
    expect(t.room().leader).toBe('p1');
    for (const h of theirs) expect(t.room().seats[h]).toBeNull();
    expect(t.give('p2', { o: 'seat', hero: theirs[0], to: 'p2' })).toBeNull();
  });
});

describe('the door', () => {
  it('lets four players in, the first of them the leader', () => {
    const t = new Table(4);
    expect(t.room().leader).toBe('p0');
    expect(t.host({ h: 'join', player: who(4) })).toBe('lan.err.full');
    expect(t.host({ h: 'join', player: { ...who(1), name: 'Another name' } })).toBeNull();
    expect(t.room().players.map((p) => p.name)).toEqual(['Player 0', 'Another name', 'Player 2', 'Player 3']);
  });
});

describe('whose hands a hero is in', () => {
  it('lets nobody act, spend or look for the hero of another', async () => {
    const t = await new Table(2).begun();
    const [a] = mine(t.room(), 'p0');
    const [b] = mine(t.room(), 'p1');
    expect(t.give('p1', { o: 'camp', a: { t: 'giveGold', hero: a, to: b, n: 1 } })).toBe('lan.err.notYours');
    expect(t.give('p1', { o: 'camp', a: { t: 'sellValuables', hero: a, trader: 'jeweller' } })).toBe('lan.err.notYours');
    await together(t, 'p0', { o: 'setOut', quest: FIRST });
    expect(t.give('p1', { o: 'act', hero: a, a: { a: 'roll' } })).toBe('lan.err.notYours');
    expect(t.give('p1', { o: 'act', hero: b, a: { a: 'giveFind', hero: a, to: b, find: 'whetstone' as never } })).toBeTruthy();
    expect(t.give('p1', { o: 'look', hero: a, ids: [] })).toBe('lan.err.notYours');
    expect(t.give('nobody', { o: 'act', hero: a, a: { a: 'roll' } })).toBe('lan.err.stranger');
    // each their own, in any order
    expect(t.give('p1', { o: 'act', hero: b, a: { a: 'roll' } })).toBeNull();
    expect(t.give('p0', { o: 'act', hero: a, a: { a: 'roll' } })).toBeNull();
    const of = (h: HeroClass) => t.room().quest!.state.heroes.find((x) => x.id === h)!;
    expect([of(a).turn.rolled, of(b).turn.rolled].every((n) => n !== null)).toBe(true);
  });

  it('takes back a walk until somebody does something else', async () => {
    const t = await new Table(2).inQuest();
    const [a] = mine(t.room(), 'p0');
    const [b] = mine(t.room(), 'p1');
    t.give('p0', { o: 'act', hero: a, a: { a: 'roll' } });
    const before = t.room().quest!.state;
    const step = () => {
      for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) if (!t.give('p0', { o: 'act', hero: a, a: { a: 'move', x, y } })) return;
    };
    step();
    expect(t.room().quest!.undo?.by).toBe('p0');
    expect(t.give('p1', { o: 'undo' })).toBe('lan.err.noUndo');
    expect(t.give('p0', { o: 'undo' })).toBeNull();
    expect(unlike(t.room().quest!.state, before)).toBeNull();
    step();
    t.give('p1', { o: 'act', hero: b, a: { a: 'roll' } });
    expect(t.give('p0', { o: 'undo' })).toBe('lan.err.noUndo');
  });

  it('plays an order sent twice once', async () => {
    const t = await new Table(2).inQuest();
    const [a] = mine(t.room(), 'p0');
    const end: Order = { o: 'act', hero: a, a: { a: 'end' } };
    expect(t.give('p0', end, 'x1')).toBeNull();
    const { rev } = t.room();
    expect(t.give('p0', end, 'x1')).toBeNull();
    expect(t.room().rev).toBe(rev);
    expect(t.give('p0', end, 'x2')).toBeTruthy();
  });
});

describe('what the company decides together', () => {
  const out: Order = { o: 'setOut', quest: FIRST };

  it('goes with the most, and with the leader of two halves', async () => {
    const t = await new Table(3).begun();
    t.give('p2', out);
    expect(t.room().quest).toBeNull();
    t.give('p1', { o: 'pick', option: 0 });
    expect(t.room().quest).not.toBeNull();

    const two = await new Table(2).begun();
    two.give('p1', out);
    two.give('p0', { o: 'pick', option: null });
    expect(two.room().vote).toBeNull();
    expect(two.room().quest).toBeNull();
    two.give('p0', out);
    two.give('p1', { o: 'pick', option: null });
    expect(two.room().quest).not.toBeNull();
  });

  it('takes a second answer to the same question', async () => {
    const t = await new Table(3).begun();
    const [easy, , hard] = DIFFICULTIES;
    t.give('p1', { o: 'camp', a: { t: 'difficulty', to: easy } });
    t.give('p2', { o: 'camp', a: { t: 'difficulty', to: hard } });
    expect(t.room().vote!.options).toHaveLength(2);
    expect(t.give('p0', out)).toBe('lan.err.voting');
    t.give('p0', { o: 'pick', option: 1 });
    expect(t.room().vote).toBeNull();
    expect(t.room().campaign!.difficulty).toBe(hard);
  });

  it('does not wait for ever: the leader decides, and whoever leaves is not counted', async () => {
    const t = await new Table(4).begun();
    t.give('p1', out);
    expect(t.give('p0', { o: 'decide', option: 0 })).toBe('lan.err.wait');
    t.now += PATIENCE;
    expect(t.give('p2', { o: 'decide', option: 0 })).toBe('lan.err.leader');
    expect(t.give('p0', { o: 'decide', option: 0 })).toBeNull();
    expect(t.room().quest).not.toBeNull();

    const two = await new Table(3).begun();
    two.give('p1', out);
    two.host({ h: 'left', id: 'p2' });
    expect(two.room().quest).toBeNull();
    two.host({ h: 'left', id: 'p0' });
    expect(two.room().quest).not.toBeNull();
  });

  it('takes no answer to a question that is over for one to the next', async () => {
    const t = await new Table(3).begun();
    t.give('p0', out);
    const { since } = t.room().vote!;
    t.now += 1000;
    t.give('p0', { o: 'pick', option: null });
    expect(t.room().vote).toBeNull();
    // (a phone whose line was cut says yes to the first, once the second is open)
    t.give('p0', { o: 'camp', a: { t: 'difficulty', to: 'story' } });
    expect(t.give('p1', { o: 'pick', option: 0, of: since })).toBe('lan.err.noVote');
    expect(t.give('p1', { o: 'decide', option: 0, of: since })).toBe('lan.err.noVote');
    expect(t.room().vote!.picks).toEqual({ p0: 0 });
    expect(t.give('p1', { o: 'pick', option: 0, of: t.room().vote!.since })).toBeNull();
    expect(t.room().campaign!.difficulty).toBe('story');
  });

  it('is taken back by whoever asked, and settled by anybody when the leader has long said nothing', async () => {
    const t = await new Table(2).begun();
    t.give('p1', out);
    expect(t.give('p1', { o: 'pick', option: null })).toBeNull();
    expect(t.room().vote).toBeNull();
    expect(t.room().quest).toBeNull();
    t.give('p1', out);
    t.now += PATIENCE;
    expect(t.give('p1', { o: 'decide', option: 0 })).toBe('lan.err.leader');
    t.now += LONG;
    expect(t.give('p1', { o: 'decide', option: 0 })).toBeNull();
    expect(t.room().quest).not.toBeNull();
  });

  it('follows whoever leads the way unless somebody says no', async () => {
    const t = await new Table(2).inQuest();
    const [hero] = mine(t.room(), 'p1');
    const h = t.room().quest!.state.heroes.find((x) => x.id === hero)!;
    // any place it knows
    const ways = [...Array(400).keys()].map((i): Order => ({ o: 'act', hero, a: { a: 'travel', hero, x: h.x - 10 + (i % 20), y: h.y - 10 + Math.floor(i / 20) } })).filter((o) => o.o === 'act' && o.a.a === 'travel' && o.a.x >= 0 && o.a.y >= 0);
    const way = ways.find((o) => !t.try('p1', o).error)!;
    expect(way).toBeDefined();
    t.give('p1', way);
    expect(t.room().vote?.ask).toBe('travel');
    t.host({ h: 'tick' });
    expect(t.room().vote).not.toBeNull();
    t.now += FOLLOW;
    const { state } = t.room().quest!;
    t.host({ h: 'tick' });
    expect(t.room().vote).toBeNull();
    expect(unlike(t.room().quest!.state, state)).not.toBeNull();
  });
});

describe('the map', () => {
  it('walks road after road, stops at whoever stands there, and goes on once the company has answered', async () => {
    const met = new Set<string>();
    for (let k = 0; k < 60; k++) {
      const t = await new Table(2).begun();
      const c = t.room().campaign!;
      const places = Object.keys(regionIn(c).places) as PlaceId[];
      t.room_ = freeze({ ...t.room(), campaign: { ...c, started: k, world: { ...worldOf(c), food: 3, seen: places } } });
      const w = worldOf(t.room().campaign!);
      const to = places.map((p) => ({ p, n: wayTo(w, p).length })).sort((a, b) => b.n - a.n)[0].p;
      expect(await together(t, 'p1', { o: 'journey', to })).toBeNull();
      const now = () => worldOf(t.room().campaign!);
      if (now().ambush) {
        met.add('ambush');
        expect(t.room().way).toEqual([]);
        expect(t.give('p0', { o: 'journey', to })).toBe('lan.err.waits');
        expect(await together(t, 'p0', { o: 'camp', a: { t: 'flee' } })).toBeNull();
        expect(now().ambush).toBeFalsy();
      } else if (now().meeting) {
        const { way } = t.room();
        const at = now().meeting!.to;
        expect(t.give('p0', { o: 'journey', to })).toBe('lan.err.waits');
        for (const choice of [null, 'a', 'b'] as const) if (now().meeting?.to === at) await together(t, 'p0', { o: 'camp', a: { t: 'settle', choice } });
        expect(now().at === at || now().meeting?.to !== at, `${k}: still there`).toBe(true);
        if (way.length && t.room().way.length < way.length) met.add('went on');
      } else {
        met.add('arrived');
        expect(now().at).toBe(to);
        expect(t.room().way).toEqual([]);
      }
    }
    expect([...met].sort()).toEqual(['ambush', 'arrived', 'went on']);
  });
});

describe('words', () => {
  it('keeps what was said, two hundred lines of it', async () => {
    const t = new Table(2);
    expect(t.give('p1', { o: 'say', text: '   ' })).toBe('lan.err.noWords');
    for (let i = 0; i < 230; i++) t.give(i % 2 ? 'p1' : 'p0', i % 3 ? { o: 'say', text: `line ${i}` } : { o: 'phrase', id: PHRASES[i % PHRASES.length] });
    expect(t.room().chat).toHaveLength(200);
    expect(t.room().chat.at(-1)).toMatchObject({ by: 'p1', text: 'line 229' });
    expect(new Set(t.room().chat.map((l) => l.id)).size).toBe(200);
  });
});

describe('messages', () => {
  it('reads what it knows and nothing else', () => {
    expect(readMessage('{')).toBeNull();
    expect(readMessage('null')).toBeNull();
    expect(readMessage('{"m":"constructor"}')).toBeNull();
    expect(readMessage(JSON.stringify({ m: 'order', id: 'a', order: { o: 'say', text: 'x'.repeat(301) } }))).toBeNull();
    expect(readMessage(JSON.stringify({ m: 'order', id: 'a', order: { o: 'say', text: 'hello', more: 1 } }))).toEqual({ m: 'order', id: 'a', order: { o: 'say', text: 'hello' } });
    for (const bad of [{ o: 'act', hero: 'sellsword', a: { a: 'move', x: -1, y: 0 } }, { o: 'act', hero: 'sellsword', a: { a: 'move', x: 1.5, y: 0 } }, { o: 'act', hero: 'toString', a: { a: 'roll' } }, { o: 'camp', a: { t: 'giveGold', hero: 'ranger', to: 'sellsword', n: 0 } }, { o: 'setOut' }, { o: 'journey', to: '__proto__' }, []]) expect(checkOrder(bad), JSON.stringify(bad)).toBe(WRONG);
  });

  it('sends only what changed, and never what is for the host alone', async () => {
    const t = await new Table(2).inQuest();
    const was = t.room();
    const screen = shown(was);
    expect(screen).not.toHaveProperty('done');
    t.give('p0', { o: 'say', text: 'here' }, 'id1');
    const patch = patchOf(was, t.room());
    expect(Object.keys(patch).sort()).toEqual(['chat', 'rev']);
    expect({ ...screen, ...patch }).toEqual(shown(t.room()));
  });
});

/** Anything at all, by anybody. */
function anyOrder(t: Table, r: () => number): Order {
  const room = t.room();
  const hero = pick(r, HERO_ORDER);
  const { campaign, quest, vote, at, run } = room;
  const n = r();
  if (vote && n < 0.5) return r() < 0.8 ? { o: 'pick', option: pick(r, [null, 0, 0, 0, 1]) } : { o: 'decide', option: pick(r, [null, 0]) };
  if (n < 0.03) return { o: 'seat', hero, to: pick(r, [null, 'p0', 'p1', 'p2', 'p3']) };
  if (n < 0.04) return { o: 'lead', to: pick(r, ['p0', 'p1', 'p2']) };
  if (n < 0.05) return { o: 'phrase', id: pick(r, PHRASES) };
  if (n < 0.06) return { o: 'mark', at: { x: 3, y: 4 } };
  if (n < 0.08) return pick(r, [{ o: 'undo' }, { o: 'halt' }] as Order[]);
  if (quest) {
    if (n < 0.087) return { o: 'abandon' };
    const a = randomAction(quest.state, r);
    return a ? { o: 'act', hero: 'hero' in a ? a.hero : r() < 0.85 ? quest.state.active : hero, a } : { o: 'act', hero, a: { a: 'end' } };
  }
  if (n < 0.1) return { o: 'begin', region: pick(r, REGION_IDS), difficulty: pick(r, DIFFICULTIES) };
  if (n < 0.17) return pick(r, [{ o: 'daily', day: dayOf(new Date(t.now)) }, { o: 'tale', pack: BOTH.id, own: r() < 0.5 }, { o: 'tale', pack: ONE.id }, { o: 'chapter' }, { o: 'turn', to: 'land' }, { o: 'turn', to: 'tale' }] as Order[]);
  if (at === 'tale') return n < 0.2 ? { o: 'chapter' } : { o: 'camp', a: randomCampAction(run!.campaign, r) };
  if (!campaign) return { o: 'turn', to: 'land' };
  if (n < 0.27) return { o: 'journey', to: pick(r, Object.keys(regionIn(campaign).places) as PlaceId[]) };
  if (n < 0.45) {
    const here = [questHere(campaign), returnBoard(campaign), stairs(room)?.quest, 'delve-long-2-0-7', FIRST].filter((q): q is string => Boolean(q));
    return { o: 'setOut', quest: pick(r, here), ...(r() < 0.6 ? { onMap: true } : {}) };
  }
  return { o: 'camp', a: randomCampAction(campaign, r) };
}

describe('whole tables', () => {
  it('stands anything from anybody, and lets nobody play for another', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const r = rng(seed * 977);
      const t = new Table(2 + (seed % 3));
      const players = t.room().players.map((p) => p.id);
      for (let n = 0; n < 1500; n++) {
        t.now += Math.floor(r() * 4000);
        const said = `seed ${seed}, order ${n}`;
        const before = t.room();
        if (r() < 0.04) {
          const id = pick(r, players);
          t.host(pick(r, [{ h: 'came', id }, { h: 'came', id }, { h: 'left', id }, { h: 'tick' }, { h: 'onward' }] as HostOrder[]));
        } else {
          const by = pick(r, players);
          const order = anyOrder(t, r);
          const out = t.try(by, order);
          if (out.error) expect(out.turns, said).toHaveLength(0);
          else seen.add(order.o === 'camp' ? `camp.${order.a.t}` : order.o);
          if (!out.error && order.o === 'act' && order.a.a !== 'pick') expect(playerOf(before, order.hero), said).toBe(by);
          if (!out.error && order.o === 'camp' && 'hero' in order.a) expect(keeperOf(before, order.a.hero), said).toBe(by);
          let { rev } = before;
          for (const turn of out.turns) expect(turn.room.rev, said).toBe(++rev);
          if (out.turns.length) t.room_ = freeze(out.turns.at(-1)!.room);
        }
        const room = t.room();
        expect(room.players.every((p) => room.here.includes(p.id) || room.left[p.id] !== undefined), said).toBe(true);
        if (room.quest && room.quest !== before.quest) expect(flaws(room.quest.state), said).toEqual([]);
        if (room.run !== before.run) expect(badValue(room.run, 'run'), said).toBeNull();
        if (room.campaign !== before.campaign) expect(badValue(room.campaign, 'campaign'), said).toBeNull();
        // (something to trade with)
        if (!before.campaign && room.campaign) {
          const rich = companyGets(room.campaign, 900);
          t.room_ = freeze({ ...room, campaign: { ...rich, party: rich.party.map((h) => ({ ...h, valuables: VALUABLES.slice() })) } });
        }
        // a device that followed the changes one by one has the table as it is
        if (n % 90 === 0) expect(unlike({ ...shown(before), ...patchOf(before, room) }, shown(room)), said).toBeNull();
      }
      expect(unlike(JSON.parse(JSON.stringify(t.room())), t.room()), `seed ${seed}: through a save`).toBeNull();
    }
    for (const o of ['daily', 'tale', 'chapter', 'turn', 'act', 'setOut', 'journey', 'pick', 'decide', 'abandon', 'undo', 'camp.buy', 'camp.sell', 'camp.rest']) expect([...seen], o).toContain(o);
  });

  it('plays the first chapters of every land with two, three and four bots', async () => {
    for (const [i, region] of REGION_IDS.entries()) {
      const t = await new Table(2 + (i % 3)).begun(region);
      expect(await playStory(t, 2), region).toBe(2);
      expect(worldOf(t.room().campaign!).facts.length + t.room().campaign!.completed.length).toBeGreaterThan(1);
      expect(Object.keys(t.room().book.quests).length).toBe(2);
    }
  });

  it('goes down a delve, floor after floor, by the same rules', async () => {
    const t = await new Table(2).begun();
    const top = 'delve-long-2-0-7';
    expect(t.give('p0', { o: 'setOut', quest: 'delve-colossal-2-0-7' })).toBe('lan.err.notNow');
    expect(t.give('p0', { o: 'setOut', quest: 'delve-long-2-1-7' })).toBe('lan.err.notNow');
    await together(t, 'p0', { o: 'setOut', quest: top, mutators: ['darker_vaults'] });
    const { quest } = t.room();
    t.room_ = freeze({ ...t.room(), quest: null, over: { state: { ...quest!.state, phase: 'won' }, won: true, gold: 0, tally: quest!.tally, before: [] } });
    expect(stairs(t.room())).toEqual({ quest: 'delve-long-2-1-7' });
    expect(t.try('p0', { o: 'camp', a: { t: 'buy', hero: mine(t.room(), 'p0')[0], trader: 'peddler', depth: 99, key: 'peddler:nothing' } }).error).toBe('lan.err.nothing');
    await together(t, 'p1', { o: 'setOut', quest: 'delve-long-2-1-7' });
    expect(t.room().quest!.state.mutators).toEqual(['darker_vaults']);
  });

  it('tries a lost floor again by the rules the delve began with', async () => {
    const t = await new Table(2).begun();
    await together(t, 'p0', { o: 'setOut', quest: 'delve-long-2-0-7', mutators: ['darker_vaults'] });
    const { quest } = t.room();
    const lost = { state: { ...quest!.state, questId: 'delve-long-2-1-7', phase: 'lost' as const }, won: false, gold: 0, tally: quest!.tally, before: [] };
    t.room_ = freeze({ ...t.room(), quest: null, over: lost });
    expect(stairs(t.room())).toBeNull();
    await together(t, 'p1', { o: 'setOut', quest: 'delve-long-2-1-7', mutators: [] });
    expect(t.room().quest!.state.mutators).toEqual(['darker_vaults']);
  });

  it('goes down the Deep Vaults with its own company, and keeps what it finds', async () => {
    const t = await new Table(3).begun();
    const before = t.room().campaign!;
    await playDelve(t, 'delve-long-2-0-7', (r) => stairs(r)?.quest ?? null, 3);
    expect(t.room().campaign).not.toBe(before);
    expect(t.room().quest).toBeNull();
  });
});

describe('beside the story', () => {
  const day = dayOf(new Date(1_000_000));

  it('plays today’s vault without a company of its own, and writes the day in the book', async () => {
    const t = new Table(3);
    await sitDown(t);
    expect(t.give('p0', { o: 'daily', day: '2001-01-01' })).toBe('lan.err.notNow');
    await playDay(t, day);
    const { over, campaign, book, at } = t.room();
    expect([over!.day, campaign, at]).toEqual([day, null, 'land']);
    expect(book.days[day].tries).toBe(1);
    // (a company that has begun its story stays as it is)
    expect(t.give('p0', { o: 'begin', region: 'coast', difficulty: 'standard' })).toBeNull();
    const kept = t.room().campaign;
    await playDay(t, day);
    expect(t.room().campaign).toBe(kept);
    expect(t.room().book.days[day].tries).toBe(2);
  });

  it('plays a scenario of one chapter with a copy of the company', async () => {
    const t = await new Table(2).begun();
    const kept = t.room().campaign;
    expect(t.give('p0', { o: 'tale', pack: 'nothing' })).toBe('lan.err.noPack');
    await together(t, 'p1', { o: 'tale', pack: ONE.id });
    expect(t.room().quest!.state.questId).toBe(ONE.chapters[0].quest.id);
    expect(t.room().at).toBe('tale');
    const u = await new Table(2).begun();
    const was = u.room().campaign;
    expect(await playTale(u, ONE.id, 1)).toBe(true);
    expect([u.room().at, u.room().campaign === was, u.room().over!.tale]).toEqual(['land', true, true]);
    expect(t.room().campaign).toBe(kept);
  });

  it('plays a scenario of several chapters with a company apart, puts it aside and takes it up', async () => {
    const t = await new Table(2).begun();
    const kept = t.room().campaign;
    await together(t, 'p0', { o: 'tale', pack: 'both', difficulty: 'story' });
    // (its prologue is read first)
    expect([t.room().quest, t.room().at, t.room().run!.campaign.difficulty]).toEqual([null, 'tale', 'story']);
    expect(t.give('p0', { o: 'journey', to: 'mill' as PlaceId })).toBe('lan.err.apart');
    expect(t.give('p0', { o: 'camp', a: { t: 'rest' } })).toBe('lan.err.apart');
    expect(t.give('p0', { o: 'setOut', quest: FIRST })).toBe('lan.err.apart');
    await together(t, 'p1', { o: 'turn', to: 'land' });
    expect(t.room().at).toBe('land');
    await together(t, 'p1', { o: 'turn', to: 'tale' });
    // what is bought there is that company's
    const [hero] = mine(t.room(), 'p0');
    t.room_ = freeze({ ...t.room(), run: { ...t.room().run!, campaign: companyGets(t.room().run!.campaign, 500) } });
    const gold = () => t.room().run!.campaign.party.find((h) => h.cls === hero)!.gold;
    const had = gold();
    const other = HERO_ORDER.find((h) => h !== hero)!;
    expect(t.give('p0', { o: 'camp', a: { t: 'giveGold', hero, to: other, n: 100 } })).toBeNull();
    expect(gold()).toBe(had - 100);
    expect(t.room().campaign).toBe(kept);
    // to its end: the table is back at its story
    expect(await playTale(t, 'both')).toBe(true);
    expect(t.room().run!.tales).toHaveLength(2);
    expect(t.room().over!.tale).toBe(true);
    expect([t.room().at, t.room().run!.over, t.room().campaign === kept]).toEqual(['land', true, true]);
    expect(t.give('p0', { o: 'turn', to: 'tale' })).toBe('lan.err.notNow');
  });
});
