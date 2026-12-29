// Talking with a villager who stands on the map: next to them, without an action. What is said is
// data (content/world/talks.ts); an answer may add facts the vale remembers, pay the company or
// hand something over.

import { RELIC_IDS } from '../content/finds/legends';
import { ERRANDS, TALKS, type Reply, type TalkNode } from '../content/world/talks';
import { FOLK_HOME, FOLK_IDS, type FolkId } from '../content/world/folk';
import { PLACE_IDS, PLACES, type PlaceId } from '../content/world/places';
import type { Board } from './board';
import type { Ctx } from './ctx';
import { ownsFind } from './finds/carry';
import { addConsumable } from './party';
import { holds } from './folk';
import { folkOf, heroById, onBoard, questOf, touching } from './queries';
import { HERO_ORDER, type FolkDef, type GameState, type HeroClass, type HeroState, type QuestDef } from './types';

/** The villagers a hero stands next to. */
export const folkNear = (s: GameState, b: Board, h: HeroState): FolkDef[] =>
  onBoard(h) ? folkOf(s).filter((f) => touching(s, b, h.x, h.y, f.x, f.y)) : [];

/** What a villager has to say on this quest: its own words for them, else the lands' own on the lands' boards, else nothing. */
export const talksOf = (q: Pick<QuestDef, 'talks' | 'world'>, folk: FolkId): readonly TalkNode[] => q.talks?.[folk] ?? (q.world ? TALKS[folk] : []);

/** What they say first, as things stand; nothing, when no first words hold. */
export const greeting = (nodes: readonly TalkNode[], facts: readonly string[]): TalkNode | undefined => nodes.find((n) => !n.sub && holds(n.when, facts));

export const nodeOf = (nodes: readonly TalkNode[], id: string): TalkNode | undefined => nodes.find((n) => n.id === id);

/** The heroes who are there to speak. */
export const speakers = (s: GameState): HeroClass[] => s.heroes.filter(onBoard).map((h) => h.id);

/** What a talk goes by: what the company did and heard, and the relics it has (`relic:<id>`): nobody sends it after those. */
export const talkFacts = (s: GameState): string[] => [...(s.facts ?? []), ...RELIC_IDS.filter((id) => s.heroes.some((h) => ownsFind(h, id))).map((id) => `relic:${id}`)];

/** The answers the company may give now, of several alike the first; one that is a single hero's, only with them there (`here`). */
export const replies = (node: TalkNode, facts: readonly string[], here: readonly HeroClass[] = HERO_ORDER): Reply[] =>
  node.replies.filter((r) => holds(r.when, facts) && (!r.hero || here.includes(r.hero))).filter((r, i, all) => all.findIndex((x) => x.id === r.id) === i);

/** What a villager has for the company that it has not heard yet: thanks to collect, work to take on, or news. */
export type Unheard = 'reward' | 'work' | 'news';

/** Words said once: an answer to them adds a fact that ends them, or ends what one hero alone had to say. */
const once = (n: TalkNode, r: Reply) => (r.facts ?? []).some((f) => n.when?.not?.includes(f) || (r.hero && r.when?.not?.includes(f)));

export function unheard(nodes: readonly TalkNode[], facts: readonly string[], here?: readonly HeroClass[]): Unheard | null {
  const first = greeting(nodes, facts);
  if (!first) return null;
  const found = new Set<Unheard>();
  const seen = new Set([first]);
  // their first words, and what a question leads to
  for (const n of seen)
    for (const r of replies(n, facts, here)) {
      if (once(n, r)) found.add(r.gold || r.items || r.facts!.some((f) => f.startsWith('paid:')) ? 'reward' : r.facts!.some((f) => /^(take|won):/.test(f)) ? 'work' : 'news');
      // (an answer that changes something leads on only once it is given)
      const next = r.to && !r.facts ? nodeOf(nodes, r.to) : undefined;
      if (next && holds(next.when, facts)) seen.add(next);
    }
  return (['reward', 'work', 'news'] as const).find((k) => found.has(k)) ?? null;
}

/** The same for a villager on this quest's board. */
export const unheardFrom = (s: GameState, folk: FolkId): Unheard | null => unheard(talksOf(questOf(s), folk), talkFacts(s), speakers(s));

/** Something the vale's people wait for: a quest or an errand promised to someone, or thanks due for one done. */
interface Owed {
  quest: string;
  folk: FolkId;
  due: boolean;
  /** Where the company goes for it next. */
  to: PlaceId;
  /** Nothing can be done for it yet: whoever is to be asked next is not there. */
  later?: true;
}

/** Who waits for each quest or errand of the vale, and what they say (and give) once it is done. */
export const PLEDGES: ReadonlyArray<{ quest: string; folk: FolkId; thanks: TalkNode }> = FOLK_IDS.flatMap((folk) =>
  TALKS[folk].flatMap((thanks) => {
    const quest = thanks.when?.has?.find((f) => f.startsWith('won:') && thanks.when!.not?.includes(f.replace('won:', 'paid:')))?.slice('won:'.length);
    return quest ? [{ quest, folk, thanks }] : [];
  })
);

export function promises(facts: readonly string[]): Owed[] {
  const out: Owed[] = [];
  for (const { quest, folk } of PLEDGES) {
    if (facts.includes(`paid:${quest}`)) continue;
    const due = facts.includes(`won:${quest}`);
    if (!due && !facts.includes(`take:${quest}`)) continue;
    const step = due ? undefined : ERRANDS[quest]?.find(([fact]) => !facts.includes(fact));
    const bearer = due ? folk : step?.[1];
    const later = step?.[2] !== undefined && !facts.includes(step[2]);
    out.push({ quest, folk, due, ...(later && { later }), to: bearer ? FOLK_HOME[bearer] : PLACE_IDS.find((p) => PLACES[p].quest === quest)! });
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
  const now = talkFacts(s);
  const said = nodeOf(talksOf(q, folk), node);
  const r = said && holds(said.when, now) ? replies(said, now, speakers(s)).find((x) => x.id === reply) : undefined;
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
