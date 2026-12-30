// One player's place at a table of several, without a line of React: the link to the host, the screen
// this device is on, and what of the table's news it has still to show. The screens read `view`, which
// is a new object whenever something changed.

import type { OrderId } from '../../content/orders';
import { questById } from '../../content/quests';
import type { PlaceId } from '../../content/world/places';
import type { CampAction } from '../../engine/camp/actions';
import { campStep, type CampDo } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import { fromMap } from '../../engine/journey';
import { mayBeginAgain } from '../../engine/reckoning';
import type { GameState, HeroClass } from '../../engine/types';
import { lendBook, type Written } from '../../game/book';
import type { QuestSave } from '../../game/saves';
import { Feed, questFeed, stepOf } from '../../table/feed';
import { Link, type LinkState } from '../../table/link';
import { chapterNow, companyOf, companyOut } from '../../table/plays';
import type { Role, Shown } from '../../table/protocol';
import { stairs } from '../../table/room';
import { heroesOf } from '../../table/seats';
import type { News, Order } from '../../table/types';
import { asks } from '../../table/votes';
import { isBlank } from '../../scenario/chapterTexts';
import { activateFor, deactivateCustomScenario } from '../../scenario/customScenarios';
import { hasCamp } from '../../scenario/run';
import type { RoadTold } from '../camp/Road';
import { questEnd, type QuestEnd } from '../screens/game/questEnd';
import type { CampTurn, Followed } from '../vale/useJourney';
import { t } from '../../i18n';
import { newsWords } from './words';

export type LanScreen =
  | { id: 'table' }
  | { id: 'opening' }
  | { id: 'camp' }
  | { id: 'market'; back?: 'vale' | 'again' | 'delve'; order?: OrderId }
  | { id: 'vale'; to?: PlaceId }
  | { id: 'ending'; story?: number }
  | { id: 'again' }
  | { id: 'journal'; back: 'camp' | 'vale' }
  // beside the story: the ways in
  | { id: 'delve' | 'daily' | 'tales' }
  /** The stairs between two floors of a delve. */
  | { id: 'descend' }
  // the scenario's own pages, and the camp between two of its chapters
  | { id: 'prologue' | 'epilogue' | 'rest' }
  | { id: 'quest'; quest: QuestUp }
  | { id: 'results'; end: QuestEnd; before: Campaign; of: QuestOf; written?: Written };

/** What a quest belongs to, if not to the story. */
export interface QuestOf {
  /** Today's vault: the day. */
  day?: string;
  /** The scenario's. */
  tale?: boolean;
}

/** The quest on this device's board. */
export interface QuestUp {
  id: number;
  start: GameState;
  /** The company as it set out. */
  campaign: Campaign;
  of: QuestOf;
  feed: Feed;
  startGold: number;
  /** Come back to, or joined, half way. */
  resume: QuestSave;
  fresh: boolean;
}

export interface Mark {
  id: number;
  by: string;
  at: { x: number; y: number };
}

export interface View {
  link: LinkState;
  screen: LanScreen;
  /** The company the table is with, as this device shows it: on the map it may be some steps behind the table's. */
  campaign: Campaign | null;
  /** Another company on the map than a moment ago: it is built anew. */
  mapKey: number;
  /** What the company chose on the road, and what came of it, still to be read; `before`: as it was then. */
  road: { before: Campaign; told: RoadTold } | null;
  /** The choices of a level were put off: until the next quest. */
  later: boolean;
  /** The last thing to say in a word. */
  note: { id: number; words: string } | null;
  mark: Mark | null;
}

/** What somebody says or answers is told at once, even beside a shared screen. */
const AT_ONCE: ReadonlySet<News['n']> = new Set(['said', 'asked', 'chosen', 'mark', 'join', 'came', 'left', 'lead', 'seat', 'dropped', 'ahead', 'cover']);
/** The quest's steps wait on the board itself (`ready`), which is busy until then. */
const ON_BOARD: ReadonlySet<News['n']> = new Set(['quest', 'undo', 'look']);
/** What the company does that a shared screen looks up for. */
const MOVES: ReadonlySet<CampAction['t']> = new Set(['walk', 'settle', 'road', 'flee', 'rest', 'sleep', 'build', 'deed']);
/** A phone waits no longer than this for a shared screen to have shown something. */
const PATIENCE = 30_000;

