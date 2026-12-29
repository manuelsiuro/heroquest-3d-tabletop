// One player's place at a table of several, without a line of React: the link to the host, the screen
// this device is on, and what of the table's news it has still to show. The screens read `view`, which
// is a new object whenever something changed.

import type { OrderId } from '../../content/orders';
import { questById } from '../../content/quests';
import type { PlaceId } from '../../content/world/places';
import { campStep, type CampDo } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import { fromMap } from '../../engine/journey';
import type { GameState, HeroClass } from '../../engine/types';
import { lendBook, type Written } from '../../game/book';
import type { QuestSave } from '../../game/saves';
import { Feed, questFeed, stepOf } from '../../table/feed';
import { Link, type LinkState } from '../../table/link';
import type { Shown } from '../../table/protocol';
import { heroesOf } from '../../table/seats';
import type { News, Order } from '../../table/types';
import { asks } from '../../table/votes';
import type { RoadTold } from '../camp/Road';
import { questEnd, type QuestEnd } from '../screens/game/questEnd';
import type { CampTurn, Followed } from '../vale/useJourney';
import { t } from '../../i18n';
import { newsWords } from './words';

export type LanScreen =
  | { id: 'table' }
  | { id: 'opening' }
  | { id: 'camp' }
  | { id: 'market'; back?: 'vale' | 'again'; order?: OrderId }
  | { id: 'vale'; to?: PlaceId }
  | { id: 'ending'; story?: number }
  | { id: 'again' }
  | { id: 'journal'; back: 'camp' | 'vale' }
  | { id: 'descend'; questId: string }
  | { id: 'quest'; quest: QuestUp }
  | { id: 'results'; end: QuestEnd; before: Campaign; written?: Written };

/** The quest on this device's board. */
export interface QuestUp {
  id: number;
  start: GameState;
  /** The company as it set out. */
  campaign: Campaign;
  feed: Feed;
  startGold: number;
  /** Come back to, or joined, half way. */
  resume: QuestSave;
  fresh: boolean;
}

export interface Mark {
  id: number;
  by: string;
  at: { x: number; y: number } | { place: PlaceId };
}

export interface View {
  link: LinkState;
  screen: LanScreen;
  /** The company as this device shows it: on the map it may be some steps behind the table's. */
  campaign: Campaign | null;
  /** Another company on the map than a moment ago: it is built anew. */
  mapKey: number;
  /** What the company chose on the road, and what came of it, still to be read; `before`: as it was then. */
  road: { before: Campaign; told: RoadTold } | null;
  /** The last thing to say in a word. */
  note: { id: number; words: string } | null;
  mark: Mark | null;
}

const mapFeed = () => new Feed<CampTurn>((turn) => ({ ...turn, a: null }));

export class LanSession {
  view: View;
  readonly link: Link;
  private told = new Set<() => void>();
  private map = mapFeed();
  private count = 0;
  /** The turn in which the company last chose something: what came of it is for everybody to read. */
  private chosen = -1;
  /** The table sat at: its host may open another. */
  private at: string | null = null;
  /** The company with what this player asked for just now, until the host has answered. */
  private ahead: Campaign | null = null;

  constructor(o: { url: string; code: string; device?: string; keep(device: string): void }) {
    this.link = new Link({
      ...o,
      role: 'classic',
      onState: (link) => {
        if (this.view) this.set({ link });
      },
      onTable: (room) => this.sync(room),
      onTurn: (news, was, now) => this.turn(news, was, now),
      onRefused: (why) => this.say(t(why)),
    });
    this.view = { link: this.link.state, screen: { id: 'table' }, campaign: null, mapKey: 0, road: null, note: null, mark: null };
  }

  listen = (f: () => void) => {
    this.told.add(f);
    return () => void this.told.delete(f);
  };
  look = () => this.view;
  close() {
    lendBook(null);
    this.link.close();
  }

