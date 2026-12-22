// Validation diagnostics, quick fixes, French typography checks, and reachability overlay.

import { isDelve } from '../../src/content/delve/spec';
import type { HabitatId } from '../../src/content/bestiary/habitats';
import { questDepth } from '../../src/content/depth';
import { QUESTS } from '../../src/content/quests';
import { buildBoard, furnitureTiles } from '../../src/engine/board';
import type { QuestDef } from '../../src/engine/types';
import { progressReach, questGround, validateQuest } from '../../src/engine/validate';
import { isFloorChar, mapSize, pruneUnusedThemes, usedRoomLetters } from './grid';
import { habitatFits, HABITAT_LABELS, HABITAT_MIN_KINDS } from './catalog';
import { entityAtTile, isStoryFoe, updateQuestSettings, updateTrader } from './ops';
import { clearTerrainOnTiles, terrainMapFromQuest } from './terrain';
import type { EditorIssue, QuickFixId, ScenarioChapter, Selection } from './types';

const CAMPAIGN_QUEST_IDS = new Set(QUESTS.map((q) => q.id));

const COORD_RE = /\((\d+)\s*,\s*(\d+)/;
const DOOR_RE = /\b(?:door|portcullis|illusory\s+wall|rune\s+door)\s+(?:d)?(\d+)\b/i;
const MONSTER_RE = /\bmonster\s+(?:m(?=\d))?([^\s:]+)/i;
const CHEST_RE = /\bchest\s+([^\s:]+)/i;
const FURNITURE_RE = /\bfurniture\s+(\d+)\b/i;
const TRADER_RE = /^trader\s+(\S+)/i;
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

  if (q.keys?.length && !isDelve(q.id)) {
    issues.push({
      id: `w-${seq++}`,
      severity: 'warning',
      source: 'design',
      message: 'Floor keys are only rendered in 3D for Deep Vaults quests (quest id starting with "delve-").',
      tile: [q.keys[0].x, q.keys[0].y],
      selection: { kind: 'key', index: 0 },
    });
  }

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
    if (q.monsters.length && !q.monsters.some((m) => !isStoryFoe(m) && (q.map[m.y]?.[m.x] ?? '.') !== '.')) {
      issues.push({
        id: `w-${seq++}`,
        severity: 'warning',
        source: 'design',
        message: 'Habitats are set, but every foe is a story foe or stands in a corridor: no room is drawn anew.',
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
    ...Object.values(i18n.captives ?? {}).map((v) => v.fr),
    ...Object.values(i18n.champions ?? {}).map((v) => v.fr),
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

/** Moves every trader the engine complains about to the nearest free tile the heroes can walk to. */
function moveBadTraders(q: QuestDef): QuestDef {
  let next = q;
  (q.traders ?? []).forEach((_, i) => {
    const t = next.traders![i];
    const rest = { ...next, traders: next.traders!.filter((__, j) => j !== i) };
    const walk = computeReachability(rest);
    if (!walk) return;
    // on a free tile of its own that the heroes reach without it, blocking nothing
    const fine = (x: number, y: number) => {
      const hit = entityAtTile(rest, x, y);
      if (hit.kind !== 'tile' || !walk.strictReach[y * walk.w + x]) return false;
      const moved = { ...next, traders: next.traders!.map((o, j) => (j === i ? { ...o, x, y } : o)) };
      return !validateQuest(moved).some((m) => m.includes(`trader ${t.trader}`) || m.includes('unreachable') || m.includes('cannot be reached'));
    };
    if (fine(t.x, t.y)) return;
    let best: [number, number] | null = null;
    let bestDist = Infinity;
    for (let y = 0; y < walk.h; y++) {
      for (let x = 0; x < walk.w; x++) {
        const dist = Math.abs(x - t.x) + Math.abs(y - t.y);
        if (dist < bestDist && fine(x, y)) {
          best = [x, y];
          bestDist = dist;
        }
      }
    }
    if (best) next = updateTrader(next, i, { x: best[0], y: best[1] });
  });
  return next;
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
          ...(chapter.i18n.captives ? { captives: fixMap(chapter.i18n.captives) } : {}),
          ...(chapter.i18n.champions ? { champions: fixMap(chapter.i18n.champions) } : {}),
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
      if (q.exit) taken.add(`${q.exit[0]},${q.exit[1]}`);
      if (q.companion) taken.add(`${q.companion.x},${q.companion.y}`);
      for (const m of q.monsters) taken.add(`${m.x},${m.y}`);
      for (const c of q.chests) taken.add(`${c.x},${c.y}`);
      for (const t of q.traders ?? []) taken.add(`${t.x},${t.y}`);
      for (const f of q.furniture) for (const [tx, ty] of furnitureTiles(f)) taken.add(`${tx},${ty}`);
      for (const t of q.traps) taken.add(`${t.x},${t.y}`);
      for (const p of q.props ?? []) taken.add(`${p.x},${p.y}`);
      for (const pc of q.pieces ?? []) {
        const tiles = pc.type === 'bridge' ? (pc.tiles ?? [[pc.x, pc.y]]) : [[pc.x, pc.y]];
        for (const [tx, ty] of tiles) taken.add(`${tx},${ty}`);
      }
      for (const k of q.keys ?? []) taken.add(`${k.x},${k.y}`);
      const tMap = terrainMapFromQuest(q);
      const start = q.start.slice(0, 4);
      for (let y = 0; y < h && start.length < 4; y++) {
        for (let x = 0; x < w && start.length < 4; x++) {
          const c = q.map[y]?.[x] ?? '#';
          if (!isFloorChar(c)) continue;
          const k = `${x},${y}`;
          if (taken.has(k)) continue;
          if (tMap.get(k) === 'chasm') continue;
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
      for (const t of q.traders ?? []) check(t.x, t.y);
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
      return { ...chapter, quest: moveBadTraders(q) };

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