/** Everybody who plays somebody is here. */
const gathered = (room: Shown): boolean => {
  const playing = room.players.filter((p) => heroesOf(room, p.id).length);
  return playing.length > 0 && playing.every((p) => room.here.includes(p.id));
};

/** What a quest at the table belongs to. */
const questOf = (r: Shown): QuestOf => (r.quest?.day ? { day: r.quest.day } : { tale: r.at === 'tale' });

const mapFeed = () => new Feed<CampTurn>((turn) => ({ ...turn, a: null }));

export class LanSession {
  view: View;
  readonly link: Link;
  private told = new Set<() => void>();
  private map = mapFeed();
  private count = 0;
  /** What the map has still to show, the oldest first. */
  private owed: Array<{ campaign: Campaign; rev: number }> = [];
  /** On a phone beside a shared screen: what that screen has not shown yet, the oldest first. */
  private behind: Array<{ rev: number; go(): void }> = [];
  private waits: Array<{ rev: number; done(): void }> = [];
  /** The turn in which the company last chose something: what came of it is for everybody to read. */
  private chosen = -1;
  /** The table sat at: its host may open another. */
  private at: string | null = null;
  /** Whose company the table was with: another has other screens. */
  private with = '';
  /** The last quest whose end has been shown here. */
  private finished: number | null = null;
  /** The company with what this player asked for just now, until the host has answered. */
  private ahead: Campaign | null = null;

  readonly role: Role;

  constructor(o: { url: string; code: string; role?: Role; device?: string; keep(device: string): void }) {
    this.role = o.role ?? 'classic';
    this.link = new Link({
      ...o,
      role: this.role,
      onState: (link) => {
        if (this.view) this.set({ link });
        this.release();
      },
      onTable: (room) => this.sync(room),
      onTurn: (news, was, now) => this.hear(news, was, now),
      onRefused: (why) => this.say(t(why)),
    });
    this.view = { link: this.link.state, screen: { id: 'table' }, campaign: null, mapKey: 0, road: null, later: false, note: null, mark: null };
  }

  listen = (f: () => void) => {
    this.told.add(f);
    return () => void this.told.delete(f);
  };
  look = () => this.view;
  close() {
    this.behind = [];
    lendBook(null);
    deactivateCustomScenario();
    this.link.close();
  }

  private set(change: Partial<View>) {
    this.view = { ...this.view, ...change };
    for (const f of this.told) f();
  }
  private say(words: string) {
    this.set({ note: { words, id: ++this.count } });
  }

  private whose = (r: Shown): string => `${r.at}.${companyOf(r)?.started}`;
  private get room(): Shown | null {
    return this.link.state.room;
  }
  get mine(): readonly HeroClass[] {
    const { room, you } = this.link.state;
    return room && you ? heroesOf(room, you) : [];
  }

  // ---------------------------------------------------------------- what this player does

  /** Asks the table for something; says why, if not. */
  order = async (order: Order): Promise<string | null> => {
    const why = await this.link.send(order);
    if (why) this.say(t(why));
    return why;
  };

  /** What a screen asks of the company between two quests. What is this player's own to do is shown at once, as the host will have it; the rest is put to the others. */
  act: CampDo = (a) => {
    const { campaign } = this.view;
    const { room } = this;
    const nothing = { campaign: campaign!, ok: false, gains: [] };
    if (!campaign || !room) return nothing;
    if ('hero' in a && !this.mine.includes(a.hero)) {
      this.say(t('lan.err.notYours'));
      return nothing;
    }
    const together = this.asked({ o: 'camp', a });
    const out = campStep(together ? campaign : (this.ahead ?? campaign), a);
    if (out.campaign === (this.ahead ?? campaign)) return { ...out, campaign };
    // (refused after all: the company is as the table has it)
    void this.order({ o: 'camp', a }).then((why) => why && (this.ahead = null));
    if (together) return nothing;
    this.ahead = out.campaign;
    return out;
  };

  /** Whether an order is put to the company first. */
  private asked = (order: Order): boolean => Boolean(this.room && this.room.here.length > 1 && asks(this.room, order));

