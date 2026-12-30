// The table in one function, as engine/reducer.ts is for a quest: `roomStep(room, who, order)` gives the
// table after it and what happened, or why not. No clock, no luck and no network of its own: the host
// (server/) gives the time and the seeds, keeps the result and tells everybody.

import { DELVE_MUTATORS, HERO_ORDER, type Action, type GameState, type HeroClass } from '../engine/types';
import { COMPANY_FLOORS, COMPANY_SIZES, delveId, isDelve, parseDelveId } from '../content/delve/spec';
import { questDepth } from '../content/depth';
import { deedOfWay } from '../content/deeds';
import { questById } from '../content/quests';
import { isWorld } from '../content/world/ids';
import type { PlaceId } from '../content/world/places';
import { regionIn } from '../content/world/regions';
import type { TraderId } from '../content/traders';
import type { CampAction } from '../engine/camp/actions';
import { companyAfter, questGame } from '../engine/camp/quest';
import { campStep } from '../engine/camp/step';
import { campDepth, newCampaign, unlockedQuests, type Campaign } from '../engine/campaign';
import { dailyGame, dailyOf } from '../engine/daily';
import { questHere, returnBoard, setOutOn, villageSeed, worldOf } from '../engine/journey';
import { noted } from '../engine/logbook';
import { afterLook, canTakeBack, goldOf, goldWon } from '../engine/play';
import { boardOfState } from '../engine/queries';
import { beginAgain, mayBeginAgain } from '../engine/reckoning';
import { step } from '../engine/reducer';
import { newTally, tally } from '../engine/tally';
import { travelGoesOn } from '../engine/travel';
import { wayTo } from '../engine/vale';
import { EMPTY_BOOK, writeQuest } from '../game/book';
import { isBlank } from '../scenario/chapterTexts';
import { runOfCampaign, runOfPack } from '../scenario/companies';
import { chapterGame, faultsOf } from '../scenario/customScenarios';
import type { ScenarioPack } from '../scenario/pack';
import { afterScenarioChapter, isCampaign } from '../scenario/run';
import { firstLine, telling, withLines } from '../ui/chronicle';
import { chapterNow, companyOf, companyOut, isToday, talePaused } from './plays';
import { abandoned, allSeated, came, cannotSeat, COMPANION, companionsOf, dropped, gone, headOf, keeperOf, playerOf, seat } from './seats';
import type { ChatLine, HostOrder, News, Order, PlayerId, Quest, Room, RoomResult, Turn, Vote } from './types';
import { asks, mayDecide, propose, verdict } from './votes';

export interface Clock {
  now: number;
  /** A new seed at each call. */
  seed(): number;
  /** One of the host's scenarios. */
  pack(id: string): ScenarioPack | null;
}

/** What the table remembers of its words and each player's last orders. */
const CHAT_LINES = 200;
const ORDERS_KEPT = 40;

/** The most who may play at one table: as many as there are heroes. */
export const MOST_PLAYERS = HERO_ORDER.length;

export const newRoom = (id: string, name: string): Room => ({
  v: 1,
  id,
  name,
  rev: 0,
  players: [],
  seats: { sellsword: null, runesmith: null, ranger: null, arcanist: null },
  lent: {},
  leader: null,
  here: [],
  left: {},
  campaign: null,
  pack: null,
  run: null,
  at: 'land',
  quest: null,
  over: null,
  way: [],
  vote: null,
  chat: [],
  book: EMPTY_BOOK,
  done: {},
});

const REFUSED = (error: string): RoomResult => ({ turns: [], error });

/** What happens from here on: each turn starts from the table the one before left. */
class Telling {
  turns: Turn[] = [];
  constructor(public room: Room) {}
  tell(news: News, change: Partial<Room> = {}) {
    this.room = { ...this.room, ...change, rev: this.room.rev + 1 };
    this.turns.push({ room: this.room, news });
  }
}

