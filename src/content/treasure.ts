/**
 * The treasure deck. Card ids are i18n keys under `card.<id>`; numbers come from here.
 * The deck is shuffled with the quest's seed and reshuffled when it runs out.
 */
export interface CardDef {
  id: string;
  gold?: number;
  draught?: boolean;
  holyWater?: boolean;
  damage?: number;
  wanderer?: boolean;
  empty?: boolean;
}

export const CARDS: CardDef[] = [
  { id: 'coins_small', gold: 15 },
  { id: 'coins_small', gold: 15 },
  { id: 'coins', gold: 25 },
  { id: 'coins', gold: 25 },
  { id: 'coins', gold: 25 },
  { id: 'purse', gold: 40 },
  { id: 'purse', gold: 40 },
  { id: 'gem', gold: 60 },
  { id: 'jewel', gold: 100 },
  { id: 'draught', draught: true },
  { id: 'draught', draught: true },
  { id: 'holy_water', holyWater: true },
  { id: 'ash_vent', damage: 1 },
  { id: 'falling_stones', damage: 1 },
  { id: 'wanderer', wanderer: true },
  { id: 'wanderer', wanderer: true },
  { id: 'wanderer', wanderer: true },
  { id: 'nothing', empty: true },
  { id: 'nothing', empty: true },
  { id: 'nothing', empty: true },
  { id: 'nothing', empty: true },
  { id: 'coins_small', gold: 15 },
  { id: 'relic_shard', gold: 75 },
  { id: 'nothing', empty: true },
];

export const cardByIndex = (i: number) => CARDS[i];