  go = (screen: Exclude<LanScreen, { id: 'quest' }>) => {
    // (a scenario's words are in the game while it is told, no longer)
    if (this.room?.at !== 'tale' && screen.id !== 'results' && screen.id !== 'epilogue') deactivateCustomScenario();
    // (the map is up already: it only looks elsewhere)
    if (screen.id === 'vale' && this.view.screen.id === 'vale') return this.set({ screen });
    // (what was still to be shown is not: the next screen starts from how things are)
    this.clearMap();
    this.ahead = null;
    this.set({ screen, campaign: this.room ? companyOf(this.room) : this.view.campaign, mapKey: this.view.mapKey + 1, ...(screen.id === 'camp' || screen.id === 'vale' ? {} : { road: null }) });
    this.caughtUp();
  };
  private clearMap() {
    this.map = mapFeed();
    this.owed = [];
  }

  /** To the quest under way, or to the company's camp or map. */
  goOn = () => {
    const { room } = this;
    if (room?.quest) return this.toQuest(room, false);
    const home = room ? this.home(room) : null;
    // (a scenario without a camp goes from chapter to chapter)
    if (home?.id === 'table' && room?.at === 'tale') {
      // (somebody else may just have asked for the same)
      void this.link.send({ o: 'chapter' }).then((why) => why && why !== 'lan.err.away' && this.say(t(why)));
    }
    else if (home) this.go(home);
  };
  /** The land's map is where a company is at home, but for Harrow Vale's before it has set out on it. */
  private home(room: Shown): LanScreen & { id: 'vale' | 'camp' | 'prologue' | 'rest' | 'table' } {
    const { at, pack, run, campaign: c } = room;
    if (at === 'tale') return { id: !run!.done.length && !isBlank(pack!.campaign?.prologue) ? 'prologue' : hasCamp(pack!) && run!.done.length ? 'rest' : 'table' };
    return { id: !c ? 'table' : c.region || c.world ? 'vale' : 'camp' };
  }

  /** Whether the page that is up still has something to show: while the line was cut, the others may have left the stairs it stood on. */
  private stands(room: Shown): boolean {
    const { id } = this.view.screen;
    switch (id) {
      case 'descend':
        return stairs(room) !== null;
      case 'again':
        return Boolean(room.campaign && mayBeginAgain(room.campaign));
      case 'prologue':
      case 'epilogue':
        return Boolean(room.pack && room.run);
      case 'rest':
        return room.at === 'tale' && chapterNow(room) >= 0;
      default:
        return true;
    }
  }

  /** The company on the map (vale/useJourney.ts). */
  get follow(): Followed {
    const { map } = this;
    return {
      go: (to) => void this.order({ o: 'journey', to }),
      settle: (choice) => void this.order({ o: 'camp', a: { t: 'settle', choice } }),
      next: map.next,
      listen: map.listen,
      show: (campaign) => {
        if (this.map !== map) return;
        this.set({ campaign });
        const last = this.owed.splice(0, this.owed.findIndex((o) => o.campaign === campaign) + 1).at(-1);
        if (last && this.owed.length) this.shown(last.rev);
        else this.caughtUp();
      },
    };
  }

  /** The board has shown the quest's last step. */
  ended = (end: QuestEnd) => {
    const { screen } = this.view;
    if (screen.id !== 'quest') return;
    this.finished = screen.quest.id;
    // (the host has counted every step, this device perhaps not)
    const over = this.room?.over;
    if (over?.state.questId === end.state.questId) end = questEnd(over.state, screen.quest.startGold, over.tally);
    this.results(end, screen.quest.campaign, screen.quest.of);
  };
  private results(end: QuestEnd, before: Campaign, of: QuestOf) {
    const { room } = this;
    if (of.tale && room?.pack) activateFor(room.pack, end.state.questId);
    // (a walk through a village has no results)
    if (questById(end.state.questId).peaceful && (!of.tale || end.won)) return of.tale ? this.afterTale() : this.go({ id: 'vale' });
    const { over, book } = room ?? {};
    this.go({ id: 'results', end, before, of, ...(over?.written && book ? { written: { ...over.written, book } } : {}) });
  }
  /** From the results, back to where the company set out from. */
  after = (before: Campaign, questId: string) => {
    // (nobody turns a shared screen's pages: it waits on the stairs with the others)
    if (this.role === 'display' && this.room && stairs(this.room)) return this.go({ id: 'descend' });
    this.go({ id: fromMap(before, questId) ? 'vale' : 'camp' });
  };
  /** From a chapter's results: to the scenario's camp, its next chapter, or its last page. */
  afterTale = () => {
    const { room } = this;
    if (room?.pack && room.run?.over && room.pack.chapters.length > 1) return this.go({ id: 'epilogue' });
    if (this.role === 'display' && (!room || this.home(room).id === 'table')) return;
    if (room?.at === 'tale') this.goOn();
    else this.go({ id: 'tales' });
  };