/** An order of a player at the table. `id`: the order's own: sent again, nothing more happens. */
export function roomStep(room: Room, by: PlayerId, order: Order, clock: Clock, id?: string): RoomResult {
  if (!room.players.some((p) => p.id === by)) return REFUSED('lan.err.stranger');
  if (id && room.done[by]?.includes(id)) return { turns: [] };
  const t = new Telling(room);
  const error = (ORDERS[order.o] as Rule<never>)(t, by, order as never, clock);
  if (error) return REFUSED(error);
  if (id) remember(t, by, id);
  return { turns: t.turns };
}

/** What the host tells the table: who comes and goes, and that time passes. */
export function hostStep(room: Room, order: HostOrder, clock: Clock): RoomResult {
  const t = new Telling(room);
  switch (order.h) {
    case 'join': {
      const { player } = order;
      const known = room.players.some((p) => p.id === player.id);
      if (!known && room.players.length >= MOST_PLAYERS) return REFUSED('lan.err.full');
      t.tell({ n: 'join', id: player.id }, arrived({ ...room, leader: room.leader ?? player.id, players: known ? room.players.map((p) => (p.id === player.id ? player : p)) : [...room.players, player] }, player.id, clock.now));
      break;
    }
    case 'came':
      if (!room.here.includes(order.id)) t.tell({ n: 'came', id: order.id }, arrived(room, order.id, clock.now));
      break;
    case 'left':
      if (!room.here.includes(order.id)) break;
      t.tell({ n: 'left', id: order.id }, gone(room, order.id, clock.now));
      // (the others may agree without them)
      count(t, clock);
      break;
    case 'onward':
      onward(t, clock);
      break;
    case 'companion': {
      if (!room.quest || playerOf(room, order.hero) !== COMPANION) return REFUSED('lan.err.notYours');
      const error = play(t, COMPANION, order.hero, order.a, clock);
      if (error) return REFUSED(error);
      break;
    }
    case 'tick':
      count(t, clock);
      cover(t, clock);
  }
  return { turns: t.turns };
}

/** Somebody is here. The first to come waits for the others as if they had just gone. */
function arrived(room: Room, id: PlayerId, now: number): Room {
  const left = room.here.length ? room.left : Object.fromEntries(Object.keys(room.left).map((p) => [p, now]));
  const next = came({ ...room, left }, id);
  return next.quest ? allSeated(next) : next;
}

/** The host plays for those who have been gone too long, until they are back. */
function cover(t: Telling, clock: Clock) {
  for (const hero of abandoned(t.room, clock.now)) {
    const id = playerOf(t.room, hero);
    t.tell({ n: 'cover', id }, { lent: { ...t.room.lent, [hero]: COMPANION } });
  }
  // (a choice of theirs would keep the company where it is)
  const offer = t.room.quest ? null : companyOf(t.room)?.pendingTrinket;
  if (offer && t.room.lent[offer.hero] === COMPANION) camp(t, COMPANION, { t: 'trinket', hero: offer.hero, pick: offer.options[0] }, clock);
}

/** Written in the last turn, so that what an order did and the order itself are kept together. */
function remember(t: Telling, by: PlayerId, id: string) {
  const { done } = t.room;
  const room = { ...t.room, done: { ...done, [by]: [...(done[by] ?? []), id].slice(-ORDERS_KEPT) } };
  if (t.turns.length) t.turns[t.turns.length - 1].room = room;
}

type Rule<O extends Order['o']> = (t: Telling, by: PlayerId, order: Order & { o: O }, clock: Clock) => string | null;

