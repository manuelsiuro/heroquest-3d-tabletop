// A chapter's own conversations (`QuestDef.talks`): every change to them, which keeps their links and
// their texts together; the facts a scenario knows of; what is wrong with a talk; and its graph.
// The rules of a talk are the game's (src/engine/talk.ts): the first words whose condition holds are
// said, an answer leads to other words (`to`), ends the talk (`bye`), or goes back to the first words.

import { FOLK_IDS, type Condition, type FolkId } from '../../src/content/world/folk';
import type { Reply, TalkNode } from '../../src/content/world/talks';
import { talksOf } from '../../src/engine/talk';
import { en } from '../../src/i18n/en';
import { fr } from '../../src/i18n/fr';
import { isBlank } from './chapterTexts';
import type { LocaleText, ScenarioChapter, ScenarioPack, StoryPlace } from './types';

const EN = en as Record<string, string>;
const FR = fr as Record<string, string>;
export const BLANK: LocaleText = { en: '', fr: '' };

/** The game's own text of a key. */
export const gameText = (key: string): LocaleText | undefined => (Object.hasOwn(EN, key) ? { en: EN[key], fr: FR[key] ?? '' } : undefined);

export const nodesOf = (c: ScenarioChapter, folk: FolkId): readonly TalkNode[] => c.quest.talks?.[folk] ?? [];
export const saidKey = (folk: FolkId, node: string) => `talk.${folk}.${node}`;
export const replyKey = (folk: FolkId, node: string, reply: string) => `talk.${folk}.${node}.${reply}`;
export const talkText = (c: ScenarioChapter, key: string): LocaleText => c.i18n.talks?.[key] ?? BLANK;

/** An answer's words as the game shows them: its own, else those every answer of its name shares; undefined when it has none. */
export function answerText(c: ScenarioChapter, folk: FolkId, node: string, reply: string): LocaleText | undefined {
  const own = replyKey(folk, node, reply);
  const shared = `talk.any.${reply}`;
  return [talkText(c, own), gameText(own), talkText(c, shared), gameText(shared)].find((v) => !isBlank(v));
}

const placed = (c: ScenarioChapter, folk: FolkId) => c.quest.folk?.find((f) => f.id === folk);

/** Who it is, in English: the name this chapter gives them, else the game's. */
export function folkLabel(c: ScenarioChapter, folk: FolkId): string {
  const own = placed(c, folk)?.name;
  return (own && talkText(c, own).en) || EN[`folk.${folk}.name`];
}

// ---------------------------------------------------------------- changing a talk

/** The talk with other lines (none: no talk), and texts set (or dropped: null) with them. */
function change(c: ScenarioChapter, folk: FolkId, nodes: readonly TalkNode[], texts: Record<string, LocaleText | null> = {}): ScenarioChapter {
  const { [folk]: _, ...others } = c.quest.talks ?? {};
  const talks = nodes.length ? { ...others, [folk]: [...nodes] } : others;
  const { talks: _old, ...quest } = c.quest;
  const words = { ...c.i18n.talks };
  for (const [k, v] of Object.entries(texts)) {
    if (v) words[k] = v;
    else delete words[k];
  }
  return { ...c, quest: Object.keys(talks).length ? { ...quest, talks } : quest, i18n: { ...c.i18n, talks: words } };
}

/** Puts words under a key of the conversations; blank ones take the key away. */
export function setTalkText(c: ScenarioChapter, key: string, v: LocaleText): ScenarioChapter {
  const { [key]: _, ...talks } = c.i18n.talks ?? {};
  return { ...c, i18n: { ...c.i18n, talks: v.en || v.fr ? { ...talks, [key]: v } : talks } };
}

/** An id not taken: `base`, else `base_2`, `base_3`… */
function freeId(base: string, taken: (id: string) => boolean): string {
  let id = base;
  for (let n = 2; taken(id); n++) id = `${base}_${n}`;
  return id;
}

