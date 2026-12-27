// The facts a company carries from one chapter to the next: the quests it won, and what it said to the people it met.

import type { FolkId } from '../../src/content/world/folk';
import type { QuestDef } from '../../src/engine/types';
import { talksOf } from '../../src/engine/talk';
import type { ScenarioChapter } from '../../src/scenario/pack';

export const WON = 'won:';
export const wonFact = (questId: string) => `${WON}${questId}`;

/** A fact as the author typed it, as it is kept everywhere: “oath kept” and “oath_kept” are one. */
export const factName = (text: string) => text.trim().replace(/\s+/g, '_');

/** The facts one of a quest's people may give (a blessing is spent at once, it is nothing the company remembers). */
const saidBy = (q: QuestDef, id: FolkId) => talksOf(q, id).flatMap((n) => n.replies.flatMap((r) => (r.facts ?? []).filter((x) => !x.startsWith('bless:'))));

/** Those all its people may give, without doubles. */
export const factsSaid = (q: QuestDef): string[] => [...new Set((q.folk ?? []).flatMap((f) => saidBy(q, f.id)))];

export interface KnownFact {
  fact: string;
  /** Chapters that give it (indices). */
  from: number[];
  /** Who gives it first, when it is said in a conversation: it depends on the player. */
  said?: FolkId;
}

/** Every fact the chapters can give, in the order they are met. */
export function knownFacts(chapters: readonly ScenarioChapter[]): KnownFact[] {
  const out = new Map<string, KnownFact>();
  const add = (fact: string, i: number, said?: FolkId) => {
    const k = out.get(fact);
    if (!k) out.set(fact, { fact, from: [i], ...(said && { said }) });
    else if (!k.from.includes(i)) k.from.push(i);
  };
  chapters.forEach(({ quest: q }, i) => {
    add(wonFact(q.id), i);
    for (const { id } of q.folk ?? []) for (const f of saidBy(q, id)) add(f, i, id);
  });
  return [...out.values()];
}

/** Whether the company may know it in the chapter at `index`: from a chapter before it or, in a talk (`inTalk`), from what is said there. */
export const inTime = (k: KnownFact, index: number, inTalk = false): boolean => k.from.some((i) => i < index || (inTalk && k.said !== undefined && i === index));

/** What may be known when the chapter at `index` begins. */
export const factsBefore = (chapters: readonly ScenarioChapter[], index: number): string[] => knownFacts(chapters.slice(0, index)).map((k) => k.fact);