const ORDERS: { [O in Order['o']]: Rule<O> } = {
  seat(t, by, { hero, to }, { now }) {
    const why = cannotSeat(t.room, by, hero, to, now);
    if (!why) t.tell({ n: 'seat' }, seat(t.room, by, hero, to));
    return why;
  },
  lead(t, by, { to }) {
    if (by !== headOf(t.room)) return 'lan.err.leader';
    if (!t.room.players.some((p) => p.id === to)) return 'lan.err.nobody';
    t.tell({ n: 'lead' }, { leader: to });
    return null;
  },
  drop(t, by, { id }) {
    if (by !== headOf(t.room)) return 'lan.err.leader';
    if (!t.room.players.some((p) => p.id === id)) return 'lan.err.nobody';
    if (t.room.here.includes(id)) return 'lan.err.here';
    t.tell({ n: 'dropped' }, dropped(t.room, id));
    return null;
  },
  begin(t, by, { region, difficulty }, { now }) {
    if (by !== headOf(t.room)) return 'lan.err.leader';
    if (t.room.campaign) return 'lan.err.begun';
    if (t.room.quest) return 'lan.err.away';
    if (t.room.at === 'tale') return 'lan.err.apart';
    t.tell({ n: 'began' }, { campaign: { ...newCampaign(undefined, difficulty, region), started: now } });
    return null;
  },
  act: put,
  look(t, by, { hero, ids }) {
    const { quest } = t.room;
    if (!quest) return 'lan.err.noQuest';
    if (playerOf(t.room, hero) !== by) return 'lan.err.notYours';
    const seen = (s: GameState) => afterLook(s, hero, ids);
    t.tell({ n: 'look' }, { quest: { ...quest, state: seen(quest.state), ...(quest.undo ? { undo: { ...quest.undo, state: seen(quest.undo.state) } } : {}) } });
    return null;
  },
  ahead(t) {
    const { quest } = t.room;
    if (!quest) return 'lan.err.noQuest';
    if (quest.state.phase !== 'heroes' || !companionsOf(t.room).length) return 'lan.err.notNow';
    if (quest.ahead !== quest.state.round) t.tell({ n: 'ahead' }, { quest: { ...quest, ahead: quest.state.round } });
    return null;
  },
  undo(t, by) {
    const { quest } = t.room;
    if (quest?.undo?.by !== by) return 'lan.err.noUndo';
    const { undo, ...rest } = quest;
    t.tell({ n: 'undo' }, { quest: { ...rest, state: undo.state } });
    return null;
  },
  halt(t) {
    const { quest, way } = t.room;
    if (!quest?.travel && !way.length) return null;
    const still = quest && { ...quest };
    delete still?.travel;
    t.tell({ n: 'halt' }, { quest: still, way: [] });
    return null;
  },
  abandon: put,
  camp: put,
  journey: put,
  setOut: put,
  again: put,
  daily: put,
  tale: put,
  chapter: put,
  turn: put,
  pick(t, by, { option, of }, clock) {
    const { vote } = t.room;
    if (!answers(vote, option, of)) return 'lan.err.noVote';
    t.tell({ n: 'asked' }, { vote: { ...vote, picks: { ...vote.picks, [by]: option } } });
    count(t, clock);
    return null;
  },
  decide(t, by, { option, of }, clock) {
    if (!answers(t.room.vote, option, of)) return 'lan.err.noVote';
    if (!mayDecide(t.room, by, clock.now)) return by === headOf(t.room) ? 'lan.err.wait' : 'lan.err.leader';
    choose(t, option, clock);
    return null;
  },
  say(t, by, { text }, { now }) {
    const words = text.trim();
    if (!words) return 'lan.err.noWords';
    say(t, { at: now, by, text: words });
    return null;
  },
  phrase(t, by, { id }, { now }) {
    say(t, { at: now, by, phrase: id });
    return null;
  },
  mark(t, by, { at }) {
    t.tell({ n: 'mark', by, at });
    return null;
  },
};

/** Whether that is an answer to the question that is open. */
const answers = (vote: Vote | null, option: number | null, of = vote?.since): vote is Vote => vote !== null && vote.since === of && (option === null || option in vote.options);

function say(t: Telling, line: Omit<ChatLine, 'id'>) {
  const { chat } = t.room;
  t.tell({ n: 'said' }, { chat: [...chat.slice(1 - CHAT_LINES), { ...line, id: (chat.at(-1)?.id ?? 0) + 1 }] });
}