/** Why a line cannot go by this name, or null. `of`: the line itself, whose own name is no clash. */
export function nodeIdError(nodes: readonly TalkNode[], id: string, of?: TalkNode): string | null {
  if (!/^[\w.-]+$/.test(id)) return 'A name takes letters, digits, “_”, “-” and “.” only.';
  const others = nodes.filter((n) => n !== of);
  if (others.some((n) => n.id === id)) return `Another line is named “${id}”.`;
  // texts are kept by name: “a” with an answer “b” and a line “a.b” would share one
  const clash = others.some((n) => n.replies.some((r) => `${n.id}.${r.id}` === id)) || of?.replies.some((r) => others.some((n) => n.id === `${id}.${r.id}`));
  return clash ? 'An answer’s text already goes by that name.' : null;
}

export function replyIdError(nodes: readonly TalkNode[], node: TalkNode, id: string, of?: Reply): string | null {
  if (!/^[\w.-]+$/.test(id)) return 'A name takes letters, digits, “_”, “-” and “.” only.';
  if (node.replies.some((r) => r !== of && r.id === id)) return `Another answer of this line is named “${id}”.`;
  return nodes.some((n) => n.id === `${node.id}.${id}`) ? 'A line’s text already goes by that name.' : null;
}

const newReply = (id: string): Reply => ({ id, bye: true });

/** A new line at the end of the talk: said on its own, or (`sub`) only when an answer leads to it. */
export function addNode(c: ScenarioChapter, folk: FolkId, sub = false): { chapter: ScenarioChapter; id: string } {
  const nodes = nodesOf(c, folk);
  const id = freeId(nodes.length ? 'line' : 'hello', (x) => nodeIdError(nodes, x) !== null);
  return { chapter: change(c, folk, [...nodes, { id, ...(sub && { sub: true as const }), replies: [newReply('bye')] }]), id };
}

export function duplicateNode(c: ScenarioChapter, folk: FolkId, id: string): { chapter: ScenarioChapter; id: string } {
  const nodes = nodesOf(c, folk);
  const at = nodes.findIndex((n) => n.id === id);
  if (at < 0) return { chapter: c, id };
  const src = nodes[at];
  const to = freeId(`${id}_copy`, (x) => nodeIdError(nodes, x) !== null || src.replies.some((r) => nodes.some((n) => n.id === `${x}.${r.id}`)));
  const texts = movedTexts(c, folk, src, to, false);
  return { chapter: change(c, folk, [...nodes.slice(0, at + 1), { ...structuredClone(src), id: to }, ...nodes.slice(at + 1)], texts), id: to };
}

/** A line's texts under another name; `gone`: and no longer under the old one. */
function movedTexts(c: ScenarioChapter, folk: FolkId, node: TalkNode, to: string, gone: boolean): Record<string, LocaleText | null> {
  const out: Record<string, LocaleText | null> = {};
  const pairs = [[saidKey(folk, node.id), saidKey(folk, to)], ...node.replies.map((r) => [replyKey(folk, node.id, r.id), replyKey(folk, to, r.id)])];
  if (gone) for (const [from] of pairs) out[from] = null;
  for (const [from, key] of pairs) if (c.i18n.talks?.[from]) out[key] = c.i18n.talks[from];
  return out;
}

/** The same chapter when the name cannot be given (nodeIdError). Links and texts follow. */
export function renameNode(c: ScenarioChapter, folk: FolkId, id: string, to: string): ScenarioChapter {
  const nodes = nodesOf(c, folk);
  const node = nodes.find((n) => n.id === id);
  if (!node || id === to || nodeIdError(nodes, to, node)) return c;
  const linked = nodes.map((n) => ({ ...n, id: n === node ? to : n.id, replies: n.replies.map((r) => (r.to === id ? { ...r, to } : r)) }));
  return change(c, folk, linked, movedTexts(c, folk, node, to, true));
}

