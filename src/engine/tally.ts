// What each hero did in a quest, counted from its events as they happen: for the results' best
// moments and the company's book (game/book.ts). Never part of the game's state.

import { HERO_ORDER, type GameEvent, type GameState, type HeroClass, type MonsterType } from './types';

export const FEATS = ['slain', 'dealt', 'blow', 'blocked', 'healed', 'raised', 'spells', 'traps', 'gold'] as const;
export type Feat = (typeof FEATS)[number];

export interface HeroTally extends Record<Feat, number> {
  taken: number;
  falls: number;
}

export interface Tally {
  /** Counted from the middle of a quest (a save older than the count): what came before is not known. */
  partial?: true;
  /** Which game it is of, the same in every tab that plays it (absent: a table's, or a save older than this). */
  game?: string;
  heroes: Record<HeroClass, HeroTally>;
  /** Kinds of foes the company felled, and how many of each. */
  felled: Partial<Record<MonsterType, number>>;
  bosses: number;
  /** The most foes one hero felled in a turn. */
  streak: number;
  /** Heroes brought home on the others' shoulders. */
  carried: number;
}

const none = (): HeroTally => ({ slain: 0, dealt: 0, blow: 0, blocked: 0, healed: 0, raised: 0, spells: 0, traps: 0, gold: 0, taken: 0, falls: 0 });

export const newTally = (): Tally => ({
  heroes: Object.fromEntries(HERO_ORDER.map((c) => [c, none()])) as Record<HeroClass, HeroTally>,
  felled: {},
  bosses: 0,
  streak: 0,
  carried: 0,
});

/** Adds a step's events, in place. `s`: the state after the step. */
export function tally(tl: Tally, events: readonly GameEvent[], s: GameState) {
  const of = (c: HeroClass) => tl.heroes[c];
  // whose doing a wound with no name on it is: the hero who acts, on the heroes' turn
  let doer: HeroClass | null = null;
  let heroes = true;
  const hit = (c: HeroClass, n: number) => {
    of(c).dealt += n;
    of(c).blow = Math.max(of(c).blow, n);
  };
  for (const e of events) {
    if ('hero' in e && e.hero && e.t !== 'down' && e.t !== 'raise') doer = e.hero;
    switch (e.t) {
      case 'phase':
        doer = null;
        heroes = false;
        break;
      case 'explode':
      case 'chandelier':
        // on the heroes' turn, the one who acts set it off
        if (heroes) doer ??= s.active;
        break;
      case 'attack':
        if (e.from.kind === 'hero') {
          doer = e.from.id;
          if (e.to.kind === 'monster' && e.damage > 0) hit(e.from.id, e.damage);
        } else if (e.to.kind === 'hero') {
          of(e.to.id).blocked += Math.min(e.blocks, e.hits);
          of(e.to.id).taken += e.damage;
        }
        break;
      case 'damage':
        if (e.to.kind === 'hero') of(e.to.id).taken += e.amount;
        else if (e.to.kind === 'monster' && doer) hit(doer, e.amount);
        break;
      case 'death': {
        if (e.who.kind !== 'monster') break;
        const id = e.who.id;
        const m = s.monsters.find((x) => x.id === id);
        if (!m) break;
        tl.felled[m.type] = (tl.felled[m.type] ?? 0) + 1;
        if (m.boss) tl.bosses++;
        if (e.by) of(e.by).slain++;
        tl.streak = Math.max(tl.streak, e.streak ?? 1);
        break;
      }
      case 'heal':
        // a remedy is the drinker's own doing; a spell or a find, the hero's who acts
        if (e.cause === 'spell' || e.cause === 'item') of(doer ?? e.to).healed += e.amount;
        break;
      case 'down':
        of(e.hero).falls++;
        break;
      case 'raise':
        if (e.by) of(e.by).raised++;
        else tl.carried++;
        break;
      case 'cast':
        of(e.hero).spells++;
        break;
      case 'found':
        of(e.hero).traps += e.traps + e.secrets;
        break;
      case 'disarm':
        of(e.hero).traps++;
        break;
      case 'gather':
        of(e.hero).gold += e.gold;
        break;
    }
  }
}

/** How much of each feat is worth telling: the more times over this, the better the story. */
const PAR: Record<Feat, number> = { slain: 3, dealt: 12, blow: 4, blocked: 8, healed: 5, raised: 0.8, spells: 8, traps: 2.5, gold: 70 };

/** Each hero's best moment, no two alike (null: a quiet quest). */
export function bestMoments(tl: Tally): Record<HeroClass, { feat: Feat; n: number } | null> {
  const out = Object.fromEntries(HERO_ORDER.map((c) => [c, null])) as Record<HeroClass, { feat: Feat; n: number } | null>;
  const all = HERO_ORDER.flatMap((c) => FEATS.map((feat) => ({ c, feat, n: tl.heroes[c][feat] })))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n / PAR[b.feat] - a.n / PAR[a.feat]);
  const told = new Set<Feat>();
  for (const { c, feat, n } of all) {
    if (out[c] || told.has(feat)) continue;
    out[c] = { feat, n };
    told.add(feat);
  }
  return out;
}