// ---------------------------------------------------------------- who may do what

/** Why `by` cannot have this done as things stand, or null (the rules of the game themselves are asked when it is done). */
function cannot(r: Room, by: PlayerId, order: Order, { now }: Clock): string | null {
  switch (order.o) {
    case 'act':
      return r.quest ? mayAct(r, by, order) : 'lan.err.noQuest';
    case 'abandon':
      return r.quest ? null : 'lan.err.noQuest';
    case 'camp':
      return mayCamp(r, by, order.a);
    case 'journey':
      return mayGo(r, order.to);
    case 'setOut':
      return maySetOut(r, order);
    case 'again':
      return !r.quest && r.at === 'land' && r.campaign && mayBeginAgain(r.campaign) ? null : 'lan.err.notNow';
    case 'daily':
      return r.quest ? 'lan.err.away' : isToday(order.day, now) ? null : 'lan.err.notNow';
    case 'tale':
      return r.quest ? 'lan.err.away' : null;
    case 'chapter':
      return r.quest ? 'lan.err.away' : r.at === 'tale' && chapterNow(r) >= 0 ? null : 'lan.err.notNow';
    case 'turn':
      return r.quest ? 'lan.err.away' : (order.to === 'land' ? r.at === 'tale' : talePaused(r)) ? null : 'lan.err.notNow';
    default:
      return 'lan.err.notNow';
  }
}

/** Whose hands an action on the board is in: the hero's own player. */
function mayAct(r: Room, by: PlayerId, { hero, a }: Order & { o: 'act' }): string | null {
  const { state } = r.quest!;
  if ('hero' in a && a.hero !== hero) return 'lan.err.notYours';
  // (the host turns to the hero who acts by itself)
  if (a.a === 'select') return 'lan.err.notNow';
  const who = a.a === 'pick' ? (state.offer?.hero ?? hero) : hero;
  return playerOf(r, who) === by ? null : 'lan.err.notYours';
}

/** What only the story of a land has: its map, its roads and evenings, its Reckoning. */
const OF_LANDS: ReadonlySet<CampAction['t']> = new Set(['road', 'talk', 'difficulty', 'layDown', 'ledger', 'read', 'settle', 'flee', 'rest', 'sleep', 'meal', 'build', 'deed', 'told']);

function mayCamp(r: Room, by: PlayerId, a: CampAction): string | null {
  if (!companyOf(r)) return 'lan.err.notBegun';
  if (r.at === 'tale' && OF_LANDS.has(a.t)) return 'lan.err.apart';
  // with a quest under way the party that counts is the one down there
  if (r.quest && a.t !== 'read') return 'lan.err.away';
  // (walks go by `journey`, and the peddler waits at the delves' stairs)
  if (a.t === 'walk' || ('trader' in a && a.trader === 'peddler' && !stairs(r))) return 'lan.err.notNow';
  return 'hero' in a && keeperOf(r, a.hero) !== by ? 'lan.err.notYours' : null;
}

/** The company stands on a delve's stairs: a floor won, others below. */
export function stairs(r: Pick<Room, 'over'>): { quest: string } | null {
  const d = r.over?.won && !r.over.day ? parseDelveId(r.over.state.questId) : null;
  return d && d.floor < d.floors - 1 ? { quest: delveId({ ...d, floor: d.floor + 1 }) } : null;
}

/** The floor of a delve the company has just lost: it may try it again. */
const lostFloor = ({ over }: Room): string | null => (over && !over.won && !over.day ? over.state.questId : null);

function mayGo(r: Room, to: PlaceId): string | null {
  if (r.at === 'tale') return 'lan.err.apart';
  if (!r.campaign) return 'lan.err.notBegun';
  if (r.quest) return 'lan.err.away';
  const w = worldOf(r.campaign);
  if (waits(r.campaign) || w.ambush || w.meeting) return 'lan.err.waits';
  return wayTo(w, to).length ? null : 'vale.noRoad';
}

/** Something the company met must be seen to first. */
const waits = (c: Campaign) => Boolean(c.road || c.pendingTrinket);