/** Answers that led to the line go back to the first words instead; `freed` says how many. */
export function deleteNode(c: ScenarioChapter, folk: FolkId, id: string): { chapter: ScenarioChapter; freed: number } {
  const nodes = nodesOf(c, folk);
  const node = nodes.find((n) => n.id === id);
  if (!node) return { chapter: c, freed: 0 };
  let freed = 0;
  const left = nodes.filter((n) => n !== node).map((n) => ({
    ...n,
    replies: n.replies.map((r) => {
      if (r.to !== id) return r;
      freed++;
      return patched(r, { to: undefined });
    }),
  }));
  const texts = Object.fromEntries([saidKey(folk, id), ...node.replies.map((r) => replyKey(folk, id, r.id))].map((k) => [k, null]));
  return { chapter: change(c, folk, left, texts), freed };
}

function moved<T>(list: readonly T[], at: number, dir: -1 | 1): T[] {
  const out = [...list];
  const to = at + dir;
  if (at < 0 || to < 0 || to >= out.length) return out;
  [out[at], out[to]] = [out[to], out[at]];
  return out;
}

/** The order counts: of the lines that may open the talk, the first whose condition holds is said. */
export const moveNode = (c: ScenarioChapter, folk: FolkId, id: string, dir: -1 | 1): ScenarioChapter => {
  const nodes = nodesOf(c, folk);
  return change(c, folk, moved(nodes, nodes.findIndex((n) => n.id === id), dir));
};

/** Fields set to undefined are taken away: an exported file holds only what counts. */
function patched<T extends object>(o: T, patch: Partial<T>): T {
  return Object.fromEntries(Object.entries({ ...o, ...patch }).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length))) as T;
}

const blankCondition = (when: Condition | undefined) => !when?.has?.length && !when?.not?.length;
const tidy = (when: Condition | undefined): Condition | undefined => (blankCondition(when) ? undefined : patched(when!, {}));

export function patchNode(c: ScenarioChapter, folk: FolkId, id: string, patch: Partial<Pick<TalkNode, 'when' | 'sub'>>): ScenarioChapter {
  const next = 'when' in patch ? { ...patch, when: tidy(patch.when) } : patch;
  // (a line keeps its list of answers, empty or not)
  return change(c, folk, nodesOf(c, folk).map((n) => (n.id === id ? { ...patched<Omit<TalkNode, 'replies'>>({ ...n, replies: undefined } as Omit<TalkNode, 'replies'>, next), replies: n.replies } : n)));
}

const withReplies = (c: ScenarioChapter, folk: FolkId, id: string, f: (r: Reply[]) => Reply[], texts?: Record<string, LocaleText | null>) =>
  change(c, folk, nodesOf(c, folk).map((n) => (n.id === id ? { ...n, replies: f(n.replies) } : n)), texts);

export function addReply(c: ScenarioChapter, folk: FolkId, id: string): ScenarioChapter {
  const nodes = nodesOf(c, folk);
  const node = nodes.find((n) => n.id === id);
  if (!node) return c;
  const reply = freeId('answer', (x) => replyIdError(nodes, node, x) !== null);
  // before the farewell, which stays last
  const at = node.replies.at(-1)?.id === 'bye' ? node.replies.length - 1 : node.replies.length;
  return withReplies(c, folk, id, (r) => [...r.slice(0, at), { id: reply }, ...r.slice(at)]);
}

export function duplicateReply(c: ScenarioChapter, folk: FolkId, id: string, index: number): ScenarioChapter {
  const nodes = nodesOf(c, folk);
  const node = nodes.find((n) => n.id === id);
  const src = node?.replies[index];
  if (!node || !src) return c;
  const reply = freeId(`${src.id}_copy`, (x) => replyIdError(nodes, node, x) !== null);
  const words = answerText(c, folk, id, src.id);
  return withReplies(c, folk, id, (r) => [...r.slice(0, index + 1), { ...structuredClone(src), id: reply }, ...r.slice(index + 1)], words && { [replyKey(folk, id, reply)]: words });
}

