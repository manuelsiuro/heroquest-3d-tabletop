// Import/export codecs: TS quest codegen, EN/FR i18n snippets, ASCII overview, JSON scenario packs, campaign & delve import.

import { generateFloor } from '../../src/content/delve/generate';
import type { DelveSpec } from '../../src/content/delve/spec';
import { QUESTS } from '../../src/content/quests';
import { buildBoard, DIR_OF, furnitureTiles } from '../../src/engine/board';
import type { MonsterType, PieceType, QuestDef, Terrain } from '../../src/engine/types';
import { validateQuest } from '../../src/engine/validate';
import { en } from '../../src/i18n/en';
import { fr } from '../../src/i18n/fr';
import type { LocaleText, QuestLocalization, ScenarioChapter, ScenarioPack } from './types';

function str(v: string): string {
  return JSON.stringify(v);
}

function fmtObject(val: unknown): string {
  return JSON.stringify(val, null, 2)
    .replace(/"([a-zA-Z_][a-zA-Z0-9_]*)":/g, '$1:')
    .replace(/"/g, "'");
}

export function exportQuestTs(chapter: ScenarioChapter): string {
  const q = chapter.quest;
  const constName = q.id.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'CUSTOM_QUEST';
  const lines: string[] = [];
  lines.push("import { QuestDef } from '../../engine/types';");
  lines.push('');
  lines.push(`/** ${chapter.i18n.title.en || q.id}: ${chapter.i18n.goal.en || ''} */`);
  lines.push(`export const ${constName}: QuestDef = {`);
  lines.push(`  id: '${q.id}',`);
  lines.push(`  order: ${q.order},`);
  if (q.tutorial) lines.push('  tutorial: true,');
  lines.push('  map: [');
  for (const row of q.map) lines.push(`    '${row}',`);
  lines.push('  ],');
  lines.push(`  themes: ${fmtObject(q.themes)},`);
  lines.push(`  biome: '${q.biome}',`);
  lines.push(`  start: [${q.start.map(([x, y]) => `[${x}, ${y}]`).join(', ')}],`);
  if (q.exit) lines.push(`  exit: [${q.exit[0]}, ${q.exit[1]}],`);
  lines.push(`  doors: [${q.doors.length ? '\n' + q.doors.map((d) => `    ${fmtObject(d).replace(/\n\s*/g, ' ')},`).join('\n') + '\n  ' : ''}],`);
  lines.push(
    `  monsters: [${q.monsters.length ? '\n' + q.monsters.map((m) => `    ${fmtObject(m).replace(/\n\s*/g, ' ')},`).join('\n') + '\n  ' : ''}],`
  );
  lines.push(`  chests: [${q.chests.length ? '\n' + q.chests.map((c) => `    ${fmtObject(c).replace(/\n\s*/g, ' ')},`).join('\n') + '\n  ' : ''}],`);
  lines.push(
    `  furniture: [${q.furniture.length ? '\n' + q.furniture.map((f) => `    ${fmtObject(f).replace(/\n\s*/g, ' ')},`).join('\n') + '\n  ' : ''}],`
  );
  lines.push(`  traps: [${q.traps.length ? '\n' + q.traps.map((t) => `    ${fmtObject(t).replace(/\n\s*/g, ' ')},`).join('\n') + '\n  ' : ''}],`);
  if (q.props?.length) {
    lines.push(`  props: [\n${q.props.map((p) => `    ${fmtObject(p).replace(/\n\s*/g, ' ')},`).join('\n')}\n  ],`);
  }
  if (q.terrain?.length) {
    lines.push(`  terrain: [\n${q.terrain.map((t) => `    ${fmtObject(t).replace(/\n\s*/g, ' ')},`).join('\n')}\n  ],`);
  }
  if (q.pieces?.length) {
    lines.push(`  pieces: [\n${q.pieces.map((p) => `    ${fmtObject(p).replace(/\n\s*/g, ' ')},`).join('\n')}\n  ],`);
  }
  if (q.companion) lines.push(`  companion: { x: ${q.companion.x}, y: ${q.companion.y} },`);
  if (q.keys?.length) {
    lines.push(`  keys: [\n${q.keys.map((k) => `    ${fmtObject(k).replace(/\n\s*/g, ' ')},`).join('\n')}\n  ],`);
  }
  lines.push(`  objective: ${fmtObject(q.objective).replace(/\n\s*/g, ' ')},`);
  lines.push(`  wanderer: '${q.wanderer}',`);
  if (q.triggers?.length) {
    lines.push(`  triggers: [\n${q.triggers.map((tr) => `    ${fmtObject(tr).replace(/\n\s*/g, ' ')},`).join('\n')}\n  ],`);
  }
  if (q.roomShapes) {
    lines.push(`  roomShapes: ${fmtObject(q.roomShapes)},`);
  }
  if (q.sidequests?.length) {
    lines.push(`  sidequests: [\n${q.sidequests.map((sq) => `    ${fmtObject(sq).replace(/\n\s*/g, ' ')},`).join('\n')}\n  ],`);
  }
  lines.push(`  reward: ${q.reward},`);
  lines.push('};');
  return lines.join('\n') + '\n';
}

export function exportI18nSnippets(chapter: ScenarioChapter): { en: string; fr: string } {
  const id = chapter.quest.id;
  const { i18n } = chapter;
  const enLines: string[] = [
    `  'quest.${id}.title': ${str(i18n.title.en)},`,
    `  'quest.${id}.brief': ${str(i18n.brief.en)},`,
    `  'quest.${id}.goal': ${str(i18n.goal.en)},`,
  ];
  const frLines: string[] = [
    `  'quest.${id}.title': ${str(i18n.title.fr)},`,
    `  'quest.${id}.brief': ${str(i18n.brief.fr)},`,
    `  'quest.${id}.goal': ${str(i18n.goal.fr)},`,
  ];
  for (const [k, v] of Object.entries(i18n.bosses)) {
    enLines.push(`  '${k}': ${str(v.en)},`);
    frLines.push(`  '${k}': ${str(v.fr)},`);
  }
  for (const [k, v] of Object.entries(i18n.relics)) {
    enLines.push(`  'relic.${k}': ${str(v.en)},`);
    frLines.push(`  'relic.${k}': ${str(v.fr)},`);
  }
  for (const [k, v] of Object.entries(i18n.messages)) {
    enLines.push(`  '${k}': ${str(v.en)},`);
    frLines.push(`  '${k}': ${str(v.fr)},`);
  }
  return {
    en: `// src/i18n/en.ts entries for ${id}\n${enLines.join('\n')}\n`,
    fr: `// src/i18n/fr.ts entries for ${id}\n${frLines.join('\n')}\n`,
  };
}

const MON_GLYPH: Record<MonsterType, string> = {
  goblin: 'g', orc: 'o', skeleton: 's', ghoul: 'u', hound: 'h', cultist: 'c', revenant: 'R', sentinel: 'S', hollow_king: 'K',
  weaver: 'w', wraith: 'W', hulk: 'H', goblin_hexer: 'x', orc_crusher: 'O', bone_archer: 'a', bone_knight: 'k', hound_alpha: 'A',
};
const GROUND_GLYPH: Record<Terrain, string> = { water: '~', rubble: ':', chasm: '_', embers: '*', dark: '░', bridge: '=' };
const PIECE_GLYPH: Record<PieceType, string> = { barrel: 'b', chandelier: '¤', lever: '/', statue: '&', bridge: '=', runestone: 'ᚱ', sconce: 'ı' };

export function exportAsciiOverview(q: QuestDef): string {
  const b = buildBoard(q);
  const grid: string[][] = q.map.map((r) => r.split('').map((c): string => (c === '#' || c === ' ' ? '█' : c === '.' ? '·' : ' ')));
  for (let r = 1; r < b.letters.length; r++) {
    const first = b.roomTiles[r][0];
    if (first !== undefined) grid[Math.floor(first / b.w)][first % b.w] = b.letters[r];
  }
  for (const t of q.terrain ?? []) {
    for (const [x, y] of furnitureTiles(t)) {
      if (grid[y]?.[x] !== undefined) grid[y][x] = GROUND_GLYPH[t.type];
    }
  }
  for (const p of q.pieces ?? []) {
    for (const [x, y] of p.type === 'bridge' ? (p.tiles ?? [[p.x, p.y]]) : [[p.x, p.y]]) {
      if (grid[y]?.[x] !== undefined) grid[y][x] = PIECE_GLYPH[p.type];
    }
  }
  for (const f of q.furniture) {
    for (const [x, y] of furnitureTiles(f)) {
      if (grid[y]?.[x] !== undefined) grid[y][x] = '▒';
    }
  }
  for (const t of q.traps) if (grid[t.y]?.[t.x] !== undefined) grid[t.y][t.x] = '^';
  for (const c of q.chests) if (grid[c.y]?.[c.x] !== undefined) grid[c.y][c.x] = c.relic ? '$' : '¢';
  for (const p of q.props ?? []) if (grid[p.y]?.[p.x] !== undefined) grid[p.y][p.x] = 'Ω';
  for (const m of q.monsters) if (grid[m.y]?.[m.x] !== undefined) grid[m.y][m.x] = m.boss ? '!' : MON_GLYPH[m.type];
  q.start.forEach(([x, y], i) => {
    if (grid[y]?.[x] !== undefined) grid[y][x] = String(i + 1);
  });
  if (q.exit && grid[q.exit[1]]?.[q.exit[0]] !== undefined) grid[q.exit[1]][q.exit[0]] = '>';
  if (q.companion && grid[q.companion.y]?.[q.companion.x] !== undefined) grid[q.companion.y][q.companion.x] = '@';

  const arrow = ['↑', '→', '↓', '←'];
  const doors = q.doors.map(
    (d, i) => `${i + 1}:${d.x},${d.y}${arrow[DIR_OF[d.d]]}${d.secret ? 's' : ''}${d.portcullis ? 'p' : ''}${d.lock ? `[${d.lock}]` : ''}${d.rune ? 'R' : ''}`
  );
  const out: string[] = [];
  out.push(`== ${q.id} (${b.w}x${b.h}) order ${q.order}, ${q.biome}, objective ${JSON.stringify(q.objective)}, reward ${q.reward}`);
  out.push('   ' + Array.from({ length: b.w }, (_, x) => x % 10).join(''));
  grid.forEach((row, y) => out.push(String(y).padStart(2) + ' ' + row.join('')));
  out.push('doors: ' + (doors.length ? doors.join('  ') : '(none)'));
  out.push(`${q.monsters.length} monsters, ${q.chests.length} chests, ${q.furniture.length} furniture, ${q.traps.length} traps, wanderer ${q.wanderer}`);
  const errs = validateQuest(q);
  out.push(errs.length ? 'PROBLEMS:\n  ' + errs.join('\n  ') : 'valid');
  return out.join('\n');
}

export function serializeScenario(pack: ScenarioPack): string {
  return JSON.stringify(pack, null, 2);
}

function emptyI18nForQuest(q: QuestDef): QuestLocalization {
  return {
    title: { en: q.id, fr: q.id },
    brief: { en: '', fr: '' },
    goal: { en: '', fr: '' },
    bosses: {},
    relics: {},
    messages: {},
  };
}

export function parseScenario(rawJson: string): { pack?: ScenarioPack; error?: string } {
  let data: unknown;
  try {
    data = JSON.parse(rawJson);
  } catch (err) {
    return { error: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: 'JSON root must be an object.' };
  }
  const obj = data as Record<string, unknown>;

  // Full ScenarioPack
  if (obj.version === 1 && Array.isArray(obj.chapters) && obj.chapters.length > 0) {
    const chapters: ScenarioChapter[] = [];
    for (let i = 0; i < obj.chapters.length; i++) {
      const ch = obj.chapters[i] as Record<string, unknown>;
      if (!ch?.quest || !isQuestLike(ch.quest)) {
        return { error: `Chapter ${i + 1} is missing a valid quest object.` };
      }
      const q = structuredClone(ch.quest) as unknown as QuestDef;
      const i18n = normalizeI18n(ch.i18n, q);
      chapters.push({ quest: q, i18n, notes: typeof ch.notes === 'string' ? ch.notes : '' });
    }
    const pack: ScenarioPack = {
      version: 1,
      id: typeof obj.id === 'string' && obj.id ? obj.id : 'imported_scenario',
      title: normalizeLocale(obj.title, 'Imported Scenario'),
      author: typeof obj.author === 'string' ? obj.author : '',
      description: normalizeLocale(obj.description, ''),
      partyPreset:
        obj.partyPreset === 'fresh' || obj.partyPreset === 'mid' || obj.partyPreset === 'veteran' || obj.partyPreset === 'chapter'
          ? obj.partyPreset
          : 'chapter',
      chapters,
      updatedAt: Date.now(),
    };
    return { pack };
  }

  // Standalone QuestDef JSON
  if (isQuestLike(obj)) {
    const q = structuredClone(obj) as unknown as QuestDef;
    const pack: ScenarioPack = {
      version: 1,
      id: `${q.id}_pack`,
      title: { en: q.id, fr: q.id },
      author: '',
      description: { en: '', fr: '' },
      partyPreset: 'chapter',
      chapters: [{ quest: q, i18n: emptyI18nForQuest(q), notes: '' }],
      updatedAt: Date.now(),
    };
    return { pack };
  }

  return { error: 'Unrecognized JSON format. Expected a ScenarioPack (v1) or a QuestDef.' };
}

function isQuestLike(v: unknown): v is Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    Array.isArray(o.map) &&
    typeof o.biome === 'string' &&
    Array.isArray(o.start) &&
    Array.isArray(o.doors) &&
    Array.isArray(o.monsters) &&
    Array.isArray(o.chests) &&
    Array.isArray(o.furniture) &&
    Array.isArray(o.traps)
  );
}