function maySetOut(r: Room, { quest, onMap, mutators }: Order & { o: 'setOut' }): string | null {
  const c = r.campaign;
  if (r.at === 'tale') return 'lan.err.apart';
  if (!c) return 'lan.err.notBegun';
  if (r.quest) return 'lan.err.away';
  if (waits(c)) return 'lan.err.waits';
  if (mutators && (!isDelve(quest) || mutators.some((m) => !DELVE_MUTATORS.includes(m)))) return 'lan.err.notNow';
  if (isDelve(quest)) {
    const d = parseDelveId(quest);
    const fresh = d && d.floor === 0 && COMPANY_SIZES.includes(d.size) && COMPANY_FLOORS.includes(d.floors);
    return fresh || quest === stairs(r)?.quest || quest === lostFloor(r) ? null : 'lan.err.notNow';
  }
  const { ambush, meeting } = worldOf(c);
  if (onMap && meeting) return 'lan.err.waits';
  const open = onMap ? [questHere(c), returnBoard(c)].includes(quest) : false;
  const chapter = unlockedQuests(c).includes(quest);
  return (onMap ? open && (chapter || Boolean(ambush) || isWorld(quest)) : chapter) ? null : 'lan.err.notNow';
}

// ---------------------------------------------------------------- the company's word

/** An order that may be carried out: at once, or once the company is for it. Alone, one's own word is enough. */
function put(t: Telling, by: PlayerId, order: Order, clock: Clock): string | null {
  const no = cannot(t.room, by, order, clock);
  if (no) return no;
  const ask = asks(t.room, order);
  if (!ask || t.room.here.length < 2) return perform(t, by, order, clock);
  const { vote } = t.room;
  if (vote && vote.ask !== ask) return 'lan.err.voting';
  // what cannot be done is not put to anybody
  const why = perform(new Telling(t.room), by, order, clock);
  if (why) return why;
  t.tell({ n: 'asked' }, { vote: propose(vote, ask, by, order, clock.now) });
  count(t, clock);
  return null;
}

/** Closes the question if the company has answered it. */
function count(t: Telling, clock: Clock) {
  if (!t.room.vote || !t.room.here.length) return;
  const won = verdict(t.room, clock.now);
  if (won !== undefined) choose(t, won, clock);
}

function choose(t: Telling, option: number | null, clock: Clock) {
  const { ask, options } = t.room.vote!;
  const { order = null, by = '' } = option === null ? {} : options[option];
  const done = new Telling({ ...t.room, vote: null, rev: t.room.rev + 1 });
  const failed = order && perform(done, by, order, clock);
  t.tell({ n: 'chosen', ask, option: order, ...(failed ? { failed } : {}) }, { vote: null });
  if (failed) return;
  t.turns.push(...done.turns);
  t.room = done.room;
}

// ---------------------------------------------------------------- doing it

function perform(t: Telling, by: PlayerId, order: Order, clock: Clock): string | null {
  // (things may have changed since the question was asked)
  const no = cannot(t.room, by, order, clock);
  if (no) return no;
  switch (order.o) {
    case 'act':
      return play(t, by, order.hero, order.a, clock);
    case 'abandon':
      t.tell({ n: 'abandoned' }, { quest: null });
      return null;
    case 'camp':
      return camp(t, by, order.a, clock);
    case 'journey':
      return walk(t, by, wayTo(worldOf(t.room.campaign!), order.to));
    case 'setOut':
      return setOut(t, order, clock);
    case 'again': {
      const next = beginAgain(t.room.campaign!, order.oaths, clock.now, order.region);
      t.tell({ n: 'began' }, { campaign: noted(next), over: null, way: [] });
      return null;
    }
    case 'daily':
      begun(t, dailyGame(dailyOf(order.day)), { day: order.day });
      return null;
    case 'tale':
      return tale(t, order, clock);
    case 'chapter':
      chapter(t, clock);
      return null;
    case 'turn':
      t.tell({ n: 'turned' }, { at: order.to, over: null, way: [] });
      return null;
    default:
      return 'lan.err.notNow';
  }
}

