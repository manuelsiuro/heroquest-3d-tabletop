// What the villagers of Alderwick say, as data. A villager opens with the first node whose `when`
// holds; an answer may lead to another node (`to`), else the talk goes back to their first words, or
// ends (`bye`). Texts: `talk.<folk>.<node>` and `talk.<folk>.<node>.<reply>`.
// Facts: `met:<folk>`, `take:<quest>` (promised), `won:<quest>` (done, written by engine/vale.ts),
// `paid:<quest>`, `know:<place>` (put on the map), `bless:<blessing>` (rests on the company at once).

import type { ConsumableId } from '../../engine/types';
import type { FolkId } from './folk';

export interface Condition {
  has?: string[];
  not?: string[];
}

export interface Reply {
  id: string;
  when?: Condition;
  facts?: string[];
  /** Gold the company is paid (engine/talk.ts `pledge` grows it with the level), or the hero pays. */
  gold?: number;
  cost?: number;
  items?: ConsumableId[];
  to?: string;
  bye?: true;
}

export interface TalkNode {
  id: string;
  when?: Condition;
  /** Only reached by an answer. */
  sub?: true;
  replies: Reply[];
}

const BYE: Reply = { id: 'bye', bye: true };

/** A villager's errand: reward due, then offered, then under way. */
const errand = (quest: string, gold: number, extra: { items?: ConsumableId[]; when?: Condition; asks?: Reply[] } = {}): TalkNode[] => [
  { id: `${quest}.done`, when: { has: [`won:${quest}`], not: [`paid:${quest}`] }, replies: [{ id: 'take', facts: [`paid:${quest}`, `take:${quest}`], gold, items: extra.items }] },
  {
    id: `${quest}.ask`,
    when: { has: extra.when?.has, not: [`take:${quest}`, `won:${quest}`, ...(extra.when?.not ?? [])] },
    replies: [{ id: 'yes', facts: [`take:${quest}`, `know:${quest}`], to: `${quest}.told` }, ...(extra.asks ?? []), { id: 'later', bye: true }],
  },
  { id: `${quest}.told`, sub: true, replies: [BYE] },
  { id: `${quest}.wait`, when: { has: [`take:${quest}`], not: [`won:${quest}`] }, replies: [BYE] },
];

export const TALKS: Record<FolkId, TalkNode[]> = {
  reeve: [
    { id: 'hello', when: { not: ['met:reeve'] }, replies: [{ id: 'who', facts: ['met:reeve'], to: 'trouble' }, { id: 'work', facts: ['met:reeve'], to: 'trouble' }] },
    { id: 'trouble', sub: true, replies: [{ id: 'ask' }, BYE] },
    { id: 'crown.done', when: { has: ['won:crown'], not: ['paid:crown'] }, replies: [{ id: 'take', facts: ['paid:crown', 'take:crown'], gold: 260, items: ['draught', 'draught'] }] },
    ...errand('pass', 130, { when: { has: ['won:wolves'] } }),
    ...errand('crown', 260, { when: { has: ['won:pass'] } }).filter((n) => n.id !== 'crown.done'),
    { id: 'after', when: { has: ['paid:crown'] }, replies: [BYE] },
    { id: 'idle', replies: [{ id: 'news', to: 'news' }, { id: 'east', to: 'east' }, BYE] },
    { id: 'news', sub: true, replies: [BYE] },
    { id: 'east', sub: true, replies: [BYE] },
  ],
  shepherd: [
    ...errand('wolves', 80),
    { id: 'after', when: { has: ['won:crown'] }, replies: [BYE] },
    { id: 'idle', replies: [{ id: 'pass', to: 'pass' }, BYE] },
    { id: 'pass', sub: true, replies: [BYE] },
  ],
  burner: [
    ...errand('burners', 60, { items: ['fire_flask', 'fire_flask', 'lantern_oil'] }),
    { id: 'idle', replies: [BYE] },
  ],
  priest: [
    // the heartstone the company brought back from the ring: given up, or kept to sell
    {
      id: 'stone',
      when: { has: ['won:sisters'], not: ['paid:sisters'] },
      replies: [
        { id: 'give', facts: ['paid:sisters', 'take:sisters', 'stone:given', 'bless:mercy'], gold: 60, to: 'given' },
        { id: 'keep', facts: ['paid:sisters', 'take:sisters', 'stone:sold'], gold: 200, to: 'kept' },
        { id: 'think', bye: true },
      ],
    },
    { id: 'given', sub: true, replies: [BYE] },
    { id: 'kept', sub: true, replies: [BYE] },
    ...errand('sisters', 60).filter((n) => n.id !== 'sisters.done'),
    { id: 'cold', when: { has: ['stone:sold'] }, replies: [BYE] },
    { id: 'warm', replies: [{ id: 'shrine', to: 'shrine' }, BYE] },
    { id: 'shrine', sub: true, replies: [BYE] },
  ],
  innkeeper: [
    { id: 'barrow.done', when: { has: ['won:barrow'], not: ['paid:barrow'] }, replies: [{ id: 'take', facts: ['paid:barrow'], items: ['draught'] }] },
    { id: 'hello', when: { not: ['met:innkeeper'] }, replies: [{ id: 'round', cost: 10, facts: ['met:innkeeper', 'know:barrow'], to: 'rumour' }, { id: 'news', to: 'news' }, BYE] },
    { id: 'rumour', sub: true, replies: [BYE] },
    { id: 'news', sub: true, replies: [{ id: 'round', when: { not: ['know:barrow'] }, cost: 10, facts: ['met:innkeeper', 'know:barrow'], to: 'rumour' }, BYE] },
    { id: 'after', when: { has: ['won:crown'] }, replies: [BYE] },
    { id: 'idle', replies: [{ id: 'news', to: 'news' }, BYE] },
  ],
};