  /** Everything up to `rev` has been shown here. */
  shown = (rev: number) => this.link.say({ m: 'seen', rev });
  /** Between two quests all there is to show is on the screen, but for the walks the map has not come to. */
  private caughtUp() {
    if (this.room && this.view.screen.id !== 'quest' && !this.owed.length) this.shown(this.room.rev);
  }
  /** Nobody can see this page now: nobody has to wait for it. */
  unseen = () => this.room && this.shown(this.room.rev);

  // ---------------------------------------------------------------- beside a shared screen

  private early(rev: number): boolean {
    const { line, seen } = this.link.state;
    return this.role === 'pad' && line === 'open' && seen !== null && seen < rev;
  }
  /** Until the shared screens have shown the table's turn `rev`: a phone never tells how the dice fell before they lie. */
  ready = (rev: number): Promise<void> | null =>
    this.early(rev)
      ? new Promise((done) => {
          const wait = { rev, done };
          this.waits.push(wait);
          setTimeout(() => {
            this.waits = this.waits.filter((w) => w !== wait);
            done();
          }, PATIENCE);
        })
      : null;
  private release() {
    const due = this.waits.filter((w) => !this.early(w.rev));
    this.waits = this.waits.filter((w) => !due.includes(w));
    for (const w of due) w.done();
  }

  private hear(news: News, was: Shown, now: Shown) {
    // (nobody sees this page: the others need not wait for it)
    if (this.role !== 'pad' && typeof document !== 'undefined' && document.hidden) this.shown(now.rev);
    // (beside a quest a shared screen has nothing to show, and would never say that it has: a journey stops, somebody reads the logbook)
    const aside = was.quest !== null && now.quest !== null && !ON_BOARD.has(news.n);
    if (this.role !== 'pad' || aside || AT_ONCE.has(news.n)) return this.turn(news, was, now);
    this.behind.push({ rev: ON_BOARD.has(news.n) ? 0 : now.rev, go: () => this.turn(news, was, now) });
    if (this.behind.length === 1) void this.tellOn();
  }
  private async tellOn() {
    for (let next = this.behind[0]; next; next = this.behind[0]) {
      const wait = this.ready(next.rev);
      if (wait) await wait;
      // (the line was cut meanwhile: the table was told whole)
      if (this.behind[0] !== next) return;
      next.go();
      this.behind.shift();
    }
  }

  // ---------------------------------------------------------------- what the table tells

  private toQuest(room: Shown, fresh: boolean) {
    const { id, state, log, tally, startGold } = room.quest!;
    const company = companyOut(room);
    const of = questOf(room);
    if (of.tale) activateFor(room.pack!, state.questId);
    else deactivateCustomScenario();
    const quest: QuestUp = { id, start: state, campaign: company, of, feed: questFeed(), startGold, fresh, resume: { state, log, tally, startGold, savedAt: 0 } };
    this.set({ screen: { id: 'quest', quest }, campaign: companyOf(room), road: null, later: false, mark: null });
    this.ahead = null;
    this.owed = [];
    this.shown(room.rev);
  }

