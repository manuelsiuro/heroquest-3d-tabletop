// A table of several players: who sits at it, what they play, what they ask for and what they are told.
// Everything here is plain data, so it goes through the network and into a save as it is.

import type { FindId } from '../content/finds/finds';
import type { OathId } from '../content/reckoning';
import type { PlaceId } from '../content/world/places';
import type { RegionId } from '../content/world/region';
import type { CampAction } from '../engine/camp/actions';
import type { CampResult } from '../engine/camp/step';
import type { Campaign } from '../engine/campaign';
import type { Tally } from '../engine/tally';
import type { Action, DelveMutator, Difficulty, GameEvent, GameState, HeroClass, PartyHero } from '../engine/types';
import type { Book, Written } from '../game/book';
import type { LocaleText, ScenarioPack } from '../scenario/pack';
import type { ScenarioRun } from '../scenario/run';
import type { LogLine } from '../ui/chronicle';

export type PlayerId = string;

export const COLOURS = ['ember', 'sky', 'moss', 'violet', 'gold', 'rose'] as const;
export type Colour = (typeof COLOURS)[number];

/** Said with one tap, and read by each in their own language (`lan.say.*`). */
export const PHRASES = ['yes', 'no', 'wait', 'go', 'help', 'behind', 'heal', 'thanks', 'sorry', 'well', 'together', 'careful'] as const;
export type Phrase = (typeof PHRASES)[number];

export interface Player {
  id: PlayerId;
  name: string;
  colour: Colour;
}

/** What somebody asks the table for. */
export type Order =
  /** Takes a hero nobody has, gives one of theirs away (null: to nobody), or, of the leader, lends one whose player is gone. */
  | { o: 'seat'; hero: HeroClass; to: PlayerId | null }
  | { o: 'lead'; to: PlayerId }
  /** Somebody who is gone and will not be back: their heroes are free again. */
  | { o: 'drop'; id: PlayerId }
  | { o: 'begin'; region: RegionId; difficulty: Difficulty }
  // in a quest
  | { o: 'act'; hero: HeroClass; a: Action }
  | { o: 'look'; hero: HeroClass; ids: FindId[] }
  /** The companions act now, before the players' heroes who still can. */
  | { o: 'ahead' }
  /** Takes back one's own walk, if nobody did anything since. */
  | { o: 'undo' }
  /** Stops the company's journey, on the board or on the map. */
  | { o: 'halt' }
  | { o: 'abandon' }
  // between two quests
  | { o: 'camp'; a: CampAction }
  | { o: 'journey'; to: PlaceId }
  | { o: 'setOut'; quest: string; onMap?: boolean; mutators?: DelveMutator[] }
  | { o: 'again'; oaths: OathId[]; region: RegionId }
  // beside the story
  /** Today's vault, with the day's company. */
  | { o: 'daily'; day: string }
  /** A scenario from its beginning, with the company it is made for, or with a copy of the table's (`own`; a single chapter always). */
  | { o: 'tale'; pack: string; own?: boolean; difficulty?: Difficulty }
  /** The scenario's next chapter. */
  | { o: 'chapter' }
  /** Back to the story, or to the scenario put aside. */
  | { o: 'turn'; to: Playing }
  // a question to the company
  /** Is for one of its answers (null: for none). `of`: which question (its `since`): an answer that comes late is not one to the next. */
  | { o: 'pick'; option: number | null; of?: number }
  /** The leader's word, when the company cannot agree or somebody does not answer. */
  | { o: 'decide'; option: number | null; of?: number }
  // words
  | { o: 'say'; text: string }
  | { o: 'phrase'; id: Phrase }
  /** "Look here": a tile of the board. */
  | { o: 'mark'; at: { x: number; y: number } };

/** What the host itself tells the table. */
export type HostOrder =
  | { h: 'join'; player: Player }
  | { h: 'came' | 'left'; id: PlayerId }
  /** The last leg of a journey has been seen: the next. */
  | { h: 'onward' }
  /** What a companion does. */
  | { h: 'companion'; hero: HeroClass; a: Action }
  /** Time goes by: a question may be over, a player gone too long. */
  | { h: 'tick' };

/** One answer to a question, and who it came from: it is done in their name. */
export interface Choice {
  order: Order;
  by: PlayerId;
}