/** An answer leads somewhere, or ends the talk, or neither: never both. */
export function patchReply(c: ScenarioChapter, folk: FolkId, id: string, index: number, patch: Partial<Omit<Reply, 'id'>>): ScenarioChapter {
  const next = 'when' in patch ? { ...patch, when: tidy(patch.when) } : patch;
  return withReplies(c, folk, id, (rs) => rs.map((r, i) => (i === index ? patched<Reply>(r, next) : r)));
}

export function renameReply(c: ScenarioChapter, folk: FolkId, id: string, index: number, to: string): ScenarioChapter {
  const nodes = nodesOf(c, folk);
  const node = nodes.find((n) => n.id === id);
  const reply = node?.replies[index];
  if (!node || !reply || reply.id === to || replyIdError(nodes, node, to, reply)) return c;
  const from = replyKey(folk, id, reply.id);
  // two answers of one name (each for its own case) share their words: the other keeps them
  const shared = node.replies.some((r) => r !== reply && r.id === reply.id);
  const words = answerText(c, folk, id, reply.id);
  return withReplies(c, folk, id, (rs) => rs.map((r) => (r === reply ? { ...r, id: to } : r)), { ...(!shared && { [from]: null }), ...(words && { [replyKey(folk, id, to)]: words }) });
}

export function deleteReply(c: ScenarioChapter, folk: FolkId, id: string, index: number): ScenarioChapter {
  const replies = nodesOf(c, folk).find((n) => n.id === id)?.replies ?? [];
  const reply = replies[index];
  if (!reply) return c;
  const shared = replies.some((r) => r !== reply && r.id === reply.id);
  return withReplies(c, folk, id, (rs) => rs.filter((r) => r !== reply), shared ? {} : { [replyKey(folk, id, reply.id)]: null });
}

export const moveReply = (c: ScenarioChapter, folk: FolkId, id: string, index: number, dir: -1 | 1) => withReplies(c, folk, id, (r) => moved(r, index, dir));

/** All they say, and its texts, gone. */
export function deleteTalk(c: ScenarioChapter, folk: FolkId): ScenarioChapter {
  const mine = Object.keys(c.i18n.talks ?? {}).filter((k) => k.startsWith(`talk.${folk}.`));
  return change(c, folk, [], Object.fromEntries(mine.map((k) => [k, null])));
}

/** A villager's name, or what they are, in this chapter; blank: the game's own again. */
export function setFolkName(c: ScenarioChapter, folk: FolkId, part: 'name' | 'title', v: LocaleText): ScenarioChapter {
  const now = placed(c, folk);
  if (!now) return c;
  const key = now.name ?? `folk.${c.quest.id}.${folk}`;
  const named = setTalkText(c, part === 'name' ? key : `${key}.title`, v);
  const keep = named.i18n.talks?.[key] ?? named.i18n.talks?.[`${key}.title`];
  const { name: _, ...plain } = now;
  return { ...named, quest: { ...c.quest, folk: c.quest.folk!.map((f) => (f === now ? (keep ? { ...plain, name: key } : plain) : f)) } };
}

// ---------------------------------------------------------------- a talk brought from elsewhere

/** A talk to put in a chapter: its lines, and its texts by `<line>` and `<line>.<answer>`. */
export interface TalkDraft {
  nodes: TalkNode[];
  texts: Record<string, LocaleText>;
}

