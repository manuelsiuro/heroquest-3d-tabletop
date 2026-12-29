// The ways of speaking that come again and again in the lands' talks (./talks.ts): an errand, a piece of
// news, a question whose answer goes as a choice went.

import type { ConsumableId, HeroClass } from '../../engine/types';
import { RELICS, type RelicId } from '../finds/legends';
import type { Condition, FolkId } from './folk';
import type { Reply, TalkNode } from './talks';

export const BYE: Reply = { id: 'bye', bye: true };
export const BACK: Reply = { id: 'back' };

/** A villager's errand: reward due, then offered, then under way. */
export const errand = (quest: string, gold: number, extra: { items?: ConsumableId[]; when?: Condition; asks?: Reply[]; chat?: Reply[] } = {}): TalkNode[] => [
  { id: `${quest}.done`, when: { has: [`won:${quest}`], not: [`paid:${quest}`] }, replies: [{ id: 'take', facts: [`paid:${quest}`, `take:${quest}`], gold, items: extra.items }] },
  {
    id: `${quest}.ask`,
    when: { has: extra.when?.has, not: [`take:${quest}`, `won:${quest}`, ...(extra.when?.not ?? [])] },
    replies: [{ id: 'yes', facts: [`take:${quest}`, `know:${quest}`], to: `${quest}.told` }, ...(extra.asks ?? []), { id: 'later', bye: true }],
  },
  { id: `${quest}.told`, sub: true, replies: [BYE] },
  { id: `${quest}.wait`, when: { has: [`take:${quest}`], not: [`won:${quest}`] }, replies: [...(extra.chat ?? []), BYE] },
];

/** The same, but only spoken of when the company asks what is needed (`need`): it never stands before their other words. */
export const favour = (quest: string, gold: number, items: ConsumableId[]): TalkNode[] => errand(quest, gold, { items }).map((n) => (n.id.endsWith('.done') ? n : { ...n, sub: true }));
export const need = (quest: string): Reply[] => [
  { id: 'need', when: { not: [`take:${quest}`, `won:${quest}`] }, to: `${quest}.ask` },
  { id: 'need', when: { has: [`take:${quest}`], not: [`won:${quest}`] }, to: `${quest}.wait` },
];

/** Something they answer to a question, before the talk goes back to where it was. */
export const about = (...ids: string[]): TalkNode[] => ids.map((id) => ({ id, sub: true, replies: [BACK, BYE] }));

/** What they make of something that has happened: said once, before all else, unless it is old news (`old`) by now. */
export const news = (folk: FolkId, id: string, has: string[], old: string[] = []): TalkNode => ({ id, when: { has, not: [`heard:${folk}.${id}`, ...old] }, replies: [{ id: 'on', facts: [`heard:${folk}.${id}`] }] });

/** What they have heard of whom the company met on the roads (meetings.ts), or of a place off them, which is then on the map (`tells`). Said after the news of the story. */
export const heardOf = (folk: FolkId, id: string, when: Condition, tells: string[] = []): TalkNode => ({ id, when: { has: when.has, not: [`heard:${folk}.${id}`, ...tells, ...(when.not ?? [])] }, replies: [{ id: 'on', facts: [`heard:${folk}.${id}`, ...tells] }] });

/** The same question, answered as one of the company's choices went (`<fact>:<way>` leads to `<id>.<way>`). */
export const asIt = (id: string, fact: string, ways: string[]): Reply[] => ways.map((way) => ({ id, when: { has: [`${fact}:${way}`] }, to: `${id}.${way}` }));

/** Said once, by the one hero it is about. */
export const byOne = (hero: HeroClass, id: string, has: string[], fact: string): Reply => ({ id, hero, when: { has, not: [fact] }, facts: [fact], to: id });
/** What waits in the next chapter (`chapters`: the land's, in order), from someone who can tell from chapter `from` on. Said by `hints` of the same. */
export const ahead = (folk: FolkId, chapters: readonly string[], from: string): Reply[] =>
  chapters.slice(chapters.indexOf(from)).map((q) => ({ id: 'ahead', when: { has: chapters.slice(0, chapters.indexOf(q)).slice(-1).map((x) => `won:${x}`), not: [`won:${q}`] }, facts: [`heard:${folk}.ahead.${q}`], to: `ahead.${q}` }));
export const hints = (chapters: readonly string[], from: string): TalkNode[] => about(...chapters.slice(chapters.indexOf(from)).map((q) => `ahead.${q}`));

/**
 * A relic (../finds/legends.ts) someone tells of once the company has come to its quest (`has`): one at a time (the
 * first of several answers alike), for as long as it was neither heard nor found. Where to look is then in the logbook.
 */
export const relic = (id: RelicId, has: string[] = []): Reply => ({ id: 'relic', when: { has, not: [`heard:${RELICS[id].teller}.relic.${id}`, `relic:${id}`] }, facts: [`heard:${RELICS[id].teller}.relic.${id}`], to: `relic.${id}` });
export const legends = (...ids: RelicId[]): TalkNode[] => about(...ids.map((id) => `relic.${id}`));
