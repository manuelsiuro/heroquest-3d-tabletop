// What is wrong or odd in a chapter, the quick fixes for it, and which tiles the heroes can reach.

import { isDelve } from '../../src/content/delve/spec';
import type { HabitatId } from '../../src/content/bestiary/habitats';
import { questDepth } from '../../src/content/depth';
import { QUESTS } from '../../src/content/quests';
import { buildBoard, furnitureTiles } from '../../src/engine/board';
import { bandOf, isStoryFoe } from '../../src/engine/casting';
import { OPEN_AIR, type QuestDef } from '../../src/engine/types';
import { progressReach, questGround } from '../../src/engine/reach';
import { validateQuest } from '../../src/engine/validate';
import { fillStarts, pruneUnusedThemes, usedRoomLetters } from './grid';
import { FOLK_CATALOG, habitatFits, HABITAT_LABELS, HABITAT_MIN_KINDS } from './catalog';
import { entityAtTile, updateQuestSettings, updateTrader } from './ops';
import { diagnoseTalks } from './talks';
import { factsBefore } from './facts';
import { frenchFixed, hasFrenchTypographyIssue } from './french';
import { locateError } from './locateError';
import { badDecor, badLooks } from './looks';
import { nameOf, refKey } from './objects';
import { settleScenery, updateFolk } from './places';
import { clearTerrainOnTiles, terrainMapFromQuest } from './terrain';
import { chapterTexts, isBlank, mapTexts } from '../../src/scenario/chapterTexts';
import type { EditorIssue, IssueSeverity, QuickFixId, Selection } from './types';
import type { LocaleText, ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';

const CAMPAIGN_QUEST_IDS = new Set(QUESTS.map((q) => q.id));

type Extra = Omit<EditorIssue, 'id' | 'severity' | 'source' | 'message'>;
type Say = (message: string, extra?: Extra) => void;

/** Collects the issues in the order they are found. */
interface Report {
  issues: EditorIssue[];
  /** The quest cannot be played like this. */
  error: Say;
  /** It can, but probably not as meant. */
  warn: Say;
  /** A text is missing or badly written. */
  text: Say;
  /** Something about a conversation. */
  talk: Say;
}

function newReport(): Report {
  const issues: EditorIssue[] = [];
  const say = (prefix: string, severity: IssueSeverity, source: EditorIssue['source']): Say => (message, extra) => {
    issues.push({ id: `${prefix}-${issues.length}`, severity, source, message, ...extra });
  };
  return { issues, error: say('e', 'error', 'engine'), warn: say('w', 'warning', 'design'), text: say('i', 'warning', 'i18n'), talk: say('t', 'warning', 'story') };
}

const isOpenAir = (q: QuestDef) => OPEN_AIR.some((b) => b === q.biome);

/** What the engine itself refuses. */
function engineErrors(q: QuestDef, { error }: Report): void {
  // without a start tile the engine's own check has nowhere to begin
  if (q.start.length === 0) {
    error('a quest needs 4 start tiles', { fixId: 'fill-missing-starts', fixLabel: 'Auto-fill starts' });
    return;
  }
  try {
    for (const message of validateQuest(q)) error(message, locateError(q, message));
  } catch (err) {
    error(err instanceof Error ? err.message : String(err));
  }
}

/** Ids, and things that wait for what cannot happen. */
function ruleIssues(q: QuestDef, { error, warn }: Report): void {
  if (!q.id.trim()) error('Quest ID cannot be empty.');
  else if (CAMPAIGN_QUEST_IDS.has(q.id)) warn(`Quest ID "${q.id}" matches an official campaign quest (rename before exporting).`);

  const checkDups = (kind: string, items: ReadonlyArray<{ id?: string }>) => {
    const seen = new Set<string>();
    for (const { id } of items) {
      if (!id) continue;
      if (seen.has(id)) error(`Duplicate ${kind} id "${id}".`);
      seen.add(id);
    }
  };
  checkDups('monster', q.monsters);
  checkDups('chest', q.chests);
  checkDups('prop', q.props ?? []);
  checkDups('trigger', q.triggers ?? []);

  const altars = (q.props ?? []).filter((p) => p.type === 'ward_altar').length;
  if (q.objective.kind === 'seal' && altars === 0) error('Seal objective requires at least one ward_altar prop (shrines do not count).');

  q.monsters.forEach((m, index) => {
    if (m.phase2Summon?.length && m.phase2At === undefined)
      warn(`Boss monster ${m.id ?? index + 1} has phase2Summon without phase2At HP threshold.`, { tile: [m.x, m.y], selection: { kind: 'monster', index } });
    if (m.move2 && m.phase2At === undefined)
      warn(`Boss monster ${m.id ?? index + 1} has a second move but no phase2At HP threshold: it never changes.`, { tile: [m.x, m.y], selection: { kind: 'monster', index } });
  });

  q.triggers?.forEach(({ id, when }, index) => {
    const selection: Selection = { kind: 'trigger', index };
    if (when.kind === 'round' && when.n < 2) warn(`Trigger "${id}" has round ${when.n} (< 2) and will never fire.`, { selection });
    else if (when.kind === 'sealed' && when.count > altars) warn(`Trigger "${id}" waits for ${when.count} sealed altars, but only ${altars} exist.`, { selection });
  });
}

/** Habitats that draw nothing, or too little (engine/casting.ts). */
function castingIssues(q: QuestDef, { warn }: Report): void {
  if (!q.habitats?.length) return;
  if (isDelve(q.id)) warn('Habitats draw nothing here: a quest id starting with "delve-" plays as a generated floor, whose foes stay as placed.');
  const unfit = unfitHabitats(q);
  if (unfit.length)
    warn(
      `Too few creatures of the right strength at depth ${questDepth(q)}: ${unfit.map((id) => HABITAT_LABELS[id]).join(', ')}`,
      // dropping them all would leave the quest without any
      unfit.length < q.habitats.length ? { fixId: 'drop-unfit-habitats', fixLabel: 'Drop them' } : {}
    );
  if (q.monsters.length && !q.monsters.some((m) => !isStoryFoe(m) && bandOf(q, m) !== '.'))
    warn(
      isOpenAir(q)
        ? 'Habitats are set, but no foe belongs to a band: on open ground, only bands are drawn anew.'
        : 'Habitats are set, but every foe is a story foe or stands in a corridor: no room is drawn anew.'
    );
}

/** `facts`: those the chapters before may give; undefined when the chapter is looked at by itself. */
function designIssues(q: QuestDef, facts: readonly string[] | undefined, { warn }: Report): void {
  const open = isOpenAir(q);
  const usedRooms = new Set(usedRoomLetters(q));
  const unusedThemes = Object.keys(q.themes).filter((k) => !usedRooms.has(k));
  if (unusedThemes.length) warn(`Unused room theme(s): ${unusedThemes.join(', ')}`, { fixId: 'prune-unused-themes', fixLabel: 'Prune themes' });
  // by day there is light enough
  if (!open && !q.furniture.some((f) => f.type === 'brazier' || f.type === 'candelabrum')) warn('No braziers or candelabra placed — rooms may feel dark in 3D.');
  if (q.scenery?.length && !open) warn('Scenery only shows under the open sky: choose the village, forest, peaks or streets setting.', { selection: { kind: 'scenery', index: 0 } });
  for (const sel of badLooks(q).slice(0, 1))
    warn(`${nameOf(q, sel)} wears a look made for another kind or size: the game may show its plain one.`, { selection: sel, fixId: 'plain-looks', fixLabel: 'Take such looks off' });
  for (const index of badDecor(q).slice(0, 1))
    warn(`${nameOf(q, { kind: 'decor', index })} at (${q.decor![index].x}, ${q.decor![index].y}) will not show: it needs a floor under it, and a wall piece a wall without a door behind it.`, {
      tile: [q.decor![index].x, q.decor![index].y], selection: { kind: 'decor', index }, fixId: 'drop-decor', fixLabel: 'Remove what cannot show',
    });
  if (q.peaceful && q.objective.kind !== 'escape')
    warn('A peaceful place is over when the company leaves it, whatever its objective says.', { fixId: 'peaceful-rules', fixLabel: 'Make it Escape' });
  if (q.peaceful && !q.folk?.length && !q.traders?.length) warn('There is nobody to meet in this peaceful place.');
  if (facts)
    q.folk?.forEach((f, index) => {
      for (const fact of [...(f.when?.has ?? []), ...(f.when?.not ?? [])])
        if (!facts.includes(fact)) warn(`${FOLK_CATALOG[f.id].label} waits for "${fact}", which no chapter before this one gives.`, { tile: [f.x, f.y], selection: { kind: 'folk', index } });
    });
  if (q.monsters.length === 0 && !q.peaceful) warn('No monsters placed on this map.');
}

function textIssues(chapter: ScenarioChapter, { text }: Report): void {
  const { quest: q, i18n } = chapter;
  const find = (key: string): Extra => ({ story: { tab: 'texts', find: key } });
  if (!i18n.title.en.trim()) text('Missing English quest title.', find('title'));
  if (!i18n.title.fr.trim()) text('Missing French quest title.', find('title'));
  if (!i18n.brief.en.trim() || !i18n.brief.fr.trim()) text('Briefing text missing in EN or FR.', find('brief'));
  if (!i18n.goal.en.trim() || !i18n.goal.fr.trim()) text('Objective goal text missing in EN or FR.', find('goal'));
  if (chapterTexts(chapter).some(([, v]) => hasFrenchTypographyIssue(v.fr)))
    text('French text uses straight apostrophes or plain spaces before !?;:.', { fixId: 'fix-fr-typography', fixLabel: 'Fix FR typography' });

  /** What the quest names must have its words. */
  const named = (what: string, key: string | undefined, texts: Record<string, LocaleText> | undefined) => {
    if (key && !texts?.[key]?.en) text(`Missing i18n entry for ${what} "${key}".`, find(key));
  };
  for (const m of q.monsters) named('boss name', m.name, i18n.bosses);
  q.folk?.forEach((f, index) => {
    if (f.name && !i18n.talks?.[f.name]?.en) text(`Missing text for the villager name "${f.name}".`, { selection: { kind: 'folk', index } });
  });
  if (q.objective.kind === 'retrieve') named('objective relic', q.objective.relic, i18n.relics);
  for (const c of q.chests) named('chest relic', c.relic, i18n.relics);
  for (const tr of q.triggers ?? []) named('trigger message', tr.message, i18n.messages);
  for (const sq of q.sidequests ?? []) named('captive', sq.captive, i18n.captives);
}

/** `pack`: the scenario it is a chapter of, whose other chapters give facts its people may ask for. */
export function diagnoseChapter(chapter: ScenarioChapter, pack?: ScenarioPack): EditorIssue[] {
  const { quest: q, i18n } = chapter;
  const report = newReport();
  // nothing else can be said of it, and the engine's check needs a map
  if (!q.map.length || !q.map[0].length) {
    report.error('Map is empty');
    return report.issues;
  }
  const at = pack?.chapters.indexOf(chapter) ?? -1;
  engineErrors(q, report);
  ruleIssues(q, report);
  castingIssues(q, report);
  designIssues(q, at < 0 ? undefined : factsBefore(pack!.chapters, at), report);
  textIssues(chapter, report);
  if (!isBlank(i18n.line) && !q.monsters.some((m) => m.boss)) report.warn('The boss’s line is never said: no monster is marked as a boss.', { story: { tab: 'texts', find: 'line' } });
  for (const { message, at: story } of diagnoseTalks(chapter, pack)) report.talk(message, { story });
  return report.issues;
}

const unfitHabitats = (q: QuestDef): HabitatId[] => {
  const few = new Set(habitatFits(q).filter((f) => f.kinds < HABITAT_MIN_KINDS).map((f) => f.id));
  return (q.habitats ?? []).filter((h) => few.has(h));
};

/** Moves every trader, or villager, the engine complains about to the nearest free tile the heroes can walk to. */
function moveBad(q: QuestDef, list: 'traders' | 'folk', move: (q: QuestDef, index: number, to: { x: number; y: number }) => QuestDef): QuestDef {
  let next = q;
  (q[list] ?? []).forEach((t, i) => {
    const rest = { ...next, [list]: (next[list] as unknown[]).filter((_, j) => j !== i) };
    const walk = computeReachability(rest);
    if (!walk) return;
    // the quest may have other faults: this one must add none
    const faults = new Set(validateQuest(rest));
    const fine = ([x, y]: readonly [number, number]) =>
      walk.strictReach[y * walk.w + x] === 1 && entityAtTile(rest, x, y).kind === 'tile' && validateQuest(move(next, i, { x, y })).every((m) => faults.has(m));
    if (t.x < walk.w && t.y < walk.h && fine([t.x, t.y])) return;
    const far = ([x, y]: readonly [number, number]) => Math.abs(x - t.x) + Math.abs(y - t.y);
    const tiles = Array.from({ length: walk.w * walk.h }, (_, k) => [k % walk.w, Math.floor(k / walk.w)] as const).sort((a, b) => far(a) - far(b));
    const to = tiles.find(fine);
    if (to) next = move(next, i, { x: to[0], y: to[1] });
  });
  return next;
}

/** Takes the chasm away from under whatever stands over one. */
function clearChasmUnderThings(q: QuestDef): QuestDef {
  const terrain = terrainMapFromQuest(q);
  const one = (o: { x: number; y: number }): [number, number] => [o.x, o.y];
  const taken: Array<[number, number]> = [
    ...q.start,
    ...(q.exit ? [q.exit] : []),
    ...[...(q.companion ? [q.companion] : []), ...q.chests, ...(q.traders ?? []), ...(q.folk ?? []), ...(q.props ?? []), ...q.traps, ...(q.keys ?? [])].map(one),
    ...q.furniture.flatMap(furnitureTiles),
    ...(q.pieces ?? []).flatMap((p) => (p.type === 'bridge' && p.tiles) || [one(p)]),
  ];
  const conflicts = taken.filter(([x, y]) => terrain.get(`${x},${y}`) === 'chasm');
  return conflicts.length ? clearTerrainOnTiles(q, conflicts) : q;
}

/** The chapter repaired, or the same one when this fix can do nothing for it. */
export function applyQuickFix(chapter: ScenarioChapter, fixId: QuickFixId): ScenarioChapter {
  const q = chapter.quest;
  const withQuest = (quest: QuestDef) => (quest === q ? chapter : { ...chapter, quest });
  switch (fixId) {
    case 'prune-unused-themes':
      return withQuest(pruneUnusedThemes(q));

    case 'fix-fr-typography':
      return { ...chapter, i18n: mapTexts(chapter.i18n, frenchFixed) };

    case 'sync-strongbox-locks': {
      const chests = q.chests.map((c) => {
        if (c.kind === 'strongbox') return { ...c, locked: true };
        if (!c.locked) return c;
        const { locked: _, ...rest } = c;
        return rest;
      });
      return { ...chapter, quest: { ...q, chests } };
    }

    case 'fill-missing-starts':
      return withQuest(fillStarts(q));

    case 'assign-missing-boss-id': {
      if (q.objective.kind !== 'slay' && q.objective.kind !== 'slayEscape') return chapter;
      const bossIdx = Math.max(0, q.monsters.findIndex((m) => m.boss));
      const boss = q.monsters[bossIdx];
      if (!boss) return chapter;
      const target = boss.id || q.objective.target || 'boss';
      return withQuest({
        ...q,
        monsters: q.monsters.map((m, i) => (i === bossIdx ? { ...m, id: target, boss: true } : m)),
        objective: { kind: q.objective.kind, target },
      });
    }

    case 'clear-chasm-conflicts':
      return withQuest(clearChasmUnderThings(q));

    case 'move-traders':
      return withQuest(moveBad(q, 'traders', updateTrader));

    case 'move-folk':
      return withQuest(moveBad(q, 'folk', updateFolk));

    case 'settle-scenery':
      return withQuest(settleScenery(q));

    case 'plain-looks': {
      const bad = new Set(badLooks(q).map(refKey));
      const plain = <T extends { look?: string }>(kind: 'door' | 'trap' | 'furniture', list: T[]) => list.map((o, index) => (bad.has(refKey({ kind, index })) ? { ...o, look: undefined } : o));
      return withQuest({ ...q, doors: plain('door', q.doors), traps: plain('trap', q.traps), furniture: plain('furniture', q.furniture) });
    }

    case 'drop-decor': {
      const bad = new Set(badDecor(q));
      return withQuest({ ...q, decor: q.decor?.filter((_, i) => !bad.has(i)) });
    }

    case 'peaceful-rules':
      return withQuest({ ...q, monsters: [], triggers: undefined, objective: { kind: 'escape' } });

    case 'drop-unfit-habitats': {
      const unfit = new Set(unfitHabitats(q));
      return { ...chapter, quest: updateQuestSettings(q, { habitats: q.habitats?.filter((h) => !unfit.has(h)) }) };
    }
  }
}

export interface ReachabilityMap {
  w: number;
  h: number;
  strictReach: Uint8Array;
  foundReach: Uint8Array;
  allReach: Uint8Array;
}

export function computeReachability(q: QuestDef): ReachabilityMap | null {
  if (!q.map.length || !q.map[0].length || q.start.length === 0) return null;
  try {
    const b = buildBoard(q);
    const [sx, sy] = q.start[0];
    if (sx < 0 || sy < 0 || sx >= b.w || sy >= b.h) return null;
    if (b.region[sy * b.w + sx] < 0) return null;
    const walk = questGround(q, b);
    const strict = progressReach(q, b, walk, false, true);
    const found = progressReach(q, b, walk, true, true);
    const all = progressReach(q, b, walk, true, false);
    return { w: b.w, h: b.h, strictReach: strict.reach, foundReach: found.reach, allReach: all.reach };
  } catch {
    return null;
  }
}
