// Everything a company can do between two quests, each as a small piece of data: what a screen asks
// for, and what a table of several players sends to its host (./step.ts carries them out).

import type { BlessingId } from '../../content/blessings';
import type { FireId } from '../../content/fireside';
import type { FindId } from '../../content/finds/finds';
import type { FindSlot } from '../../content/finds/powers';
import type { OrderId } from '../../content/orders';
import type { OathId } from '../../content/reckoning';
import type { RoadChoice } from '../../content/road';
import type { TraderId } from '../../content/traders';
import type { PlaceId } from '../../content/world/places';
import type { FireWay } from '../fireside';
import type { ForgeKind } from '../gear';
import type { Difficulty, Goods, HeroClass, RiseStat, School, SpellId, TalentId, TrinketId } from '../types';

/** What one hero does with what is theirs. */
export type HeroAction = { hero: HeroClass } & (
  | { t: 'wear' | 'breakDown'; id: FindId }
  | { t: 'shed'; slot: FindSlot }
  | { t: 'give'; to: HeroClass; id: FindId }
  | { t: 'giveGold'; to: HeroClass; n: number }
  /** These finds are new to them no more. */
  | { t: 'look'; ids: readonly FindId[] }
  /** `key`: the offer's, of what this trader has for sale at this depth. */
  | { t: 'buy'; trader: TraderId; depth: number; key: string }
  | { t: 'sell'; trader: TraderId; goods: Goods }
  | { t: 'sellValuables'; trader: TraderId }
  | { t: 'forge'; kind: ForgeKind }
  | { t: 'heal' | 'retrain' }
  | { t: 'schools'; schools: School[] }
  | { t: 'spells'; school: School; ids: SpellId[] }
  /** A choice of their levels. */
  | { t: 'choose'; gain: RiseStat | TalentId }
  /** The trinket a boss left them (null: declined). */
  | { t: 'trinket'; pick: TrinketId | null }
  /** The company's order, made for them. */
  | { t: 'order'; id: OrderId }
);

/** What the company does as one. */
export type CompanyAction =
  | { t: 'bless'; id: BlessingId }
  | { t: 'goal'; id: OrderId | null }
  /** The scene on the road to the next quest (null: walks on). */
  | { t: 'road'; choice: RoadChoice | null }
  | { t: 'talk'; id: FireId; way?: FireWay }
  | { t: 'difficulty'; to: Difficulty }
  | { t: 'layDown'; id: OathId }
  /** The last word of the land's story. */
  | { t: 'ledger'; way: string }
  /** The logbook is read (`facts`: those of a quest under way). */
  | { t: 'read'; facts?: readonly string[] }
  // on the land's map
  | { t: 'walk'; to: PlaceId }
  /** Whom it met (null: walks on). */
  | { t: 'settle'; choice: RoadChoice | null }
  /** Slips away from an ambush; camps by the road; sleeps under a roof; buys a meal; has the village's work done; does the place's deed; has the map explained. */
  | { t: 'flee' | 'rest' | 'sleep' | 'meal' | 'build' | 'deed' | 'told' };

export type CampAction = HeroAction | CompanyAction;
