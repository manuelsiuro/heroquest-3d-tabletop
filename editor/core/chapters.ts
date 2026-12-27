// The chapters of a pack as a list: adding, moving, removing. A chapter's level (`quest.order`: the depth its
// chests, traders and creatures come from, its elites, how hardened its foes are, the gold of its cards) is the
// author's choice and stays with it wherever it goes; `levelsByPosition` gives them all the campaign's own curve.

import type { Condition } from '../../src/content/world/folk';
import { createBlankChapter, ensureUniqueId } from './grid';
import type { CampaignSettings, ScenarioChapter, ScenarioPack } from './types';

/** The rules know ten levels, those of the game's own campaign: past the last one nothing grows. */
export const TOP_LEVEL = 9;
const clampLevel = (n: number) => Math.max(0, Math.min(TOP_LEVEL, Math.floor(n) || 0));

const ids = (p: ScenarioPack) => p.chapters.map((c) => c.quest.id);
const atLevel = (c: ScenarioChapter, order: number): ScenarioChapter => (c.quest.order === order ? c : { ...c, quest: { ...c.quest, order } });
const inserted = (p: ScenarioPack, at: number, c: ScenarioChapter): ScenarioPack => ({ ...p, chapters: [...p.chapters.slice(0, at), c, ...p.chapters.slice(at)] });

/** A blank chapter after the last one, a level above it. */
export function addChapter(p: ScenarioPack): ScenarioPack {
  const last = p.chapters.at(-1);
  const id = ensureUniqueId(`chapter_${p.chapters.length + 1}`, ids(p));
  return inserted(p, p.chapters.length, createBlankChapter(id, last ? clampLevel(last.quest.order + 1) : 0));
}

/** A copy right after its original, at the same level. */
export function duplicateChapter(p: ScenarioPack, i: number): ScenarioPack {
  const copy = structuredClone(p.chapters[i]);
  copy.quest.id = ensureUniqueId(`${copy.quest.id}_copy`, ids(p));
  if (copy.i18n.title.en) copy.i18n.title.en += ' (Copy)';
  if (copy.i18n.title.fr) copy.i18n.title.fr += ' (copie)';
  return inserted(p, i + 1, copy);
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
  const next = { ...(when.has?.length && { has: when.has }), ...(when.not?.length && { not: when.not }) };
  return next.has || next.not ? { ...rest, when: next } : rest;
}

export const campaignOf = (p: ScenarioPack): CampaignSettings => p.campaign ?? { camp: true, prologue: { en: '', fr: '' }, epilogue: { en: '', fr: '' } };