/** What the company is asked: the first who wants something opens the question, the others are for it, for something else, or for nothing. */
export interface Vote {
  /** Which question: two answers to the same one are for the company to choose between (`lan.vote.<ask>`). */
  ask: string;
  options: Choice[];
  /** Who opened it. */
  by: PlayerId;
  picks: Record<PlayerId, number | null>;
  since: number;
  /** When it is over even if somebody has not answered. */
  closes?: number;
}

/** Which company the table is with. */
export const PLAYINGS = ['land', 'tale'] as const;
export type Playing = (typeof PLAYINGS)[number];

/** A scenario the host has, as the devices are told of it. */
export interface PackNote {
  id: string;
  title: LocaleText;
  author: string;
  about: LocaleText;
  chapters: number;
  foes: number;
  /** The victories its own company comes with. */
  past: number;
  /** It cannot be played as it is. */
  faulty?: true;
}

export interface ChatLine {
  id: number;
  at: number;
  by: PlayerId;
  text?: string;
  phrase?: Phrase;
}

export interface Quest {
  /** Its own: the same board begun again is another quest. */
  id: number;
  state: GameState;
  log: LogLine[];
  tally: Tally;
  /** It is that day's vault. */
  day?: string;
  /** The company's gold as it set out. */
  startGold: number;
  /** A walk that can be taken back, and by whom. */
  undo?: { by: PlayerId; state: GameState };
  /** The round in which the companions were sent ahead. */
  ahead?: number;
  /** The company walks together to a far place, leg after leg. */
  travel?: { hero: HeroClass; x: number; y: number; by: PlayerId };
}

/** How the last quest ended, for the results. */
export interface QuestOver {
  state: GameState;
  won: boolean;
  gold: number;
  tally: Tally;
  before: PartyHero[];
  written?: Omit<Written, 'book'>;
  day?: string;
  /** It was a chapter of the scenario. */
  tale?: true;
}

export interface Room {
  v: 1;
  id: string;
  name: string;
  /** Counts what happened at the table. */
  rev: number;
  players: Player[];
  /** Whose each hero is, for good. Nobody's: a companion, played by the host. */
  seats: Record<HeroClass, PlayerId | null>;
  /** Heroes lent while their player is away, to another or to the host (`COMPANION`). */
  lent: Partial<Record<HeroClass, PlayerId>>;
  /** Nobody yet: the first who sits down. */
  leader: PlayerId | null;
  /** Who is here now; when the others left. */
  here: PlayerId[];
  left: Record<PlayerId, number>;
  /** None yet: the company is still being chosen. */
  campaign: Campaign | null;
  /** The last scenario played, and how far its company came; both or neither. */
  pack: ScenarioPack | null;
  run: ScenarioRun | null;
  /** Whose company the table is with now. */
  at: Playing;
  quest: Quest | null;
  over: QuestOver | null;
  /** The rest of a journey on the map, for after a meeting on it. */
  way: PlaceId[];
  vote: Vote | null;
  chat: ChatLine[];
  /** The company's book of creatures, finds and deeds. */
  book: Book;
  /** The last orders of each player already carried out: one sent twice counts once. */
  done: Record<PlayerId, string[]>;
}

/** What happened, for each screen to show in its own way. */
export type News =
  | { n: 'join' | 'came' | 'left'; id: PlayerId }
  | { n: 'seat' | 'lead' | 'dropped' | 'began' | 'undo' | 'halt' | 'ahead' | 'abandoned' | 'over' }
  /** The host plays the heroes of somebody who has been gone long. */
  | { n: 'cover'; id: PlayerId }
  /** A scenario begins; the table goes back to its story, or to the scenario. */
  | { n: 'tale' | 'turned' }
  | { n: 'quest'; by: PlayerId; hero: HeroClass; a: Action; events: GameEvent[] }
  | { n: 'look' }
  | ({ n: 'camp'; by: PlayerId; a: CampAction } & Omit<CampResult, 'campaign'>)
  | { n: 'setOut'; quest: string }
  | { n: 'asked' }
  /** The company chose (null: nothing); `failed`: it could not be done after all (an i18n key). */
  | { n: 'chosen'; ask: string; option: Order | null; failed?: string }
  | { n: 'said' }
  | { n: 'mark'; by: PlayerId; at: { x: number; y: number } };

/** One thing after the other: the table after it, and what it was. */
export interface Turn {
  room: Room;
  news: News;
}

/** `error`: an i18n key; nothing happened then. */
export interface RoomResult {
  turns: Turn[];
  error?: string;
}