/** Puts a draft in place of what they say, or adds it: its lines that wait for something come before theirs, the others after. */
export function applyDraft(c: ScenarioChapter, folk: FolkId, draft: TalkDraft, mode: 'replace' | 'add'): ScenarioChapter {
  const base = mode === 'replace' ? deleteTalk(c, folk) : c;
  const old = nodesOf(base, folk);
  const names = new Map<string, string>();
  const all: TalkNode[] = [...old];
  for (const n of draft.nodes) {
    const id = freeId(n.id, (x) => nodeIdError(all, x) !== null || n.replies.some((r) => all.some((o) => o.id === `${x}.${r.id}`)));
    names.set(n.id, id);
    all.push({ ...n, id });
  }
  const texts: Record<string, LocaleText> = {};
  const added = draft.nodes.map((n): TalkNode => {
    const id = names.get(n.id)!;
    if (draft.texts[n.id]) texts[saidKey(folk, id)] = draft.texts[n.id];
    for (const r of n.replies) if (draft.texts[`${n.id}.${r.id}`]) texts[replyKey(folk, id, r.id)] = draft.texts[`${n.id}.${r.id}`];
    return { ...structuredClone(n), id, replies: n.replies.map((r) => ({ ...structuredClone(r), ...(r.to && { to: names.get(r.to) ?? r.to }) })) };
  });
  const first = added.filter((n) => !n.sub && !blankCondition(n.when));
  return change(base, folk, [...first, ...old, ...added.filter((n) => !first.includes(n))], texts);
}

/** What someone of the vale says, to be adapted. */
export function valeDraft(folk: FolkId): TalkDraft {
  const nodes = structuredClone([...talksOf({ world: true }, folk)]);
  const texts: Record<string, LocaleText> = {};
  for (const n of nodes)
    for (const [short, key] of [[n.id, saidKey(folk, n.id)], ...n.replies.map((r) => [`${n.id}.${r.id}`, replyKey(folk, n.id, r.id)])]) {
      const words = gameText(key);
      if (words) texts[short] = words;
    }
  return { nodes, texts };
}

/** The draft without what can never happen here: lines and answers that wait for a fact neither `known` nor given in it, and what only they led to. */
export function withoutUnmet(draft: TalkDraft, known: readonly string[]): TalkDraft {
  let { nodes } = draft;
  const count = () => nodes.reduce((n, x) => n + 1 + x.replies.length, 0);
  for (let size = -1; size !== count(); ) {
    size = count();
    const possible = new Set([...known, ...talkFacts(nodes).given]);
    const met = (when?: Condition) => (when?.has ?? []).every((f) => possible.has(f));
    // what can never be is not worth asking for its absence either
    const eased = <T extends { when?: Condition }>(o: T): T => patched<{ when?: Condition }>(o, { when: tidy({ has: o.when?.has, not: o.when?.not?.filter((f) => possible.has(f)) }) }) as T;
    nodes = nodes.filter((n) => met(n.when));
    nodes = nodes.map((n) => ({ ...eased({ ...n, replies: undefined }), id: n.id, replies: n.replies.filter((r) => met(r.when) && (!r.to || nodes.some((x) => x.id === r.to))).map(eased) }));
    const reached = reachable(nodes);
    nodes = nodes.filter((n) => reached.has(n.id));
  }
  // (what the vale's map and blessings read means nothing elsewhere)
  const { asked } = talkFacts(nodes);
  const useful = (r: Reply): Reply => patched<Reply>(r, { facts: r.facts?.filter((f) => asked.includes(f) || !/^(know|bless):/.test(f)) });
  return { texts: draft.texts, nodes: nodes.map((n) => ({ ...n, replies: n.replies.length ? n.replies.map(useful) : [newReply('bye')] })) };
}

// ---------------------------------------------------------------- facts

/**
 * Facts with which `when` holds and none of `fail` does (the others are taken to be missing); null when
 * there are none. How the lines that may open a talk are told apart: the first that holds is said.
 */
export function factsFor(when: Condition | undefined, fail: ReadonlyArray<Condition | undefined>): string[] | null {
  const yes = new Set(when?.has);
  const no = new Set(when?.not);
  if ([...yes].some((f) => no.has(f))) return null;
  let tries = 4000;
  const search = (i: number): boolean => {
    if (i === fail.length) return true;
    if (--tries < 0) return false;
    const c = fail[i];
    if (c?.has?.some((f) => no.has(f)) || c?.not?.some((f) => yes.has(f))) return search(i + 1);
    for (const [facts, into, other] of [[c?.has, no, yes], [c?.not, yes, no]] as const)
      for (const f of facts ?? []) {
        if (other.has(f) || into.has(f)) continue;
        into.add(f);
        if (search(i + 1)) return true;
        into.delete(f);
      }
    return false;
  };
  return search(0) ? [...yes] : null;
}

