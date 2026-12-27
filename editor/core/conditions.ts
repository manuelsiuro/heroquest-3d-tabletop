// The facts a campaign's chapters may ask for (`ScenarioChapter.when`), where each comes from, and whether a
// condition can hold when its chapter's turn comes.

import { TALKS } from '../../src/content/world/talks';
import { holds } from '../../src/engine/folk';
import type { QuestDef } from '../../src/engine/types';
import type { ScenarioChapter, ScenarioPack } from './types';

const WON = 'won:';
export const wonFact = (id: string) => `${WON}${id}`;

/** The facts the answers given in a quest's conversations add: its own conversations, or the vale's for a villager who has none. */
export function saidFacts(q: QuestDef): string[] {
  const out = new Set<string>();
  for (const { id } of q.folk ?? [])
    for (const node of q.talks?.[id] ?? TALKS[id] ?? [])
      for (const r of node.replies)
        // a blessing is spent at once, it is nothing the company remembers
        for (const f of r.facts ?? []) if (!f.startsWith('bless:')) out.add(f);
  return [...out];
}

export interface KnownFact {
  fact: string;
  /** Chapters that give it (indices). */
  from: number[];
  /** Said in a conversation: it depends on the player. */
  said: boolean;
}

/** Every fact the pack's chapters can give, in the order they are met. */
export function knownFacts(pack: ScenarioPack): KnownFact[] {
  const out = new Map<string, KnownFact>();
  const add = (fact: string, i: number, said: boolean) => {
    const k = out.get(fact);
    if (!k) out.set(fact, { fact, from: [i], said });
    else if (!k.from.includes(i)) k.from.push(i);
  };
  pack.chapters.forEach((c, i) => {
    add(wonFact(c.quest.id), i, false);
    for (const f of saidFacts(c.quest)) add(f, i, true);
  });
  return [...out.values()];
}

/** What a fact says, in words: the chapter won, or where it is said. */
export function factLabel(pack: ScenarioPack, fact: string): string {
  if (!fact.startsWith(WON)) {
    const at = pack.chapters.findIndex((c) => saidFacts(c.quest).includes(fact));
    return at < 0 ? fact : `${fact} (said in chapter ${at + 1})`;
  }
  const i = pack.chapters.findIndex((c) => wonFact(c.quest.id) === fact);
  return i < 0 ? `${fact.slice(WON.length)} won` : `chapter ${i + 1} won (${chapterTitle(pack.chapters[i])})`;
}

export const chapterTitle = (c: ScenarioChapter): string => c.i18n.title.en || c.quest.id;

/** Whether a chapter is played: in every campaign, in some, in none, or too many facts to tell. */
export type Verdict = 'always' | 'sometimes' | 'never' | 'unknown';

export interface ConditionCheck {
  verdict: Verdict;
  problems: Array<{ severity: 'error' | 'warning'; message: string }>;
}

/** Conversation facts tried in all their combinations: past this, nothing is said for sure. */
const MOST_FACTS = 12;

/** The chapters played by a company that wins them all and gives the answers `answered`. */
export function pathOf(pack: ScenarioPack, answered: ReadonlySet<string>): number[] {
  const facts: string[] = [];
  const path: number[] = [];
  const said = pack.chapters.map((c) => saidFacts(c.quest));
  // each chapter's turn comes once: one whose condition does not hold then is passed over
  pack.chapters.forEach((c, i) => {
    if (!holds(c.when, facts)) return;
    path.push(i);
    facts.push(wonFact(c.quest.id), ...said[i].filter((f) => answered.has(f)));
  });
  return path;
}

/** What is wrong with each chapter's condition, chapter by chapter. */
export function checkConditions(pack: ScenarioPack): ConditionCheck[] {
  const known = new Map(knownFacts(pack).map((k) => [k.fact, k]));
  const asked = new Set(pack.chapters.flatMap((c) => [...(c.when?.has ?? []), ...(c.when?.not ?? [])]));
  const open = [...asked].filter((f) => known.get(f)?.said);
  const played = pack.chapters.map(() => 0);
  const runs = open.length > MOST_FACTS ? 0 : 2 ** open.length;
  for (let k = 0; k < runs; k++) for (const i of pathOf(pack, new Set(open.filter((_, b) => k & (1 << b))))) played[i]++;

  return pack.chapters.map((c, i) => {
    const has = c.when?.has ?? [];
    const not = c.when?.not ?? [];
    const problems: ConditionCheck['problems'] = [];
    const verdict: Verdict = !runs ? 'unknown' : played[i] === runs ? 'always' : played[i] ? 'sometimes' : 'never';
    for (const f of has.filter((x) => not.includes(x))) problems.push({ severity: 'error', message: `It asks both for and against “${factLabel(pack, f)}”: it can never hold.` });
    for (const f of new Set([...has, ...not])) {
      const k = known.get(f);
      if (!k) problems.push({ severity: has.includes(f) ? 'error' : 'warning', message: `Nothing in this campaign gives “${factLabel(pack, f)}”.` });
      else if (k.from.every((j) => j >= i)) {
        const later = k.from[0] === i ? 'only this chapter itself gives it' : `only chapter ${k.from[0] + 1}, a later one, gives it`;
        problems.push({ severity: has.includes(f) ? 'error' : 'warning', message: `“${factLabel(pack, f)}” is not known yet: ${later}.` });
      }
    }
    const conditional = has.length + not.length > 0;
    if (conditional && verdict === 'never' && !problems.some((p) => p.severity === 'error')) problems.push({ severity: 'error', message: 'It can never hold: nothing the company does before leads here, so this chapter is always passed over.' });
    if (conditional && verdict === 'always') problems.push({ severity: 'warning', message: 'It always holds: this chapter is played in every campaign, as if it had no condition.' });
    return { verdict, problems };
  });
}
