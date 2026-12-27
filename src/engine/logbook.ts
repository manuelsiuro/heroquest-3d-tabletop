// The company's logbook: the story so far, its promises, what it was told of, and what to do now. All
// of it is read from what the campaign remembers (content/world/log.ts says how); only the day of each
// line, and how far the player has read, are kept (`Campaign.log`).

import { RELIC_IDS } from '../content/finds/legends';
import { isAwake } from '../content/finds/sum';
import { parseWorldId } from '../content/world/ids';
import { FOLK_HOME, type FolkId } from '../content/world/folk';
import { LEADS, TALES, type Lead, type TaleKind } from '../content/world/log';
import type { PlaceId } from '../content/world/places';
import { ERRANDS } from '../content/world/talks';
import type { Campaign } from './campaign';
import { ownsFind } from './finds/carry';
import { settledBonds } from './fireside';
import { holds } from './folk';
import { boardId, errands, nextErrand, withWorld, worldOf, type Errand } from './journey';
import { PLEDGES, pledge, promises } from './talk';
import type { ConsumableId } from './types';

export interface TaleLine {
  /** The fact it tells of. */
  id: string;
  kind: TaleKind;
  /** The day it was written (0: before anybody noted the days). */
  day: number;
  /** Written since the logbook was last opened. */
  fresh: boolean;
}

export interface PromiseLine {
  quest: string;
  folk: FolkId;
  state: 'open' | 'due' | 'settled';
  /** Where to go for it next, if that is on the map. */
  at?: PlaceId;
  /** What an errand of words still wants: a fact of `ERRANDS`. */
  step?: string;
  /** Nothing can be done for it yet. */
  later?: true;
  /** What is given for it; null: that was never agreed. */
  reward: { gold: number; items: readonly ConsumableId[] } | null;
  fresh: boolean;
}

export interface LeadLine extends Omit<Lead, 'at' | 'heard' | 'done'> {
  /** Where it points, once that is on the map. */
  at?: PlaceId;
  struck: boolean;
  fresh: boolean;
}

export interface Logbook {
  /** The last thing first. */
  tales: TaleLine[];
  promises: PromiseLine[];
  leads: LeadLine[];
  /** The campaign's next chapter (none: it is over), and a promise that is nearer. */
  story: Errand | null;
  aside: Errand | null;
}

/** The campaign as it stands in the middle of a quest: what was said there counts already. */
const asOf = (c: Campaign, live: readonly string[] = []): Campaign => {
  const w = worldOf(c);
  return live.some((f) => !w.facts.includes(f)) ? withWorld(c, { ...w, facts: [...new Set([...w.facts, ...live])] }) : c;
};

/** All the logbook goes by. */
function factsOf(c: Campaign): string[] {
  const w = worldOf(c);
  const relics = RELIC_IDS.flatMap((id) => {
    const has = c.party.some((h) => ownsFind(h, id));
    // (what is written stays, though the relic is gone)
    const woke = `woke:${id}`;
    return [...(has ? [`relic:${id}`] : []), ...(c.party.some((h) => isAwake(h, id)) || c.log?.lines.some(([line]) => line === woke) ? [woke] : [])];
  });
  return [...(w.met ?? []).map((m) => `meet:${m}`), ...Object.keys(w.deeds).map((p) => `deed:${p}`), ...w.facts, ...settledBonds(c), ...relics];
}

const heard = ({ heard }: Lead, facts: readonly string[]) => heard.some((when) => holds(when, facts));

/** The line a promise is written as (its fact), and a lead's. */
const promiseId = (quest: string) => `take:${quest}`;
const leadId = (id: string) => `lead:${id}`;

/** Every line there is to write, in the order things happened as far as the campaign knows. */
function linesOf(c: Campaign): string[] {
  const facts = factsOf(c);
  const written = new Set([...TALES.map(([f]) => f), ...PLEDGES.map((p) => promiseId(p.quest))]);
  // (a promise that is settled is old news: its tale is told)
  const old = (f: string) => f.startsWith('take:') && facts.includes(f.replace('take:', 'paid:'));
  return [...facts.filter((f) => written.has(f) && !old(f)), ...LEADS.filter((l) => heard(l, facts)).map((l) => leadId(l.id))];
}

