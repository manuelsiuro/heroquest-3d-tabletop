// The ids of the vale's quests. A place met at a company's level: `vale.wolves@3`. An ambush on the
// road: `wild.forest@3.12345` (its board is made from the id, like a delve floor's).

export const WILDS = ['forest', 'peaks', 'streets'] as const;
export type Wild = (typeof WILDS)[number];

/** What an ambush asks of the company: break through, hold out, kill the leader, free a carter, take back a toll chest. */
export const WILD_KINDS = ['break', 'hold', 'slay', 'rescue', 'toll'] as const;
export type WildKind = (typeof WILD_KINDS)[number];

/** An ambush's kind comes from its seed: the same on every land and at every level. */
export const wildKind = (seed: number): WildKind => WILD_KINDS[seed % WILD_KINDS.length];

export interface WorldId {
  /** The place's own quest id (`vale.wolves`), whose texts it uses; `wild.<land>` for an ambush. */
  base: string;
  /** The campaign order it plays as. */
  level: number;
  wild?: { land: Wild; seed: number };
}

export function parseWorldId(id: string): WorldId | null {
  const m = /^(vale\.[a-z]+|wild\.([a-z]+))@(\d)(?:\.(\d+))?$/.exec(id);
  if (!m) return null;
  const level = Number(m[3]);
  if (!m[2]) return m[4] ? null : { base: m[1], level };
  if (!m[4] || !(WILDS as readonly string[]).includes(m[2])) return null;
  return { base: m[1], level, wild: { land: m[2] as Wild, seed: Number(m[4]) } };
}

export const isWorld = (id: string): boolean => parseWorldId(id) !== null;
export const placeQuestId = (base: string, level: number) => `${base}@${level}`;
export const wildId = (land: Wild, level: number, seed: number) => `wild.${land}@${level}.${seed}`;