/** A quest is on the table, with the company that has set out on it. */
function begun(t: Telling, state: GameState, { day, ...change }: Partial<Room> & { day?: string } = {}) {
  const id = state.questId;
  const { seats } = allSeated(t.room);
  t.tell({ n: 'setOut', quest: id }, { ...change, seats, over: null, way: [], vote: null, quest: { id: t.room.rev + 1, state, log: [firstLine(id)], tally: newTally(), startGold: goldOf(state.heroes), ...(day ? { day } : {}) } });
}

/** A scenario from its beginning. The one before is over with it; the land's own company stays as it is. */
function tale(t: Telling, { pack: id, own, difficulty = 'standard' }: Order & { o: 'tale' }, clock: Clock): string | null {
  const pack = clock.pack(id);
  if (!pack || faultsOf(pack).length) return 'lan.err.noPack';
  const { campaign } = t.room;
  const run = !isCampaign(pack) ? runOfCampaign(pack, campaign, undefined, clock.now) : own ? runOfCampaign(pack, campaign, difficulty, clock.now) : runOfPack(pack, difficulty, clock.now);
  // (no chapter of it may be played: there is nothing to begin)
  if (run.over) return 'lan.err.nothing';
  t.tell({ n: 'tale' }, { pack, run, at: 'tale', over: null, way: [] });
  if (isBlank(pack.campaign?.prologue)) chapter(t, clock);
  return null;
}

function chapter(t: Telling, clock: Clock) {
  const { pack, run } = t.room;
  const state = chapterGame(pack!, run!, chapterNow(t.room), (quest) => (quest.peaceful ? villageSeed(run!.campaign, quest.id) : clock.seed()));
  begun(t, state);
}

function setOut(t: Telling, { quest: id, onMap = false, mutators }: Order & { o: 'setOut' }, clock: Clock): string | null {
  const { over } = t.room;
  const campaign = noted(setOutOn(t.room.campaign!, id, onMap));
  // (a floor further down, or tried again, keeps the rules the delve began with)
  const rules = parseDelveId(id)?.floor ? over?.state.mutators : mutators;
  // (a village stays the same between two visits)
  const seed = questById(id).peaceful ? villageSeed(campaign, id) : clock.seed();
  begun(t, questGame(campaign, id, seed, rules), { campaign });
  return null;
}

/** An action on the board: the hero who acts is turned to first. */
function play(t: Telling, by: PlayerId, hero: HeroClass, a: Action, clock: Clock): string | null {
  const { undo: _, travel: __, ...quest } = t.room.quest!;
  let from = quest.state;
  if (!('hero' in a) && a.a !== 'pick' && a.a !== 'depart' && from.active !== hero) {
    const turned = step(from, { a: 'select', hero });
    if (turned.error) return turned.error;
    from = turned.state;
  }
  const { state, events, error } = step(from, a);
  if (error) return error;
  const own = structuredClone(quest.tally);
  tally(own, events, state);
  const goal = a.a === 'travel' ? a.y * boardOfState(state).w + a.x : 0;
  const next: Quest = {
    ...quest,
    state,
    tally: own,
    log: withLines(quest.log, events.flatMap(telling(from.round, state))),
    ...(canTakeBack(from, a, events) ? { undo: { by, state: from } } : {}),
    ...(a.a === 'travel' && travelGoesOn(events, state, a.hero, goal) ? { travel: { hero: a.hero, x: a.x, y: a.y, by } } : {}),
  };
  t.tell({ n: 'quest', by, hero, a, events }, { quest: next });
  if (state.phase === 'won' || state.phase === 'lost') end(t, next, clock);
  return null;
}