/** Writes down what is new, with its day. What a campaign from before the logbook had done has none. `live`: what is remembered in the quest under way. */
export function noted(c: Campaign, live?: readonly string[]): Campaign {
  const log = c.log ?? { lines: [], read: 0 };
  const has = new Set(log.lines.map(([id]) => id));
  const now = asOf(c, live);
  const w = worldOf(now);
  const today = c.log && c.world ? w.day : 0;
  const dayOf = (id: string) => (id.startsWith('meet:') ? (w.metOn?.[id.slice('meet:'.length) as keyof typeof w.metOn] ?? today) : today);
  const lines = linesOf(now).filter((id) => !has.has(id));
  return c.log && !lines.length ? c : { ...c, log: { ...log, lines: [...log.lines, ...lines.map((id): [string, number] => [id, dayOf(id)])] } };
}

/** How many lines the player has not read. */
export function unread(c: Campaign, live?: readonly string[]): number {
  const read = new Set(c.log?.lines.slice(0, c.log.read).map(([id]) => id));
  return linesOf(asOf(c, live)).filter((id) => !read.has(id)).length;
}

/** The logbook was opened: everything in it is read. */
export function allRead(c: Campaign, live?: readonly string[]): Campaign {
  const next = noted(c, live);
  return next.log!.read === next.log!.lines.length ? next : { ...next, log: { ...next.log!, read: next.log!.lines.length } };
}

/** What `folk` gives for a promise kept, to this company. One with a choice in it, or no price, was never agreed on. */
function rewardOf(c: Campaign, { folk, thanks }: (typeof PLEDGES)[number]): PromiseLine['reward'] {
  const [r, other] = thanks.replies;
  if (other || !(r.gold || r.items)) return null;
  return { gold: r.gold ? pledge(r.gold, parseWorldId(boardId(c, FOLK_HOME[folk]))!.level) : 0, items: r.items ?? [] };
}

export function logbookOf(campaign: Campaign, live?: readonly string[]): Logbook {
  const c = asOf(noted(campaign, live), live);
  const w = worldOf(c);
  const facts = factsOf(c);
  const { lines, read } = c.log!;
  const at = new Map(lines.map(([id], i) => [id, i]));
  const fresh = (id: string) => at.get(id)! >= read;
  const onMap = (p: PlaceId) => (w.seen.includes(p) ? { at: p } : {});
  const kinds = new Map(TALES);

  const open = promises(w.facts).map(({ quest, folk, due, later, to }): PromiseLine => {
    const step = due ? undefined : ERRANDS[quest]?.find(([f]) => !facts.includes(f))?.[0];
    const made = PLEDGES.find((p) => p.quest === quest)!;
    return { quest, folk, state: due ? 'due' : 'open', ...onMap(to), ...(step && { step }), ...(later && { later }), reward: rewardOf(c, made), fresh: at.has(promiseId(quest)) && fresh(promiseId(quest)) };
  });
  const settled = PLEDGES.filter((p) => facts.includes(`paid:${p.quest}`)).map((p): PromiseLine => ({ quest: p.quest, folk: p.folk, state: 'settled', reward: null, fresh: false }));

  const story = errands(c).find((e) => e.kind === 'story') ?? null;
  const next = nextErrand(c);
  return {
    tales: lines.flatMap(([id, day]): TaleLine[] => (kinds.has(id) && facts.includes(id) ? [{ id, kind: kinds.get(id)!, day, fresh: fresh(id) }] : [])).reverse(),
    // thanks to collect first
    promises: [...open.filter((p) => p.state === 'due'), ...open.filter((p) => p.state === 'open'), ...settled],
    leads: LEADS.filter((l) => heard(l, facts))
      .map(({ id, done, at: to, who }): LeadLine => ({ id, ...onMap(to), ...(who && { who }), struck: done.some((f) => facts.includes(f)), fresh: fresh(leadId(id)) }))
      .sort((a, b) => Number(a.struck) - Number(b.struck)),
    story,
    aside: next?.kind === 'story' ? null : next,
  };
}