const openers = (nodes: readonly TalkNode[]) => nodes.filter((n) => !n.sub);
/** Facts with which this line opens the talk, or null when it never does. */
export const factsToOpen = (nodes: readonly TalkNode[], node: TalkNode): string[] | null => {
  const first = openers(nodes);
  const at = first.indexOf(node);
  return at < 0 ? null : factsFor(node.when, first.slice(0, at).map((n) => n.when));
};

const askedIn = (when: Condition | undefined) => [...(when?.has ?? []), ...(when?.not ?? [])];
/** The facts asked for in a talk, and those its answers give. */
export const talkFacts = (nodes: readonly TalkNode[]) => ({
  asked: [...new Set(nodes.flatMap((n) => [...askedIn(n.when), ...n.replies.flatMap((r) => askedIn(r.when))]))],
  given: [...new Set(nodes.flatMap((n) => n.replies.flatMap((r) => r.facts ?? [])))],
});

export interface KnownFact {
  fact: string;
  /** Where it comes from, as the editor says it. */
  from: string;
  /** Only given in a later chapter: nobody can have it yet. */
  later: boolean;
}

/** Every fact the scenario can know of, for the chapter at `index`: those of its chapters won and those given in its talks. */
export function knownFacts(pack: ScenarioPack, index: number): KnownFact[] {
  const out = new Map<string, KnownFact>();
  const add = (fact: string, from: string, later: boolean) => {
    const was = out.get(fact);
    if (!was || (was.later && !later)) out.set(fact, { fact, from, later });
  };
  pack.chapters.forEach((c, i) => {
    for (const folk of FOLK_IDS) for (const fact of talkFacts(nodesOf(c, folk)).given) add(fact, `${folkLabel(c, folk)}, chapter ${i + 1}`, i > index);
    add(`won:${c.quest.id}`, `Chapter ${i + 1} won: ${c.i18n.title.en || c.quest.id}`, i >= index);
  });
  return [...out.values()].sort((a, b) => Number(a.later) - Number(b.later) || a.fact.localeCompare(b.fact));
}

// ---------------------------------------------------------------- what is wrong with a talk

/** The lines that can come up: those that may open the talk, and all an answer may lead to from there. */
function reachable(nodes: readonly TalkNode[]): Set<string> {
  const seen = new Set<string>();
  const next = openers(nodes).filter((n) => factsToOpen(nodes, n));
  for (let n = next.pop(); n; n = next.pop()) {
    if (seen.has(n.id)) continue;
    seen.add(n.id);
    for (const r of n.replies) {
      const to = r.to && nodes.find((x) => x.id === r.to);
      if (to && factsFor(joined(n.when, r.when), [])) next.push(to);
    }
  }
  return seen;
}

const joined = (a: Condition | undefined, b: Condition | undefined): Condition => ({ has: [...(a?.has ?? []), ...(b?.has ?? [])], not: [...(a?.not ?? []), ...(b?.not ?? [])] });

/** The lines from which the talk can be ended for free, by one answer or several. */
function withWayOut(nodes: readonly TalkNode[]): Set<string> {
  const out = new Set<string>();
  const first = openers(nodes);
  const free = (n: TalkNode, r: Reply): boolean => {
    if (r.cost) return false;
    if (r.bye) return true;
    const to = r.to && nodes.find((x) => x.id === r.to);
    if (to) return out.has(to.id);
    // back to the first words: the same ones again, if nothing has changed
    return n.sub || r.facts?.length ? first.some((x) => x !== n && out.has(x.id)) : out.has(n.id);
  };
  for (let size = -1; size !== out.size; ) {
    size = out.size;
    for (const n of nodes) if (!out.has(n.id) && n.replies.some((r) => free(n, r))) out.add(n.id);
  }
  return out;
}

