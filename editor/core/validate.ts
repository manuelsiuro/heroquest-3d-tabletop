// Validation diagnostics, quick fixes, French typography checks, and reachability overlay.

import { buildBoard } from '../../src/engine/board';
import type { QuestDef } from '../../src/engine/types';
import { progressReach, questGround, validateQuest } from '../../src/engine/validate';
import { mapSize, pruneUnusedThemes, usedRoomLetters } from './grid';
import type { EditorIssue, QuickFixId, ScenarioChapter, Selection } from './types';

const COORD_RE = /\((\d+)\s*,\s*(\d+)/;
const DOOR_RE = /\bdoor\s+(?:d)?(\d+)\b/i;
const MONSTER_RE = /\bmonster\s+(?:m)?([^\s]+)/i;
const CHEST_RE = /\bchest\s+([^\s]+)/i;
const FURNITURE_RE = /\bfurniture\s+(\d+)\b/i;
const TRAP_RE = /\btrap\s+(\d+)\b/i;
const PIECE_RE = /\bpiece\s+s(\d+)\b/i;
const START_RE = /\bstart\s+(\d+)\b/i;
const ROOM_NO_THEME_RE = /^room\s+(\S+)\s+has no theme$/;

/** Normalizes French typography to satisfy tests/i18n.test.ts rules. */
export function fixFrenchTypography(s: string): string {
  return s
    .replace(/([a-zA-ZéèêëàâäîïôöùûüçÉÈÊËÀÂÄÎÏÔÖÙÛÜÇ])'([a-zA-ZéèêëàâäîïôöùûüçÉÈÊËÀÂÄÎÏÔÖÙÛÜÇ])/g, '$1’$2')
    .replace(/ ([!?;:])/g, '\u202f$1');
}

export function hasFrenchTypographyIssue(s: string): boolean {
  return /[a-zé]'[a-zéèàêô]/i.test(s) || / [!?;:]/.test(s);
}

function locateError(q: QuestDef, message: string): { tile?: [number, number]; selection?: Selection; fixId?: QuickFixId; fixLabel?: string } {
  const coord = COORD_RE.exec(message);
  const tile: [number, number] | undefined = coord ? [Number(coord[1]), Number(coord[2])] : undefined;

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
    let idx = q.chests.findIndex((c) => c.id === token);
    if (idx < 0 && /^\d+$/.test(token)) idx = Number(token) - 1;
    if (idx >= 0 && idx < q.chests.length) {
      return {
        tile: tile ?? [q.chests[idx].x, q.chests[idx].y],
        selection: { kind: 'chest', index: idx },
        ...(message.includes('strongbox') ? { fixId: 'sync-strongbox-locks' as const, fixLabel: 'Fix locks' } : {}),
      };
    }
  }
  const furnM = FURNITURE_RE.exec(message);
  if (furnM) {
    const idx = Number(furnM[1]) - 1;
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
  if (message.includes('slay target') && q.monsters.length > 0) {
    return { fixId: 'assign-missing-boss-id', fixLabel: 'Link target' };
  }
  const roomNoTheme = ROOM_NO_THEME_RE.exec(message);
  if (roomNoTheme) {
    return { selection: { kind: 'room', letter: roomNoTheme[1] } };
  }
  if (message.includes('exit') && q.exit) {
    return { tile: q.exit, selection: { kind: 'exit' } };
  }
  if (message.includes('companion') && q.companion) {
    return { tile: [q.companion.x, q.companion.y], selection: { kind: 'companion' } };
  }
  return { tile };
}

export function diagnoseChapter(chapter: ScenarioChapter): EditorIssue[] {
  const q = chapter.quest;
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
  if (!q.furniture.some((f) => f.type === 'brazier' || f.type === 'candelabrum')) {
    issues.push({
      id: `w-${seq++}`,
      severity: 'warning',
      source: 'design',
      message: 'No braziers or candelabra placed — rooms may feel dark in 3D.',
    });
  }
  if (q.monsters.length === 0) {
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

  return issues;
}

export function applyQuickFix(chapter: ScenarioChapter, fixId: QuickFixId): ScenarioChapter {
  const q = chapter.quest;
  switch (fixId) {
    case 'prune-unused-themes':
      return { ...chapter, quest: pruneUnusedThemes(q) };

    case 'fix-fr-typography': {
      const fixMap = (rec: Record<string, { en: string; fr: string }>) =>
        Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, { en: v.en, fr: fixFrenchTypography(v.fr) }]));
      return {
        ...chapter,
        i18n: {
          title: { en: chapter.i18n.title.en, fr: fixFrenchTypography(chapter.i18n.title.fr) },
          brief: { en: chapter.i18n.brief.en, fr: fixFrenchTypography(chapter.i18n.brief.fr) },
          goal: { en: chapter.i18n.goal.en, fr: fixFrenchTypography(chapter.i18n.goal.fr) },
          bosses: fixMap(chapter.i18n.bosses),
          relics: fixMap(chapter.i18n.relics),
          messages: fixMap(chapter.i18n.messages),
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

    case 'fill-missing-starts': {
      const { w, h } = mapSize(q);
      const taken = new Set<string>(q.start.map(([x, y]) => `${x},${y}`));
      const start = q.start.slice(0, 4);
      for (let y = 0; y < h && start.length < 4; y++) {
        for (let x = 0; x < w && start.length < 4; x++) {
          const c = q.map[y][x];
          if (c === '#' || c === ' ') continue;
          const k = `${x},${y}`;
          if (taken.has(k)) continue;
          taken.add(k);
          start.push([x, y]);
        }
      }
      return { ...chapter, quest: { ...q, start } };
    }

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

    case 'clear-chasm-conflicts':
      return chapter;
  }
}

export interface ReachabilityMap {
  w: number;
  h: number;
  strictReach: Uint8Array;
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
    const all = progressReach(q, b, walk, true, false);
    return { w: b.w, h: b.h, strictReach: strict.reach, allReach: all.reach };
  } catch {
    return null;
  }
}