  /** The table as it is now: at the start, and after a line that was cut. */
  private sync(room: Shown | null) {
    const { screen } = this.view;
    // (nor has whoever just sat down shown anything yet)
    const first = this.at !== (room?.id ?? null);
    this.at = this.link.state.you || this.role === 'display' ? (room?.id ?? null) : null;
    if (first) {
      this.finished = null;
      this.putOff(false);
    }
    this.ahead = null;
    this.behind = [];
    const watches = this.role === 'display';
    lendBook(room?.book ?? null);
    if (!room || (!this.link.state.you && !watches)) return this.go({ id: 'table' });
    this.clearMap();
    const moved = this.with !== '' && this.with !== this.whose(room);
    this.with = this.whose(room);
    this.set({ campaign: companyOf(room), mapKey: this.view.mapKey + 1, road: null });
    if (screen.id === 'quest' && !first) {
      const { quest } = screen;
      if (room.quest?.id === quest.id) return quest.feed.leap({ rev: room.rev, state: room.quest.state, events: null, log: room.quest.log, tally: room.quest.tally });
      if (room.quest) return this.toQuest(room, false);
      // it ended without this device
      if (room.over?.state.questId === quest.start.questId) return this.results(questEnd(room.over.state, quest.startGold, room.over.tally), quest.campaign, quest.of);
      return this.go(this.home(room));
    }
    if (room.quest && (watches || (this.mine.length && (first || screen.id !== 'table')))) return this.toQuest(room, false);
    if (first || !companyOf(room)) this.go(watches && companyOf(room) && gathered(room) ? this.home(room) : { id: 'table' });
    else if ((moved && screen.id !== 'table') || !this.stands(room)) this.go(this.home(room));
    this.caughtUp();
  }

  private turn(news: News, was: Shown, now: Shown) {
    const { screen } = this.view;
    const { you } = this.link.state;
    if (now.book !== was.book) lendBook(now.book);
    if (news.n === 'chosen') this.chosen = now.rev;
    const everybody = this.chosen === now.rev - 1;
    const words = newsWords(news, was, now, this.role === 'display' ? '' : you, everybody, this.link.state.packs);
    if (words) this.say(words);

    this.with = this.whose(now);
    if (companyOf(was) !== companyOf(now) && companyOf(now)) this.company(news, was, now);
    if (this.role === 'display') this.lookUp(news, now);
    // (on the board every step says for itself that it has been shown)
    this.caughtUp();

    switch (news.n) {
      case 'setOut':
        // (somebody who only watches the table, and has no hero, watches the quest too)
        return this.toQuest(now, true);
      case 'quest':
      case 'undo':
      case 'look': {
        const step = stepOf(news, now);
        if (screen.id === 'quest' && step) screen.quest.feed.push(step);
        return;
      }
      case 'over':
        // (on the board, once its last step has been shown: `ended`; a phone may be told of it only after that, and have turned the page)
        if (screen.id !== 'quest' && now.over && was.quest?.id !== this.finished) this.results(questEnd(now.over.state, was.quest?.startGold ?? 0, now.over.tally), companyOut(was), questOf(was));
        return;
      case 'abandoned':
        if (screen.id !== 'quest') return;
        if (screen.quest.of.day) return this.go({ id: this.role === 'display' ? this.home(now).id : 'daily' });
        return this.go({ id: screen.quest.of.tale ? this.home(now).id : fromMap(screen.quest.campaign, screen.quest.start.questId) ? 'vale' : 'camp' });
      case 'tale':
      case 'turned':
        return this.go(this.home(now));
      case 'began':
        return this.go({ id: 'opening' });
      case 'mark':
        return this.set({ mark: { id: ++this.count, by: news.by, at: news.at } });
    }
  }

  /** A shared screen has nobody to turn its pages: it goes where the company is. */
  private lookUp(news: News, now: Shown) {
    const { id } = this.view.screen;
    if (!companyOf(now) || now.quest || id === 'quest' || id === 'vale' || id === 'camp') return;
    if (news.n === 'camp' ? MOVES.has(news.a.t) : id === 'table' && news.n === 'came' && gathered(now)) this.go(this.home(now));
  }

  /** The company did something: shown at once, but on the map, where one thing comes after the other. */
  private company(news: News, was: Shown, now: Shown) {
    const { screen } = this.view;
    this.ahead = null;
    const before = companyOf(was);
    const campaign = companyOf(now)!;
    if (news.n === 'camp' && before) {
      const { a, ok, gains } = news;
      if (a.t === 'road' && a.choice) this.set({ road: { before, told: { choice: a.choice, ok, gains: gains as RoadTold['gains'] } } });
      if (screen.id === 'vale') {
        this.owed.push({ campaign, rev: now.rev });
        return this.map.push({ a, ok, gains, was: before, now: campaign });
      }
    }
    if (screen.id === 'vale') this.owed.push({ campaign, rev: now.rev });
    if (screen.id === 'vale') this.map.leap({ a: null, ok: true, gains: [], was: before ?? campaign, now: campaign });
    else this.set({ campaign });
  }

  putOff = (later: boolean) => this.set({ later });
  roadRead = () => this.set({ road: null });
}