/** The quest is over: the company goes home with what it has. */
function end(t: Telling, { state, tally: own, startGold, day }: Quest, { now }: Clock) {
  const { peaceful } = questById(state.questId);
  const out = companyOut(t.room);
  const gold = goldWon(state, startGold);
  const over = { state, won: state.phase === 'won', gold, tally: own, before: out.party };
  const done = (change: Partial<Room>) => t.tell({ n: 'over' }, { ...change, quest: null, vote: null });
  if (t.room.at === 'tale' && !day) {
    const { pack } = t.room;
    const next = afterScenarioChapter(pack!, t.room.run!, chapterNow(t.room), state);
    // (a single chapter is over with its quest, won or lost)
    const run = isCampaign(pack!) ? next : { ...next, over: true as const };
    return done({ run, at: run.over ? 'land' : 'tale', over: peaceful && over.won ? null : { ...over, tale: true } });
  }
  const campaign = day ? out : companyAfter(out, state);
  // (a walk through a village is no quest to write about)
  if (peaceful) return done({ campaign, over: null });
  const { book, ...written } = writeQuest(t.room.book, state, own, campaign, { gold, now, ...(day ? { day } : {}) });
  done({ book, ...(day ? {} : { campaign }), over: { ...over, written, ...(day ? { day } : {}) } });
}

function camp(t: Telling, by: PlayerId, asked: CampAction, { now }: Clock): string | null {
  const was = companyOf(t.room)!;
  const a: CampAction = asked.t === 'buy' ? { ...asked, depth: depthOf(t.room, asked.trader) } : asked.t === 'read' ? { t: 'read', ...(t.room.quest?.state.facts ? { facts: t.room.quest.state.facts } : {}) } : asked;
  const { campaign, ok, gains } = campStep(was, a);
  if (campaign === was) return 'lan.err.nothing';
  if (t.room.at === 'tale') {
    t.tell({ n: 'camp', by, a, ok, gains }, { run: { ...t.room.run!, campaign } });
    return null;
  }
  const deed = a.t === 'ledger' ? deedOfWay(regionIn(campaign).ending.fact, a.way) : null;
  const { book } = t.room;
  t.tell({ n: 'camp', by, a, ok, gains }, { campaign: noted(campaign), ...(deed && book.deeds[deed] === undefined ? { book: { ...book, deeds: { ...book.deeds, [deed]: now } } } : {}) });
  // whoever stood on the road lets the company by
  if (a.t === 'settle') walk(t, by, t.room.way);
  return null;
}

/** How deep the traders are stocked: as the campaign has it, as the scenario's next chapter, or the peddler as the floor below. */
const depthOf = (r: Room, trader: TraderId): number => (r.at === 'tale' ? questDepth(r.pack!.chapters[chapterNow(r)].quest) : trader === 'peddler' ? questDepth(questById(stairs(r)!.quest)) : campDepth(r.campaign!));

/** From place to place on the map, until something stands in the way. */
function walk(t: Telling, by: PlayerId, way: Room['way']): string | null {
  for (const [i, to] of way.entries()) {
    const { ambush, meeting } = worldOf(t.room.campaign!);
    if (ambush || meeting) break;
    const a = { t: 'walk', to } as const;
    const { campaign, ok, gains } = campStep(t.room.campaign!, a);
    if (campaign === t.room.campaign) return i ? null : 'vale.noRoad';
    t.tell({ n: 'camp', by, a, ok, gains }, { campaign: noted(campaign), way: way.slice(i + 1) });
  }
  // (an ambush ends the journey: the company fights or goes back)
  if (t.room.way.length && worldOf(t.room.campaign!).ambush) t.turns[t.turns.length - 1].room = t.room = { ...t.room, way: [] };
  return null;
}

/** The next leg of the company's journey on the board. */
function onward(t: Telling, clock: Clock) {
  const travel = t.room.quest?.travel;
  if (!travel) return;
  const { by, hero, x, y } = travel;
  const error = play(t, by, hero, { a: 'travel', hero, x, y }, clock);
  if (!error) return;
  const { travel: _, ...quest } = t.room.quest!;
  t.tell({ n: 'halt' }, { quest });
}
