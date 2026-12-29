// The end of a campaign: what the company decides once its last chapter is won (Harrow Vale: about the
// king's ledger, by whose name the functions still go), and the epilogue its facts make (content/ending.ts,
// each land's `ending`).

import { FULL_PURSE, OPENING_AGAIN, type EndingCard, type EndingLine } from '../content/ending';
import type { PlaceId } from '../content/world/places';
import type { RegionId } from '../content/world/region';
import { regionIn, REGIONS } from '../content/world/regions';
import { openingKey } from '../content/world/regions/keys';
import { companyGold, sidesWon, type Campaign } from './campaign';
import { settledBonds } from './fireside';
import { holds } from './folk';
import { withWorld, worldOf } from './journey';
import { HERO_ORDER, type HeroClass } from './types';

/** The text keys of the pages a campaign opens on (each with a `.text`). A company that begins again knows itself, and a land it has told the story of. */
export function openingOf(c: Campaign): string[] {
  const land = regionIn(c);
  if (!c.stories?.length && !c.cycle) return land.opening.map((p) => openingKey(land, p));
  const known = c.stories?.some((s) => (s.region ?? 'vale') === land.id);
  if (land.id === 'vale') return known === false ? land.opening.slice(0, -1).map((p) => openingKey(land, p)) : OPENING_AGAIN.map((p) => `opening.${p}`);
  return known ? ['opening.anew'] : land.opening.map((p) => openingKey(land, p));
}

/** What was decided at the end; null: nothing yet. */
export function ledgerOf(c: Campaign): string | null {
  const { fact, ways } = regionIn(c).ending;
  return ways.find((w) => c.world?.facts.includes(`${fact}:${w.id}`))?.id ?? null;
}

/** The last chapter is won, and the last word still to be said. */
export const ledgerWaits = (c: Campaign): boolean => c.completed.includes(regionIn(c).ending.chapter) && !ledgerOf(c);

/** Decides it, once and for all. */
export function settleLedger(c: Campaign, way: string): Campaign {
  const { fact, ways } = regionIn(c).ending;
  if (!ledgerWaits(c) || !ways.some((w) => w.id === way)) return c;
  const w = worldOf(c);
  return withWorld(c, { ...w, facts: [...w.facts, `${fact}:${way}`] });
}

/** The side quests won in the land, and the works paid for there. */
export const valeSums = (c: Campaign): { vale: number; works: number } => ({ vale: sidesWon(c), works: worldOf(c).facts.filter((f) => f.startsWith('built:')).length });

/** All that the epilogue is told by. */
export const endingFacts = (c: Campaign): string[] => [...worldOf(c).facts, ...(companyGold(c) >= FULL_PURSE ? ['purse:full'] : []), ...settledBonds(c)];

/** A card as it is told to one company. */
export interface EpiloguePage {
  card: EndingCard;
  at: PlaceId;
  /** The keys of its lines, and of each hero's. */
  lines: string[];
  heroes: Array<{ cls: HeroClass; line: string }>;
}

/** The pages of a land's epilogue. */
export function epilogue(facts: readonly string[], region: RegionId = 'vale'): EpiloguePage[] {
  const told = (lines: readonly EndingLine[]) => lines.find((l) => holds(l.when, facts));
  return REGIONS[region].ending.cards.map((card) => {
    const key = (l: EndingLine) => `epilogue.${card.id}.${l.id}`;
    const lines = card.tells.flatMap((list) => told(list) ?? []);
    return {
      card,
      at: lines[0]?.at ?? card.at,
      lines: lines.map(key),
      heroes: card.heroes ? HERO_ORDER.flatMap((cls) => { const l = told(card.heroes![cls]); return l ? [{ cls, line: key(l) }] : []; }) : [],
    };
  });
}
