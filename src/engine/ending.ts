// The end of the campaign: what the company decides about the king's ledger, once he has fallen, and
// the epilogue its facts make (content/ending.ts).

import { EPILOGUE, FULL_PURSE, LEDGER_WAYS, type EndingCard, type EndingLine, type LedgerWay } from '../content/ending';
import type { PlaceId } from '../content/world/places';
import { companyGold, type Campaign } from './campaign';
import { settledBonds } from './fireside';
import { holds } from './folk';
import { withWorld, worldOf } from './journey';
import { HERO_ORDER, type HeroClass } from './types';

/** What was decided about the ledger; null: nothing yet. */
export const ledgerOf = (c: Campaign): LedgerWay | null => LEDGER_WAYS.find((w) => c.world?.facts.includes(`ledger:${w}`)) ?? null;

/** The king has fallen, and what becomes of his ledger is still to be said. */
export const ledgerWaits = (c: Campaign): boolean => c.completed.includes('throne') && !ledgerOf(c);

/** Decides it, once and for all. */
export function settleLedger(c: Campaign, way: LedgerWay): Campaign {
  if (!ledgerWaits(c)) return c;
  const w = worldOf(c);
  return withWorld(c, { ...w, facts: [...w.facts, `ledger:${way}`] });
}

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

export function epilogue(facts: readonly string[]): EpiloguePage[] {
  const told = (lines: readonly EndingLine[]) => lines.find((l) => holds(l.when, facts));
  return EPILOGUE.map((card) => {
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