  private set(change: Partial<View>) {
    this.view = { ...this.view, ...change };
    for (const f of this.told) f();
  }
  private say(words: string) {
    this.set({ note: { words, id: ++this.count } });
  }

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
    void this.order({ o: 'camp', a });
    if (together) return nothing;
    this.ahead = out.campaign;
    return out;
  };

  /** Whether an order is put to the company first. */
  private asked = (order: Order): boolean => Boolean(this.room && this.room.here.length > 1 && asks(this.room, order));

  go = (screen: Exclude<LanScreen, { id: 'quest' }>) => {
    // (the map is up already: it only looks elsewhere)
    if (screen.id === 'vale' && this.view.screen.id === 'vale') return this.set({ screen });
    // (what was still to be shown is not: the next screen starts from how things are)
    this.map = mapFeed();
    this.ahead = null;
    this.set({ screen, campaign: this.room?.campaign ?? this.view.campaign, mapKey: this.view.mapKey + 1, ...(screen.id === 'camp' || screen.id === 'vale' ? {} : { road: null }) });
    this.seen();
  };

  /** To the quest under way, or to the company's camp or map. */
  goOn = () => {
    const { room } = this;
    if (room?.quest) this.toQuest(room, false);
    else if (room?.campaign) this.go(this.home(room.campaign));
  };
  /** The land's map is where a company is at home, but for Harrow Vale's before it has set out on it. */
  private home = (c: Campaign): LanScreen & { id: 'vale' | 'camp' } => ({ id: c.region || c.world ? 'vale' : 'camp' });

  /** The company on the map (vale/useJourney.ts). */
  get follow(): Followed {
    const { map } = this;
    return {
      go: (to) => void this.order({ o: 'journey', to }),
      settle: (choice) => void this.order({ o: 'camp', a: { t: 'settle', choice } }),
      next: map.next,
      listen: map.listen,
      show: (campaign) => this.map === map && this.set({ campaign }),
    };
  }

  /** The board has shown the quest's last step. */
  ended = (end: QuestEnd) => {
    const { screen } = this.view;
    if (screen.id !== 'quest') return;
    this.results(end, screen.quest.campaign);
  };
  private results(end: QuestEnd, before: Campaign) {
    // (a walk through a village has no results)
    if (questById(end.state.questId).peaceful) return this.go({ id: 'vale' });
    const { over, book } = this.room ?? {};
    this.go({ id: 'results', end, before, ...(over?.written && book ? { written: { ...over.written, book } } : {}) });
  }
  /** From the results, back to where the company set out from. */
  after = (before: Campaign, questId: string) => this.go({ id: fromMap(before, questId) ? 'vale' : 'camp' });

  /** Everything up to `rev` has been shown here. */
  shown = (rev: number) => this.link.say({ m: 'seen', rev });
  private seen = () => this.room && this.shown(this.room.rev);

  // ---------------------------------------------------------------- what the table tells

  private toQuest(room: Shown, fresh: boolean) {
    const { id, state, log, tally, startGold } = room.quest!;
    const quest: QuestUp = { id, start: state, campaign: room.campaign!, feed: questFeed(), startGold, fresh, resume: { state, log, tally, startGold, savedAt: 0 } };
    this.set({ screen: { id: 'quest', quest }, campaign: room.campaign, road: null, mark: null });
    this.ahead = null;
  }

  /** The table as it is now: at the start, and after a line that was cut. */
  private sync(room: Shown | null) {
    const { screen } = this.view;
    const first = this.at !== (room?.id ?? null);
    this.at = room?.id ?? null;
    this.ahead = null;
    lendBook(room?.book ?? null);
    if (!room || !this.link.state.you) return this.go({ id: 'table' });
    this.map = mapFeed();
    this.set({ campaign: room.campaign, mapKey: this.view.mapKey + 1, road: null });
    if (screen.id === 'quest' && !first) {
      const { quest } = screen;
      if (room.quest?.id === quest.id) return quest.feed.leap({ rev: room.rev, state: room.quest.state, events: null });
      if (room.quest) return this.toQuest(room, false);
      // it ended without this device
      if (room.over?.state.questId === quest.start.questId) return this.results(questEnd(room.over.state, quest.startGold, room.over.tally), quest.campaign);
      return this.go(this.home(room.campaign!));
    }
    if (room.quest && this.mine.length && (first || screen.id !== 'table')) return this.toQuest(room, false);
    if (first || !room.campaign) this.go({ id: 'table' });
    this.seen();
  }

  private turn(news: News, was: Shown, now: Shown) {
    const { screen } = this.view;
    const { you } = this.link.state;
    if (now.book !== was.book) lendBook(now.book);
    if (news.n === 'chosen') this.chosen = now.rev;
    // (on the board every step says for itself that it has been shown)
    if (screen.id !== 'quest') this.seen();

    const everybody = this.chosen === now.rev - 1;
    const words = newsWords(news, was, now, you, everybody);
    if (words) this.say(words);

    if (was.campaign !== now.campaign && now.campaign) this.company(news, was, now);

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
        // (on the board, once its last step has been shown: `ended`)
        if (screen.id !== 'quest' && now.over) this.results(questEnd(now.over.state, was.quest?.startGold ?? 0, now.over.tally), { ...was.campaign!, party: now.over.before });
        return;
      case 'abandoned':
        return screen.id === 'quest' ? this.go({ id: fromMap(screen.quest.campaign, screen.quest.start.questId) ? 'vale' : 'camp' }) : undefined;
      case 'began':
        return this.go({ id: 'opening' });
      case 'mark':
        return this.set({ mark: { id: ++this.count, by: news.by, at: news.at } });
    }
  }

  /** The company did something: shown at once, but on the map, where one thing comes after the other. */
  private company(news: News, was: Shown, now: Shown) {
    const { screen } = this.view;
    this.ahead = null;
    const before = was.campaign;
    const campaign = now.campaign!;
    if (news.n === 'camp' && before) {
      const { a, ok, gains } = news;
      if (a.t === 'road' && a.choice) this.set({ road: { before, told: { choice: a.choice, ok, gains: gains as RoadTold['gains'] } } });
      if (screen.id === 'vale') return this.map.push({ a, ok, gains, was: before, now: campaign });
    }
    if (screen.id === 'vale') this.map.leap({ a: null, ok: true, gains: [], was: before ?? campaign, now: campaign });
    else this.set({ campaign });
  }

  roadRead = () => this.set({ road: null });
}
