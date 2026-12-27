// Validation diagnostics, quick fixes, French typography checks, and reachability overlay.

import { isDelve } from '../../src/content/delve/spec';
import type { HabitatId } from '../../src/content/bestiary/habitats';
import { questDepth } from '../../src/content/depth';
import { QUESTS } from '../../src/content/quests';
import { buildBoard, furnitureTiles } from '../../src/engine/board';
import { bandOf, isStoryFoe } from '../../src/engine/casting';
import { OPEN_AIR, SCENERY, type QuestDef } from '../../src/engine/types';
import { progressReach, questGround, validateQuest } from '../../src/engine/validate';
import { fillStarts, pruneUnusedThemes, usedRoomLetters } from './grid';
import { FOLK_CATALOG, habitatFits, HABITAT_LABELS, HABITAT_MIN_KINDS } from './catalog';
import { entityAtTile, updateQuestSettings, updateTrader } from './ops';
import { settleScenery, updateFolk } from './places';
import { clearTerrainOnTiles, terrainMapFromQuest } from './terrain';
import type { EditorIssue, QuickFixId, ScenarioChapter, Selection } from './types';

const CAMPAIGN_QUEST_IDS = new Set(QUESTS.map((q) => q.id));

const COORD_RE = /\((\d+)\s*,\s*(\d+)/;
const DOOR_RE = /\b(?:door|portcullis|illusory\s+wall|rune\s+door)\s+(?:d)?(\d+)\b/i;
const MONSTER_RE = /\bmonster\s+(?:m(?=\d))?([^\s:]+)/i;
const CHEST_RE = /\bchest\s+([^\s:]+)/i;
const FURNITURE_RE = /\bfurniture\s+(\d+)\b/i;
const TRADER_RE = /^trader\s+(\S+)/i;
const FOLK_RE = /^villager\s+(\S+)/i;
const SCENERY_RE = new RegExp(`^(?:${SCENERY.join('|')}) at .* is not on free rock$`);
const TRAP_RE = /\btrap\s+(\d+)\b/i;
const PIECE_RE = /\bpiece\s+s(\d+)\b/i;
const START_RE = /\bstart\s+(\d+)\b/i;
const PROP_RE = /\b(?:prop|altar)\s+([^\s:]+)/i;
const BRAZIER_RE = /\bbrazier\s+f(\d+)\b/i;
const TRIGGER_RE = /\btrigger\s+([^\s:]+)/i;
const SIDEQUEST_RE = /\bside\s*quest\s+([^\s:]+)/i;
const ROOM_RE = /\broom\s+(\S+)\s+(?:has no theme|has no known shape|is split)/i;

const FR_LETTERS = 'a-zA-ZéèêëàâäîïôöùûüçœæÉÈÊËÀÂÄÎÏÔÖÙÛÜÇŒÆ';
const FR_APOSTROPHE_FIX_RE = new RegExp(`([${FR_LETTERS}])'([${FR_LETTERS}])`, 'g');
const FR_APOSTROPHE_TEST_RE = new RegExp(`[${FR_LETTERS}]'[${FR_LETTERS}]`);

/** Normalizes French typography to satisfy tests/i18n.test.ts rules. */
export function fixFrenchTypography(s: string): string {
  return s
    .replace(FR_APOSTROPHE_FIX_RE, '$1’$2')
    .replace(/ ([!?;:])/g, '\u202f$1');
}

export function hasFrenchTypographyIssue(s: string): boolean {
  return FR_APOSTROPHE_TEST_RE.test(s) || / [!?;:]/.test(s);
}

function locateError(q: QuestDef, message: string): { tile?: [number, number]; selection?: Selection; fixId?: QuickFixId; fixLabel?: string } {
  const coord = COORD_RE.exec(message);
  const tile: [number, number] | undefined = coord ? [Number(coord[1]), Number(coord[2])] : undefined;

  if (message.includes('chasm') && q.terrain?.some((t) => t.type === 'chasm')) {
    const base = locateWithoutChasm(q, message, tile);
    return { ...base, fixId: 'clear-chasm-conflicts', fixLabel: 'Clear chasm' };
  }
  return locateWithoutChasm(q, message, tile);
}

function locateWithoutChasm(
  q: QuestDef,
  message: string,
  tile?: [number, number]
): { tile?: [number, number]; selection?: Selection; fixId?: QuickFixId; fixLabel?: string } {
  const traderM = TRADER_RE.exec(message);
  if (traderM && q.traders?.length) {
    const at = tile && q.traders.findIndex((t) => t.x === tile[0] && t.y === tile[1]);
    const idx = at !== undefined && at >= 0 ? at : q.traders.findIndex((t) => t.trader === traderM[1]);
    if (idx >= 0) {
      const t = q.traders[idx];
      return { tile: tile ?? [t.x, t.y], selection: { kind: 'trader', index: idx }, fixId: 'move-traders', fixLabel: 'Move trader' };
    }
  }
  const folkM = FOLK_RE.exec(message);
  const who = folkM ? (q.folk ?? []).findIndex((f) => f.id === folkM[1] && (!tile || (f.x === tile[0] && f.y === tile[1]))) : -1;
  if (who >= 0) {
    const f = q.folk![who];
    // moving them mends where they stand, not what they wait for
    const fix = /waits for|stands here twice/.test(message) ? {} : { fixId: 'move-folk' as const, fixLabel: 'Move villager' };
    return { tile: tile ?? [f.x, f.y], selection: { kind: 'folk', index: who }, ...fix };
  }
  if (SCENERY_RE.test(message) && tile) {
    const idx = (q.scenery ?? []).flatMap((s, i) => (furnitureTiles(s).some(([x, y]) => x === tile[0] && y === tile[1]) ? [i] : [])).pop();
    if (idx !== undefined) return { tile, selection: { kind: 'scenery', index: idx }, fixId: 'settle-scenery', fixLabel: 'Give it rock' };
  }
  if (message === 'a peaceful place has foes') return { fixId: 'peaceful-rules', fixLabel: 'Take the foes away' };
  const doorM = DOOR_RE.exec(message);
  if (doorM) {
    const idx = Number(doorM[1]) - 1;
    if (idx >= 0 && idx < q.doors.length) {
      return { tile: tile ?? [q.doors[idx].x, q.doors[idx].y], selection: { kind: 'door', index: idx } };
    }
  }
  const monM = MONSTER_RE.exec(message);
  if (monM) {
    const token = monM[1];
    let idx = q.monsters.findIndex((m) => m.id === token);
    if (idx < 0 && /^\d+$/.test(token)) idx = Number(token) - 1;
    if (idx >= 0 && idx < q.monsters.length) {
      return { tile: tile ?? [q.monsters[idx].x, q.monsters[idx].y], selection: { kind: 'monster', index: idx } };
    }
  }
  const chestM = CHEST_RE.exec(message);
  if (chestM) {
    const token = chestM[1];
    if (token.toLowerCase() !== 'at') {
      let idx = q.chests.findIndex((c) => c.id === token);
      if (idx < 0 && /^\d+$/.test(token)) idx = Number(token) - 1;
      if (idx >= 0 && idx < q.chests.length) {
        return {
          tile: tile ?? [q.chests[idx].x, q.chests[idx].y],
          selection: { kind: 'chest', index: idx },
          ...(message.includes('strongbox') ? { fixId: 'sync-strongbox-locks' as const, fixLabel: 'Fix locks' } : {}),
        };
      }
    } else if (tile) {
      const idx = q.chests.findIndex((c) => c.x === tile[0] && c.y === tile[1]);
      if (idx >= 0) return { tile, selection: { kind: 'chest', index: idx } };
    }
  }
  const furnM = FURNITURE_RE.exec(message);
  if (furnM) {
    const idx = Number(furnM[1]) - 1;
    if (idx >= 0 && idx < q.furniture.length) {
      return { tile: tile ?? [q.furniture[idx].x, q.furniture[idx].y], selection: { kind: 'furniture', index: idx } };
    }
  }
  const brazM = BRAZIER_RE.exec(message);
  if (brazM) {
    const idx = Number(brazM[1]);
    if (idx >= 0 && idx < q.furniture.length) {
      return { tile: tile ?? [q.furniture[idx].x, q.furniture[idx].y], selection: { kind: 'furniture', index: idx } };
    }
  }
  const trapM = TRAP_RE.exec(message);
  if (trapM) {
    const idx = Number(trapM[1]) - 1;
    if (idx >= 0 && idx < q.traps.length) {
      return { tile: tile ?? [q.traps[idx].x, q.traps[idx].y], selection: { kind: 'trap', index: idx } };
    }
  }
  const pieceM = PIECE_RE.exec(message);
  if (pieceM) {
    const idx = Number(pieceM[1]) - 1;
    const pieces = q.pieces ?? [];
    if (idx >= 0 && idx < pieces.length) {
      return { tile: tile ?? [pieces[idx].x, pieces[idx].y], selection: { kind: 'piece', index: idx } };
    }
  }
  const propM = PROP_RE.exec(message);
  if (propM && q.props?.length) {
    const idx = q.props.findIndex((p) => p.id === propM[1]);
    if (idx >= 0) {
      return { tile: tile ?? [q.props[idx].x, q.props[idx].y], selection: { kind: 'prop', index: idx } };
    }
  }
  const trM = TRIGGER_RE.exec(message);
  if (trM && q.triggers?.length) {
    const idx = q.triggers.findIndex((t) => t.id === trM[1]);
    if (idx >= 0) {
      const sp = q.triggers[idx].spawn[0];
      return { tile: tile ?? (sp ? [sp.x, sp.y] : undefined), selection: { kind: 'trigger', index: idx } };
    }
  }
  const sqM = SIDEQUEST_RE.exec(message);
  if (sqM && q.sidequests?.length) {
    const idx = q.sidequests.findIndex((sq) => sq.id === sqM[1]);
    if (idx >= 0) {
      return { tile: tile ?? [q.sidequests[idx].x, q.sidequests[idx].y], selection: { kind: 'sidequest', index: idx } };
    }
  }
  if (message.toLowerCase().includes('key at') && tile && q.keys?.length) {
    const idx = q.keys.findIndex((k) => k.x === tile[0] && k.y === tile[1]);
    if (idx >= 0) return { tile, selection: { kind: 'key', index: idx } };
  }
  const startM = START_RE.exec(message);
  if (startM) {
    const idx = Number(startM[1]) - 1;
    if (idx >= 0 && idx < q.start.length) {
      return { tile: tile ?? q.start[idx], selection: { kind: 'start', index: idx } };
    }
  }
  if (message === 'a quest needs 4 start tiles') {
    return { fixId: 'fill-missing-starts', fixLabel: 'Auto-fill starts' };
  }
  if (
    message.includes('slay target') &&
    (message.includes('missing') || message.includes('no monster') || message.includes('not found')) &&
    !message.includes('unreachable') &&
    q.monsters.length > 0
  ) {
    return { fixId: 'assign-missing-boss-id', fixLabel: 'Link target' };
  }
  const roomM = ROOM_RE.exec(message);
  if (roomM) {
    return { selection: { kind: 'room', letter: roomM[1] } };
  }
  if (message.includes('exit') && q.exit) {
    return { tile: q.exit, selection: { kind: 'exit' } };
  }
  if (message.includes('companion') && q.companion) {
    return { tile: [q.companion.x, q.companion.y], selection: { kind: 'companion' } };
  }
  return { tile };
}

/** `before`: the facts the chapters before this one may give (./facts.ts); none known, none checked. */
export function diagnoseChapter(chapter: ScenarioChapter, before?: readonly string[]): EditorIssue[] {
  const q = chapter.quest;
  const open = OPEN_AIR.some((b) => b === q.biome);
  const issues: EditorIssue[] = [];
  let seq = 0;

  // Guard validateQuest against empty map or missing start tiles crashing buildBoard/progressReach
  if (!q.map.length || !q.map[0].length) {
    issues.push({
      id: `e-${seq++}`,
      severity: 'error',
      source: 'engine',
      message: 'Map is empty',
    });
    return issues;
  }

  if (q.start.length === 0) {
    issues.push({
      id: `e-${seq++}`,
      severity: 'error',
      source: 'engine',
      message: 'a quest needs 4 start tiles',
      fixId: 'fill-missing-starts',
      fixLabel: 'Auto-fill starts',
    });
  } else {
    try {
      const errs = validateQuest(q);
      for (const msg of errs) {
        const loc = locateError(q, msg);
        issues.push({
          id: `e-${seq++}`,
          severity: 'error',
          source: 'engine',
          message: msg,
          ...loc,
        });
      }
    } catch (err) {
      issues.push({
        id: `e-${seq++}`,
        severity: 'error',
        source: 'engine',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Additional schema & design checks
  if (!q.id.trim()) {
    issues.push({ id: `e-${seq++}`, severity: 'error', source: 'engine', message: 'Quest ID cannot be empty.' });
  } else if (CAMPAIGN_QUEST_IDS.has(q.id)) {
    issues.push({
      id: `w-${seq++}`,
      severity: 'warning',
      source: 'design',
      message: `Quest ID "${q.id}" matches an official campaign quest (rename before exporting).`,
    });
  }

  const checkDups = (kind: string, items: Array<{ id?: string }>) => {
    const seen = new Set<string>();
    for (const it of items) {
      if (!it.id) continue;
      if (seen.has(it.id)) {
        issues.push({
          id: `e-${seq++}`,
          severity: 'error',
          source: 'engine',
          message: `Duplicate ${kind} id "${it.id}".`,
        });
      }
      seen.add(it.id);
    }
  };
  checkDups('monster', q.monsters);
  checkDups('chest', q.chests);
  checkDups('prop', q.props ?? []);
  checkDups('trigger', q.triggers ?? []);

  const altarCount = (q.props ?? []).filter((p) => p.type === 'ward_altar').length;
  if (q.objective.kind === 'seal' && altarCount === 0) {
    issues.push({
      id: `e-${seq++}`,
      severity: 'error',
      source: 'engine',
      message: 'Seal objective requires at least one ward_altar prop (shrines do not count).',
    });
  }

  q.monsters.forEach((m, i) => {
    if (m.phase2Summon?.length && m.phase2At === undefined) {
      issues.push({
        id: `w-${seq++}`,
        severity: 'warning',
        source: 'design',
        message: `Boss monster ${m.id ?? i + 1} has phase2Summon without phase2At HP threshold.`,
        tile: [m.x, m.y],
        selection: { kind: 'monster', index: i },
      });
    }
  });

  q.triggers?.forEach((tr, i) => {
    if (tr.when.kind === 'round' && tr.when.n < 2) {
      issues.push({
        id: `w-${seq++}`,
        severity: 'warning',
        source: 'design',
        message: `Trigger "${tr.id}" has round ${tr.when.n} (< 2) and will never fire.`,
        selection: { kind: 'trigger', index: i },
      });
    } else if (tr.when.kind === 'sealed' && tr.when.count > altarCount) {
      issues.push({
        id: `w-${seq++}`,
        severity: 'warning',
        source: 'design',
        message: `Trigger "${tr.id}" waits for ${tr.when.count} sealed altars, but only ${altarCount} exist.`,
        selection: { kind: 'trigger', index: i },
      });
    }
  });

  // What each game draws (engine/casting.ts)
  if (q.habitats?.length) {
    if (isDelve(q.id)) {
      issues.push({
        id: `w-${seq++}`,
        severity: 'warning',
        source: 'design',
        message: 'Habitats draw nothing here: a quest id starting with "delve-" plays as a generated floor, whose foes stay as placed.',
      });
    }
    const unfit = unfitHabitats(q);
    if (unfit.length) {
      issues.push({
        id: `w-${seq++}`,
        severity: 'warning',
        source: 'design',
        message: `Too few creatures of the right strength at depth ${questDepth(q)}: ${unfit.map((id) => HABITAT_LABELS[id]).join(', ')}`,
        // dropping them all would leave the quest without any
        ...(unfit.length < q.habitats.length ? { fixId: 'drop-unfit-habitats' as const, fixLabel: 'Drop them' } : {}),
      });
    }
    if (q.monsters.length && !q.monsters.some((m) => !isStoryFoe(m) && bandOf(q, m) !== '.')) {
      issues.push({
        id: `w-${seq++}`,
        severity: 'warning',
        source: 'design',
        message: open
          ? 'Habitats are set, but no foe belongs to a band: on open ground, only bands are drawn anew.'
          : 'Habitats are set, but every foe is a story foe or stands in a corridor: no room is drawn anew.',
      });
    }
  }

  // Design warnings
  const usedRooms = new Set(usedRoomLetters(q));
  const unusedThemes = Object.keys(q.themes).filter((k) => !usedRooms.has(k));
  if (unusedThemes.length > 0) {
    issues.push({
      id: `w-${seq++}`,
      severity: 'warning',
      source: 'design',
      message: `Unused room theme(s): ${unusedThemes.join(', ')}`,
      fixId: 'prune-unused-themes',
      fixLabel: 'Prune themes',
    });
  }
  // by day there is light enough
  if (!open && !q.furniture.some((f) => f.type === 'brazier' || f.type === 'candelabrum')) {
    issues.push({
      id: `w-${seq++}`,
      severity: 'warning',
      source: 'design',
      message: 'No braziers or candelabra placed — rooms may feel dark in 3D.',
    });
  }
  if (q.scenery?.length && !open) {
    issues.push({
      id: `w-${seq++}`,
      severity: 'warning',
      source: 'design',
      message: 'Scenery only shows under the open sky: choose the village, forest, peaks or streets setting.',
      selection: { kind: 'scenery', index: 0 },
    });
  }
  if (q.peaceful && q.objective.kind !== 'escape') {
    issues.push({
      id: `w-${seq++}`,
      severity: 'warning',
      source: 'design',
      message: 'A peaceful place is over when the company leaves it, whatever its objective says.',
      fixId: 'peaceful-rules',
      fixLabel: 'Make it Escape',
    });
  }
  if (q.peaceful && !q.folk?.length && !q.traders?.length) {
    issues.push({ id: `w-${seq++}`, severity: 'warning', source: 'design', message: 'There is nobody to meet in this peaceful place.' });
  }
  (q.folk ?? []).forEach((f, i) => {
    for (const fact of before ? [...(f.when?.has ?? []), ...(f.when?.not ?? [])] : []) {
      if (before!.includes(fact)) continue;
      issues.push({
        id: `w-${seq++}`,
        severity: 'warning',
        source: 'design',
        message: `${FOLK_CATALOG[f.id].label} waits for "${fact}", which no chapter before this one gives.`,
        tile: [f.x, f.y],
        selection: { kind: 'folk', index: i },
      });
    }
  });
  for (const id of Object.keys(q.talks ?? {}) as Array<keyof typeof FOLK_CATALOG>) {
    if (q.talks![id]?.length && !q.folk?.some((f) => f.id === id)) {
      issues.push({ id: `w-${seq++}`, severity: 'warning', source: 'design', message: `${FOLK_CATALOG[id].label} has a conversation here, but does not stand on this map.` });
    }
  }
  if (q.monsters.length === 0 && !q.peaceful) {
    issues.push({
      id: `w-${seq++}`,
      severity: 'warning',
      source: 'design',
      message: 'No monsters placed on this map.',
    });
  }

  // i18n checks
  const { i18n } = chapter;
  if (!i18n.title.en.trim()) {
    issues.push({ id: `i-${seq++}`, severity: 'warning', source: 'i18n', message: 'Missing English quest title.' });
  }
  if (!i18n.title.fr.trim()) {
    issues.push({ id: `i-${seq++}`, severity: 'warning', source: 'i18n', message: 'Missing French quest title.' });
  }
  if (!i18n.brief.en.trim() || !i18n.brief.fr.trim()) {
    issues.push({ id: `i-${seq++}`, severity: 'warning', source: 'i18n', message: 'Briefing text missing in EN or FR.' });
  }
  if (!i18n.goal.en.trim() || !i18n.goal.fr.trim()) {
    issues.push({ id: `i-${seq++}`, severity: 'warning', source: 'i18n', message: 'Objective goal text missing in EN or FR.' });
  }

  const frStrings = [
    i18n.title.fr,
    i18n.brief.fr,
    i18n.goal.fr,
    ...Object.values(i18n.bosses).map((v) => v.fr),
    ...Object.values(i18n.relics).map((v) => v.fr),
    ...Object.values(i18n.messages).map((v) => v.fr),
    ...Object.values(i18n.captives ?? {}).map((v) => v.fr),
    ...Object.values(i18n.champions ?? {}).map((v) => v.fr),
    ...Object.values(i18n.talks ?? {}).map((v) => v.fr),
    i18n.line?.fr ?? '',
    i18n.spoken?.fr ?? '',
  ];
  if (frStrings.some((s) => hasFrenchTypographyIssue(s))) {
    issues.push({
      id: `i-${seq++}`,
      severity: 'warning',
      source: 'i18n',
      message: 'French text uses straight apostrophes or plain spaces before !?;:.',
      fixId: 'fix-fr-typography',
      fixLabel: 'Fix FR typography',
    });
  }

  // Referenced i18n key checks
  for (const m of q.monsters) {
    if (m.name && !i18n.bosses[m.name]?.en) {
      issues.push({
        id: `i-${seq++}`,
        severity: 'warning',
        source: 'i18n',
        message: `Missing i18n entry for boss name "${m.name}".`,
      });
    }
  }
  (q.folk ?? []).forEach((f, i) => {
    if (f.name && !i18n.talks?.[f.name]?.en) {
      issues.push({
        id: `i-${seq++}`,
        severity: 'warning',
        source: 'i18n',
        message: `Missing text for the villager name "${f.name}".`,
        selection: { kind: 'folk', index: i },
      });
    }
  });
  if (q.objective.kind === 'retrieve' && !i18n.relics[q.objective.relic]?.en) {
    issues.push({
      id: `i-${seq++}`,
      severity: 'warning',
      source: 'i18n',
      message: `Missing i18n entry for objective relic "${q.objective.relic}".`,
    });
  }
  for (const c of q.chests) {
    if (c.relic && !i18n.relics[c.relic]?.en) {
      issues.push({
        id: `i-${seq++}`,
        severity: 'warning',
        source: 'i18n',
        message: `Missing i18n entry for chest relic "${c.relic}".`,
      });
    }
  }
  for (const tr of q.triggers ?? []) {
    if (tr.message && !i18n.messages[tr.message]?.en) {
      issues.push({
        id: `i-${seq++}`,
        severity: 'warning',
        source: 'i18n',
        message: `Missing i18n entry for trigger message "${tr.message}".`,
      });
    }
  }
  for (const sq of q.sidequests ?? []) {
    if (sq.captive && !i18n.captives?.[sq.captive]?.en) {
      issues.push({
        id: `i-${seq++}`,
        severity: 'warning',
        source: 'i18n',
        message: `Missing i18n entry for captive "${sq.captive}".`,
      });
    }
  }

  return issues;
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

/** The chapter repaired, or the same one when this fix can do nothing for it. */
export function applyQuickFix(chapter: ScenarioChapter, fixId: QuickFixId): ScenarioChapter {
  const q = chapter.quest;
  const withQuest = (quest: QuestDef) => (quest === q ? chapter : { ...chapter, quest });
  switch (fixId) {
    case 'prune-unused-themes':
      return withQuest(pruneUnusedThemes(q));

    case 'fix-fr-typography': {
      const { line, spoken } = chapter.i18n;
      const fixMap = (rec: Record<string, { en: string; fr: string }>) =>
        Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, { en: v.en, fr: fixFrenchTypography(v.fr) }]));
      return {
        ...chapter,
        i18n: {
          ...chapter.i18n,
          title: { en: chapter.i18n.title.en, fr: fixFrenchTypography(chapter.i18n.title.fr) },
          brief: { en: chapter.i18n.brief.en, fr: fixFrenchTypography(chapter.i18n.brief.fr) },
          goal: { en: chapter.i18n.goal.en, fr: fixFrenchTypography(chapter.i18n.goal.fr) },
          bosses: fixMap(chapter.i18n.bosses),
          relics: fixMap(chapter.i18n.relics),
          messages: fixMap(chapter.i18n.messages),
          ...(chapter.i18n.captives ? { captives: fixMap(chapter.i18n.captives) } : {}),
          ...(chapter.i18n.champions ? { champions: fixMap(chapter.i18n.champions) } : {}),
          ...(chapter.i18n.talks ? { talks: fixMap(chapter.i18n.talks) } : {}),
          ...(line ? { line: { en: line.en, fr: fixFrenchTypography(line.fr) } } : {}),
          ...(spoken ? { spoken: { en: spoken.en, fr: fixFrenchTypography(spoken.fr) } } : {}),
        },
      };
    }

    case 'sync-strongbox-locks': {
      const chests = q.chests.map((c) => {
        if (c.kind === 'strongbox') return { ...c, locked: true };
        if (c.locked) {
          const copy = { ...c };
          delete copy.locked;
          return copy;
        }
        return c;
      });
      return { ...chapter, quest: { ...q, chests } };
    }

    case 'fill-missing-starts':
      return withQuest(fillStarts(q));

    case 'assign-missing-boss-id': {
      if (q.objective.kind !== 'slay' && q.objective.kind !== 'slayEscape') return chapter;
      const bossIdx = Math.max(0, q.monsters.findIndex((m) => m.boss));
      const targetMon = q.monsters[bossIdx];
      if (!targetMon) return chapter;
      const targetId = targetMon.id || q.objective.target || 'boss';
      const monsters = q.monsters.slice();
      monsters[bossIdx] = { ...targetMon, id: targetId, boss: true };
      return {
        ...chapter,
        quest: {
          ...q,
          monsters,
          objective: { kind: q.objective.kind, target: targetId },
        },
      };
    }

    case 'clear-chasm-conflicts': {
      const tMap = terrainMapFromQuest(q);
      const conflictCoords: Array<[number, number]> = [];
      const check = (x: number, y: number) => {
        if (tMap.get(`${x},${y}`) === 'chasm') conflictCoords.push([x, y]);
      };
      for (const [x, y] of q.start) check(x, y);
      if (q.exit) check(q.exit[0], q.exit[1]);
      if (q.companion) check(q.companion.x, q.companion.y);
      for (const c of q.chests) check(c.x, c.y);
      for (const t of [...(q.traders ?? []), ...(q.folk ?? [])]) check(t.x, t.y);
      for (const f of q.furniture) for (const [x, y] of furnitureTiles(f)) check(x, y);
      for (const p of q.props ?? []) check(p.x, p.y);
      for (const t of q.traps) check(t.x, t.y);
      for (const k of q.keys ?? []) check(k.x, k.y);
      for (const pc of q.pieces ?? []) {
        const tiles = pc.type === 'bridge' ? (pc.tiles ?? [[pc.x, pc.y]]) : [[pc.x, pc.y]];
        for (const [x, y] of tiles) check(x, y);
      }
      if (!conflictCoords.length) return chapter;
      return { ...chapter, quest: clearTerrainOnTiles(q, conflictCoords) };
    }

    case 'move-traders':
      return withQuest(moveBad(q, 'traders', updateTrader));

    case 'move-folk':
      return withQuest(moveBad(q, 'folk', updateFolk));

    case 'settle-scenery':
      return withQuest(settleScenery(q));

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