export interface TalkFault {
  message: string;
  at: StoryPlace & { tab: 'talks' };
}

const listed = (ids: readonly string[]) => ids.map((x) => `“${x}”`).join(', ');

/** What would go wrong in one villager's talk, whatever the scenario around it. */
export function talkFaults(nodes: readonly TalkNode[]): Array<{ node?: string; message: string }> {
  const out: Array<{ node?: string; message: string }> = [];
  if (!nodes.length) return out;
  const silent = factsFor(undefined, openers(nodes).map((n) => n.when));
  if (silent) out.push({ message: `has nothing to say ${silent.length ? `once ${listed(silent)} holds` : 'when nothing has happened yet'}: end with a line that has no condition` });
  const seen = reachable(nodes);
  const free = withWayOut(nodes);
  for (const n of nodes) {
    if (!seen.has(n.id)) out.push({ node: n.id, message: n.sub ? 'is never said: no answer leads to it' : 'is never said: a line before it always comes first, or its condition contradicts itself' });
    for (const r of n.replies) if (r.to && !nodes.some((x) => x.id === r.to)) out.push({ node: n.id, message: `has an answer “${r.id}” that leads to “${r.to}”, which is not there` });
    for (const r of n.replies) if (endless(nodes, n, r)) out.push({ node: n.id, message: `gives gold or items for “${r.id}” as often as one asks: make the answer remember a fact, and the line wait for its absence` });
    if (!n.replies.length) out.push({ node: n.id, message: 'has no answer' });
    else if (!free.has(n.id)) out.push({ node: n.id, message: 'has no way out: none of its answers comes to an end of the talk (for free)' });
    else {
      const stuck = factsFor(n.when, n.replies.map((r) => r.when));
      if (stuck && !silencedBefore(nodes, n)) out.push({ node: n.id, message: `may leave nothing to answer${stuck.length ? ` (with ${listed(stuck)})` : ''}: give it an answer without a condition` });
    }
  }
  return out;
}

/** Whether an answer that gives something for nothing can be given again after it. (Of a line one is led to, only sure when nothing is remembered.) */
function endless(nodes: readonly TalkNode[], n: TalkNode, r: Reply): boolean {
  if (r.cost || !(r.gold || r.items?.length) || (n.sub && r.facts?.length)) return false;
  const first = openers(nodes);
  const before = n.sub ? [] : first.slice(0, first.indexOf(n)).map((x) => x.when);
  return factsFor(joined(joined(n.when, r.when), { has: r.facts }), before) !== null;
}

/** Whether, each time the line opens the talk with no answer left, another before it is said instead. */
const silencedBefore = (nodes: readonly TalkNode[], n: TalkNode): boolean => {
  if (n.sub) return false;
  const first = openers(nodes);
  return factsFor(n.when, [...n.replies.map((r) => r.when), ...first.slice(0, first.indexOf(n)).map((x) => x.when)]) === null;
};

