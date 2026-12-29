// The facts a campaign's chapters may ask for (`ScenarioChapter.when`), where each comes from, and whether a
// condition can hold when its chapter's turn comes.

import { holds } from '../../src/engine/folk';
import { factsSaid, inTime, type KnownFact, knownFacts, WON, wonFact } from './facts';
import { FOLK_CATALOG } from './catalog';
import { LAND_LABELS } from './lands';
import { folkLabel } from './talks';
import type { ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';

/** A fact to choose for a chapter, as the editor shows it. */
export interface FactChoice {
  fact: string;
  label: string;
  /** Said in a conversation: it depends on the player. */
  said: boolean;
  /** Nobody can have it yet. */
  later: boolean;
}

/** Where a fact stands in a list: the chapters won, then what is said in each land in turn. */
const rank = ({ said }: KnownFact): number => (said ? 1 + Object.keys(LAND_LABELS).indexOf(FOLK_CATALOG[said].land) : 0);

/** Every fact of the pack for the chapter at `index` (`inTalk`: for its conversations), those that can be known by then first, and what is said by the people of one land together. */
export const factChoices = (pack: ScenarioPack, index: number, inTalk = false): FactChoice[] =>
  knownFacts(pack.chapters)
    .sort((a, b) => rank(a) - rank(b))
    .map((k) => ({ fact: k.fact, label: labelOf(pack, k), said: k.said !== undefined, later: !inTime(k, index, inTalk) }))
    .sort((a, b) => Number(a.later) - Number(b.later));

/** What a fact says, in words: the chapter won, or where it is said. */
export function factLabel(pack: ScenarioPack, fact: string): string {
  const k = knownFacts(pack.chapters).find((x) => x.fact === fact);
  return k ? labelOf(pack, k) : fact.startsWith(WON) ? `${fact.slice(WON.length)} won` : fact;
}
function labelOf(pack: ScenarioPack, { fact, from: [i], said }: KnownFact): string {
  const c = pack.chapters[i];
  return said ? `${fact} (${folkLabel(c, said)}, ${LAND_LABELS[FOLK_CATALOG[said].land]}, chapter ${i + 1})` : `chapter ${i + 1} won (${chapterTitle(c)})`;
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

/** The chapters before `end` played by a company that wins them all and gives the answers `answered`, and what it then remembers. */
export function pathOf(pack: ScenarioPack, answered: ReadonlySet<string>, end = pack.chapters.length): { path: number[]; facts: string[] } {
  const facts: string[] = [];
  const path: number[] = [];
  // each chapter's turn comes once: one whose condition does not hold then is passed over
  pack.chapters.slice(0, end).forEach((c, i) => {
    if (!holds(c.when, facts)) return;
    path.push(i);
    facts.push(wonFact(c.quest.id), ...factsSaid(c.quest).filter((f) => answered.has(f)));
  });
  return { path, facts };
}

/** What is wrong with each chapter's condition, chapter by chapter. */
export function checkConditions(pack: ScenarioPack): ConditionCheck[] {
  const known = new Map(knownFacts(pack.chapters).map((k) => [k.fact, k]));
  const asked = new Set(pack.chapters.flatMap((c) => [...(c.when?.has ?? []), ...(c.when?.not ?? [])]));
  const open = [...asked].filter((f) => known.get(f)?.said);
  const played = pack.chapters.map(() => 0);
  const runs = open.length > MOST_FACTS ? 0 : 2 ** open.length;
  for (let k = 0; k < runs; k++) for (const i of pathOf(pack, new Set(open.filter((_, b) => k & (1 << b)))).path) played[i]++;

  return pack.chapters.map((c, i) => {
    const has = c.when?.has ?? [];
    const not = c.when?.not ?? [];
    const problems: ConditionCheck['problems'] = [];
    const verdict: Verdict = !runs ? 'unknown' : played[i] === runs ? 'always' : played[i] ? 'sometimes' : 'never';
    for (const f of has.filter((x) => not.includes(x))) problems.push({ severity: 'error', message: `It asks both for and against “${factLabel(pack, f)}”: it can never hold.` });
    for (const f of new Set([...has, ...not])) {
      const k = known.get(f);
      if (!k) problems.push({ severity: has.includes(f) ? 'error' : 'warning', message: `Nothing in this campaign gives “${factLabel(pack, f)}”.` });
      else if (!inTime(k, i)) {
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
