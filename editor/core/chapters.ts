// The chapters of a pack as a list: adding, moving, removing. A chapter's level (`quest.order`: the depth its
// chests, traders and creatures come from, its elites, how hardened its foes are, the gold of its cards) is the
// author's choice and stays with it wherever it goes; `levelsByPosition` gives them all the campaign's own curve.

import type { Condition } from '../../src/content/world/folk';
import type { QuestDef } from '../../src/engine/types';
import { wonFact } from './facts';
import { createBlankChapter, ensureUniqueId } from './grid';
import { tidyCondition } from './places';
import type { CampaignSettings, ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';

/** The rules know ten levels, those of the game's own campaign: past the last one nothing grows. */
export const TOP_LEVEL = 9;
const clampLevel = (n: number) => Math.max(0, Math.min(TOP_LEVEL, Math.floor(n) || 0));

const ids = (p: ScenarioPack) => p.chapters.map((c) => c.quest.id);
const atLevel = (c: ScenarioChapter, order: number): ScenarioChapter => (c.quest.order === order ? c : { ...c, quest: { ...c.quest, order } });
const inserted = (p: ScenarioPack, at: number, c: ScenarioChapter): ScenarioPack => ({ ...p, chapters: [...p.chapters.slice(0, at), c, ...p.chapters.slice(at)] });

const nextLevel = (p: ScenarioPack) => (p.chapters.length ? clampLevel(p.chapters.at(-1)!.quest.order + 1) : 0);

/** A blank chapter after the last one, a level above it. */
export function addChapter(p: ScenarioPack): ScenarioPack {
  const id = ensureUniqueId(`chapter_${p.chapters.length + 1}`, ids(p));
  return inserted(p, p.chapters.length, createBlankChapter(id, nextLevel(p)));
}

/** A copy right after its original, at the same level. */
export function duplicateChapter(p: ScenarioPack, i: number): ScenarioPack {
  const copy = withQuestId(structuredClone(p.chapters[i]), ensureUniqueId(`${p.chapters[i].quest.id}_copy`, ids(p)));
  if (copy.i18n.title.en) copy.i18n.title.en += ' (Copy)';
  if (copy.i18n.title.fr) copy.i18n.title.fr += ' (copie)';
  return inserted(p, i + 1, copy);
}

/** A ready chapter after the last one, a level above it; or in place of the one at index `i`, whose turn and condition it takes. */
export function loadChapter(p: ScenarioPack, c: ScenarioChapter, i?: number): ScenarioPack {
  if (i === undefined) {
    return inserted(p, p.chapters.length, atLevel(withQuestId(c, ensureUniqueId(c.quest.id, ids(p))), nextLevel(p)));
  }
  const old = p.chapters[i];
  const loaded = withQuestId(c, ensureUniqueId(c.quest.id, ids(p).filter((_, j) => j !== i)));
  const next = { ...p, chapters: p.chapters.map((x, j) => (j === i ? { ...loaded, ...(old.when && { when: old.when }) } : x)) };
  return followId(next, old.quest.id, loaded.quest.id);
}

// ---------------------------------------------------------------- a quest's id

/** Why chapter `i` cannot go by this id, or null. */
export function questIdError(p: ScenarioPack, i: number, id: string): string | null {
  if (!/^[\w-]+$/.test(id)) return 'An id takes letters, digits, “_” and “-” only.';
  const twin = p.chapters.findIndex((c, j) => j !== i && c.quest.id === id);
  return twin < 0 ? null : `Chapter ${twin + 1} has this id.`;
}

/** Another id for a chapter; the same pack when it cannot be given (questIdError). All that waits for it to be won follows. */
export function renameQuest(p: ScenarioPack, i: number, id: string): ScenarioPack {
  const old = p.chapters[i].quest.id;
  if (old === id || questIdError(p, i, id)) return p;
  return followId({ ...p, chapters: p.chapters.map((c, j) => (j === i ? withQuestId(c, id) : c)) }, old, id);
}

/** The chapter under another id, with the messages written for this quest alone (`<message>.<quest id>`). */
function withQuestId(c: ScenarioChapter, id: string): ScenarioChapter {
  const tail = `.${c.quest.id}`;
  const own = new Set((c.quest.triggers ?? []).map((t) => `${t.message}${tail}`));
  const messages = c.i18n.messages && Object.fromEntries(Object.entries(c.i18n.messages).map(([k, v]) => [own.has(k) ? `${k.slice(0, -tail.length)}.${id}` : k, v]));
  return { ...c, quest: { ...c.quest, id }, i18n: { ...c.i18n, ...(messages && { messages }) } };
}

/** `won:<old>` becomes `won:<id>` in every condition of the pack, unless another chapter still goes by the old id. */
function followId(p: ScenarioPack, old: string, id: string): ScenarioPack {
  if (old === id || ids(p).includes(old)) return p;
  const [from, to] = [wonFact(old), wonFact(id)];
  const swap = (list?: string[]) => list && [...new Set(list.map((f) => (f === from ? to : f)))];
  const follow = <T extends { when?: Condition }>(o: T): T => (o.when?.has?.includes(from) || o.when?.not?.includes(from) ? { ...o, when: tidyCondition({ has: swap(o.when.has), not: swap(o.when.not) }) } : o);
  const quest = (q: QuestDef): QuestDef => {
    // (a map that says nothing of it stays the one that was played and measured)
    if (!JSON.stringify([q.folk, q.talks]).includes(JSON.stringify(from))) return q;
    const talks = q.talks && Object.fromEntries(Object.entries(q.talks).map(([folk, nodes]) => [folk, nodes.map((n) => ({ ...follow(n), replies: n.replies.map(follow) }))]));
    return { ...q, ...(q.folk && { folk: q.folk.map(follow) }), ...(talks && { talks }) };
  };
  return {
    ...p,
    chapters: p.chapters.map((c) => {
      const q = quest(c.quest);
      return follow(q === c.quest ? c : { ...c, quest: q });
    }),
  };
}

/** A pack keeps at least one chapter. */
export const deleteChapter = (p: ScenarioPack, i: number): ScenarioPack => (p.chapters.length > 1 ? { ...p, chapters: p.chapters.filter((_, j) => j !== i) } : p);

/** Chapter `from` becomes the one at index `to`. */
export function moveChapter(p: ScenarioPack, from: number, to: number): ScenarioPack {
  if (from === to || to < 0 || to >= p.chapters.length || !p.chapters[from]) return p;
  return inserted({ ...p, chapters: p.chapters.filter((_, j) => j !== from) }, to, p.chapters[from]);
}

export const setLevel = (c: ScenarioChapter, level: number): ScenarioChapter => atLevel(c, clampLevel(level));

/** Levels 0, 1, 2… in the order of play, as the game's own campaign has them. */
export function levelsByPosition(p: ScenarioPack): ScenarioPack {
  const chapters = p.chapters.map((c, i) => setLevel(c, i));
  return chapters.every((c, i) => c === p.chapters[i]) ? p : { ...p, chapters };
}

/** An empty condition is none. */
export function setCondition(c: ScenarioChapter, when: Condition): ScenarioChapter {
  const { when: _, ...rest } = c;
  const next = tidyCondition(when);
  return next ? { ...rest, when: next } : rest;
}

/** The chapter to show after a step back or forward from `was` to `now`: what the step changed, else the one that was on screen. */
export function chapterAfterStep(was: ScenarioPack, now: ScenarioPack, shown: number): number {
  const changed = now.chapters.flatMap((c, i) => (was.chapters.includes(c) ? [] : [i]));
  if (changed.length) return changed.includes(shown) ? shown : changed[0];
  const kept = now.chapters.indexOf(was.chapters[shown]);
  return kept < 0 ? Math.min(shown, now.chapters.length - 1) : kept;
}

export const campaignOf = (p: ScenarioPack): CampaignSettings => p.campaign ?? { camp: true, prologue: { en: '', fr: '' }, epilogue: { en: '', fr: '' } };