/** All that is wrong with the conversations of a chapter, `pack` being the scenario it is part of. */
export function diagnoseTalks(c: ScenarioChapter, pack?: ScenarioPack): TalkFault[] {
  const out: TalkFault[] = [];
  const all: ScenarioPack = pack ?? ({ chapters: [c] } as ScenarioPack);
  const index = Math.max(0, all.chapters.indexOf(c));
  const known = new Map(knownFacts(all, index).map((k) => [k.fact, k]));
  const reported = new Set<string>();
  for (const folk of FOLK_IDS) {
    const who = folkLabel(c, folk);
    const nodes = nodesOf(c, folk);
    const say = (message: string, node?: string) => out.push({ message: `${who}${node ? `, “${node}”` : ''}: ${message}.`, at: { tab: 'talks', folk, ...(node !== undefined && { node }) } });
    const here = placed(c, folk);
    if (here && !nodes.length && !talksOf(c.quest, folk).length) say('stands on the map with nothing to say');
    if (!here && nodes.length) say('has a talk, but does not stand on the map');
    for (const f of talkFaults(nodes)) say(f.message, f.node);
    for (const n of nodes) {
      for (const { when } of [n, ...n.replies])
        for (const fact of askedIn(when)) {
          const k = known.get(fact);
          if ((k && !k.later) || reported.has(fact)) continue;
          reported.add(fact);
          say(`asks for “${fact}”, which ${k ? 'is only given in a later chapter' : 'nobody gives'}`, n.id);
        }
      const said = talkText(c, saidKey(folk, n.id));
      const texts: Array<[string, LocaleText | undefined]> = [['what is said', said], ...n.replies.map((r): [string, LocaleText | undefined] => [`answer “${r.id}”`, answerText(c, folk, n.id, r.id)])];
      const missing = (lang: 'en' | 'fr') => [...new Set(texts.filter(([, v]) => !v?.[lang].trim()).map(([what]) => what))];
      for (const [lang, name] of [['en', 'English'], ['fr', 'French']] as const) {
        const none = missing(lang);
        if (none.length) say(`no ${name} for ${none.join(', ')}`, n.id);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- the graph

/** Measures of a line's card, in 1/16 rem: the editor draws it so, and the links must meet its rows. */
export const CARD = { w: 232, head: 30, words: 40, row: 22, pad: 8, gapX: 76, gapY: 18 } as const;

export interface TalkGraph {
  boxes: Map<string, { x: number; y: number; h: number }>;
  links: Array<{ from: string; reply: number; to: string; path: string }>;
  w: number;
  h: number;
}

/** The lines that open the talk in the first column, in their order; each other line one column after the nearest that leads to it. */
export function talkGraph(nodes: readonly TalkNode[]): TalkGraph {
  const column = new Map<string, number>();
  const queue = openers(nodes);
  for (const n of queue) column.set(n.id, 0);
  const walk = () => {
    for (let i = 0; i < queue.length; i++)
      for (const r of queue[i].replies) {
        const to = nodes.find((n) => n.id === r.to);
        if (!to || column.has(to.id)) continue;
        column.set(to.id, column.get(queue[i].id)! + 1);
        queue.push(to);
      }
  };
  walk();
  // what nothing leads to stands under the first words, with what follows from it
  for (const n of nodes)
    if (!column.has(n.id)) {
      column.set(n.id, 0);
      queue.push(n);
      walk();
    }
  const boxes: TalkGraph['boxes'] = new Map();
  const foot: number[] = [];
  for (const n of queue) {
    const c = column.get(n.id)!;
    const y = foot[c] ?? 0;
    const h = CARD.head + CARD.words + n.replies.length * CARD.row + CARD.pad;
    boxes.set(n.id, { x: c * (CARD.w + CARD.gapX), y, h });
    foot[c] = y + h + CARD.gapY;
  }
  const links = nodes.flatMap((n) =>
    n.replies.flatMap((r, reply) => {
      const [a, b] = [boxes.get(n.id)!, r.to === undefined ? undefined : boxes.get(r.to)];
      if (!b) return [];
      const [x1, y1] = [a.x + CARD.w, a.y + CARD.head + CARD.words + (reply + 0.5) * CARD.row];
      const [x2, y2] = [b.x, b.y + CARD.head / 2];
      const bend = x2 > x1 ? Math.max(30, (x2 - x1) / 2) : 60;
      return [{ from: n.id, reply, to: b === a ? n.id : r.to!, path: `M${x1} ${y1} C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}` }];
    })
  );
  return { boxes, links, w: Math.max(CARD.w, foot.length * (CARD.w + CARD.gapX) - CARD.gapX), h: Math.max(0, ...foot) };
}

