// Talking with a villager who stands on the map: next to them, without an action. What is said is
// data (content/world/talks.ts); an answer may add facts the vale remembers, pay the company or
// hand something over.

import { TALKS, type Reply, type TalkNode } from '../content/world/talks';
import { FOLK_IDS, type FolkId } from '../content/world/folk';
import type { Board } from './board';
import type { Ctx } from './ctx';
import { addConsumable } from './party';
import { heroById, onBoard, questOf, touching } from './queries';
import type { FolkDef, GameState, HeroClass, HeroState } from './types';

/** The villagers a hero stands next to. */
export const folkNear = (s: GameState, b: Board, h: HeroState): FolkDef[] =>
  onBoard(h) ? (questOf(s).folk ?? []).filter((f) => touching(s, b, h.x, h.y, f.x, f.y)) : [];

const holds = (when: { has?: string[]; not?: string[] } | undefined, facts: readonly string[]) =>
  (when?.has ?? []).every((f) => facts.includes(f)) && !(when?.not ?? []).some((f) => facts.includes(f));

/** What a villager says first, as things stand. */
export const greeting = (folk: FolkId, facts: readonly string[]): TalkNode => TALKS[folk].find((n) => !n.sub && holds(n.when, facts))!;

export const nodeOf = (folk: FolkId, id: string): TalkNode | undefined => TALKS[folk].find((n) => n.id === id);

/** The answers the company may give now. */
export const replies = (node: TalkNode, facts: readonly string[]): Reply[] => node.replies.filter((r) => holds(r.when, facts));

/** What the vale's people wait for: a quest promised to someone, or thanks due for one done. */
export function promises(facts: readonly string[]): Array<{ quest: string; folk: FolkId; due: boolean }> {
  const out: Array<{ quest: string; folk: FolkId; due: boolean }> = [];
  for (const folk of FOLK_IDS)
    for (const { when } of TALKS[folk]) {
      const quest = when?.has?.find((f) => f.startsWith('won:') && when.not?.includes(f.replace('won:', 'paid:')))?.slice('won:'.length);
      if (!quest || facts.includes(`paid:${quest}`)) continue;
      const due = facts.includes(`won:${quest}`);
      if (due || facts.includes(`take:${quest}`)) out.push({ quest, folk, due });
    }
  return out;
}

/** Gold a promise is worth to a company of this level. */
export const pledge = (gold: number, level: number) => Math.round((gold * (1 + level * 0.15)) / 5) * 5;

export function talkTo(ctx: Ctx, who: HeroClass, folk: FolkId, node: string, reply: string): string | null {
  const { s, b, q } = ctx;
  const h = heroById(s, who);
  if (!h || !folkNear(s, b, h).some((f) => f.id === folk)) return 'err.noFolk';
  const facts = s.facts ?? [];
  const said = nodeOf(folk, node);
  const r = said && holds(said.when, facts) ? replies(said, facts).find((x) => x.id === reply) : undefined;
  if (!r) return 'err.noFolk';
  const gold = r.gold ? pledge(r.gold, q.order) : 0;
  if (r.cost && h.gold < r.cost) return 'shop.tooPoor';
  s.facts = [...facts, ...(r.facts ?? []).filter((f) => !facts.includes(f))];
  if (r.cost) h.gold -= r.cost;
  if (gold) {
    const party = s.heroes.filter((x) => x.alive);
    const share = Math.floor(gold / party.length);
    party.forEach((x, i) => (x.gold += share + (i < gold - share * party.length ? 1 : 0)));
  }
  for (const it of r.items ?? []) addConsumable(h, it);
  ctx.ev.push({ t: 'talk', hero: h.id, folk, node, reply, ...(gold ? { gold } : {}), ...(r.items ? { items: r.items.slice() } : {}) });
  return null;
}