function normalizeLocale(v: unknown, fallback: string): LocaleText {
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return {
      en: typeof o.en === 'string' ? o.en : fallback,
      fr: typeof o.fr === 'string' ? o.fr : fallback,
    };
  }
  return { en: fallback, fr: fallback };
}

function normalizeI18n(v: unknown, q: QuestDef): QuestLocalization {
  if (!v || typeof v !== 'object') return emptyI18nForQuest(q);
  const o = v as Record<string, unknown>;
  const mapRecord = (r: unknown): Record<string, LocaleText> => {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return {};
    const out: Record<string, LocaleText> = {};
    for (const [k, val] of Object.entries(r as Record<string, unknown>)) {
      out[k] = normalizeLocale(val, '');
    }
    return out;
  };
  return {
    title: normalizeLocale(o.title, q.id),
    brief: normalizeLocale(o.brief, ''),
    goal: normalizeLocale(o.goal, ''),
    bosses: mapRecord(o.bosses),
    relics: mapRecord(o.relics),
    messages: mapRecord(o.messages),
  };
}

function lookup(table: Record<string, string>, key: string): string {
  return table[key] ?? '';
}

export function importCampaignQuest(id: string): ScenarioChapter | null {
  const found = QUESTS.find((q) => q.id === id);
  if (!found) return null;
  const quest = structuredClone(found);
  const enTable = en as unknown as Record<string, string>;
  const frTable = fr as unknown as Record<string, string>;

  const bosses: Record<string, LocaleText> = {};
  for (const m of quest.monsters) {
    if (m.name) bosses[m.name] = { en: lookup(enTable, m.name), fr: lookup(frTable, m.name) };
  }
  const relics: Record<string, LocaleText> = {};
  if (quest.objective.kind === 'retrieve') {
    const rk = `relic.${quest.objective.relic}`;
    relics[quest.objective.relic] = { en: lookup(enTable, rk), fr: lookup(frTable, rk) };
  }
  const messages: Record<string, LocaleText> = {};
  for (const tr of quest.triggers ?? []) {
    if (tr.message) messages[tr.message] = { en: lookup(enTable, tr.message), fr: lookup(frTable, tr.message) };
  }

  return {
    quest,
    i18n: {
      title: { en: lookup(enTable, `quest.${id}.title`), fr: lookup(frTable, `quest.${id}.title`) },
      brief: { en: lookup(enTable, `quest.${id}.brief`), fr: lookup(frTable, `quest.${id}.brief`) },
      goal: { en: lookup(enTable, `quest.${id}.goal`), fr: lookup(frTable, `quest.${id}.goal`) },
      bosses,
      relics,
      messages,
    },
    notes: `Imported from campaign quest "${id}".`,
  };
}

export function importGeneratedDelve(spec: DelveSpec): ScenarioChapter {
  const quest = structuredClone(generateFloor(spec, validateQuest));
  return {
    quest,
    i18n: {
      title: {
        en: `Deep Vaults (${spec.size} · seed ${spec.seed})`,
        fr: `Caveaux Profonds (${spec.size} · graine ${spec.seed})`,
      },
      brief: {
        en: 'Generated procedurally from the Deep Vaults layout engine.',
        fr: 'Généré de manière procédurale par le moteur des Caveaux Profonds.',
      },
      goal: {
        en: quest.exit ? 'Find the stair down.' : 'Slay the Deep Warden.',
        fr: quest.exit ? 'Trouvez l’escalier vers le bas.' : 'Terrassez le Gardien des Profondeurs.',
      },
      bosses: {},
      relics: {},
      messages: {},
    },
    notes: `Generated from ${quest.id}.`,
  };
}
