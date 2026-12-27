// Import/export codecs: TS quest codegen, EN/FR i18n snippets, ASCII overview, JSON scenario packs, campaign & delve import.

import { generateFloor } from '../../src/content/delve/generate';
import type { DelveSpec } from '../../src/content/delve/spec';
import { questDepth } from '../../src/content/depth';
import { QUESTS } from '../../src/content/quests';
import { buildBoard, DIR_OF, furnitureTiles } from '../../src/engine/board';
import { isStoryFoe } from '../../src/engine/casting';
import type { MonsterType, PieceType, QuestDef, Terrain } from '../../src/engine/types';
import { validateQuest } from '../../src/engine/validate';
import { en } from '../../src/i18n/en';
import { fr } from '../../src/i18n/fr';
import { chapterTexts } from './chapterTexts';
import type { LocaleText, ScenarioChapter, ScenarioPack } from './types';

const IDENT_RE = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/;

function tsStr(v: string): string {
  return (
    "'" +
    v
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029') +
    "'"
  );
}

function fmtValue(val: unknown): string {
  if (val === null) return 'null';
  if (val === undefined) return 'undefined';
  if (typeof val === 'string') return tsStr(val);
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    return `[${val.map((item) => fmtValue(item)).join(', ')}]`;
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>).filter(([, v]) => v !== undefined);
    if (!entries.length) return '{}';
    const pairs = entries.map(([k, v]) => `${IDENT_RE.test(k) ? k : tsStr(k)}: ${fmtValue(v)}`);
    return `{ ${pairs.join(', ')} }`;
  }
  return String(val);
}

export function exportQuestTs(chapter: ScenarioChapter): string {
  const q = chapter.quest;
  let constName = q.id.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'CUSTOM_QUEST';
  if (/^\d/.test(constName)) constName = `QUEST_${constName}`;
  const docText = `${chapter.i18n.title.en || q.id}: ${chapter.i18n.goal.en || ''}`.replace(/\*\//g, '*\\/');
  const lines: string[] = [];
  lines.push("import { QuestDef } from '../../engine/types';");
  lines.push('');
  lines.push(`/** ${docText} */`);
  lines.push(`export const ${constName}: QuestDef = {`);
  lines.push(`  id: ${tsStr(q.id)},`);
  lines.push(`  order: ${q.order},`);
  if (q.tutorial) lines.push('  tutorial: true,');
  lines.push('  map: [');
  for (const row of q.map) lines.push(`    ${tsStr(row)},`);
  lines.push('  ],');
  lines.push(`  themes: ${fmtValue(q.themes)},`);
  lines.push(`  biome: ${tsStr(q.biome)},`);
  lines.push(`  start: [${q.start.map(([x, y]) => `[${x}, ${y}]`).join(', ')}],`);
  if (q.exit) lines.push(`  exit: [${q.exit[0]}, ${q.exit[1]}],`);
  lines.push(`  doors: [${q.doors.length ? '\n' + q.doors.map((d) => `    ${fmtValue(d)},`).join('\n') + '\n  ' : ''}],`);
  lines.push(
    `  monsters: [${q.monsters.length ? '\n' + q.monsters.map((m) => `    ${fmtValue(m)},`).join('\n') + '\n  ' : ''}],`
  );
  lines.push(`  chests: [${q.chests.length ? '\n' + q.chests.map((c) => `    ${fmtValue(c)},`).join('\n') + '\n  ' : ''}],`);
  lines.push(
    `  furniture: [${q.furniture.length ? '\n' + q.furniture.map((f) => `    ${fmtValue(f)},`).join('\n') + '\n  ' : ''}],`
  );
  lines.push(`  traps: [${q.traps.length ? '\n' + q.traps.map((t) => `    ${fmtValue(t)},`).join('\n') + '\n  ' : ''}],`);
  if (q.props?.length) {
    lines.push(`  props: [\n${q.props.map((p) => `    ${fmtValue(p)},`).join('\n')}\n  ],`);
  }
  if (q.terrain?.length) {
    lines.push(`  terrain: [\n${q.terrain.map((t) => `    ${fmtValue(t)},`).join('\n')}\n  ],`);
  }
  if (q.pieces?.length) {
    lines.push(`  pieces: [\n${q.pieces.map((p) => `    ${fmtValue(p)},`).join('\n')}\n  ],`);
  }
  if (q.companion) lines.push(`  companion: { x: ${q.companion.x}, y: ${q.companion.y} },`);
  if (q.keys?.length) {
    lines.push(`  keys: [\n${q.keys.map((k) => `    ${fmtValue(k)},`).join('\n')}\n  ],`);
  }
  lines.push(`  objective: ${fmtValue(q.objective)},`);
  lines.push(`  wanderer: ${tsStr(q.wanderer)},`);
  if (q.habitats?.length) lines.push(`  habitats: ${fmtValue(q.habitats)},`);
  if (q.depth !== undefined) lines.push(`  depth: ${q.depth},`);
  if (q.prize) lines.push(`  prize: ${tsStr(q.prize)},`);
  if (q.rune) lines.push(`  rune: ${tsStr(q.rune)},`);
  if (q.traders?.length) lines.push(`  traders: ${fmtValue(q.traders)},`);
  if (q.triggers?.length) {
    lines.push(`  triggers: [\n${q.triggers.map((tr) => `    ${fmtValue(tr)},`).join('\n')}\n  ],`);
  }
  if (q.roomShapes && Object.keys(q.roomShapes).length > 0) {
    lines.push(`  roomShapes: ${fmtValue(q.roomShapes)},`);
  }
  if (q.sidequests?.length) {
    lines.push(`  sidequests: [\n${q.sidequests.map((sq) => `    ${fmtValue(sq)},`).join('\n')}\n  ],`);
  }
  if (q.talks) {
    lines.push('  talks: {');
    for (const [folk, nodes] of Object.entries(q.talks)) lines.push(`    ${folk}: [`, ...nodes.map((n) => `      ${fmtValue(n)},`), '    ],');
    lines.push('  },');
  }
  lines.push(`  reward: ${q.reward},`);
  lines.push('};');
  return lines.join('\n') + '\n';
}

/** The rows of `en.ts` and `fr.ts`. Keys and texts come from the author: both are escaped. */
export function exportI18nSnippets(chapter: ScenarioChapter): { en: string; fr: string } {
  const { id } = chapter.quest;
  const rows = chapterTexts(chapter);
  const file = (lang: 'en' | 'fr') => `// src/i18n/${lang}.ts entries for ${id}\n${rows.map(([k, v]) => `  ${tsStr(k)}: ${JSON.stringify(v[lang])},\n`).join('')}`;
  return { en: file('en'), fr: file('fr') };
}

const MON_GLYPH: Partial<Record<MonsterType, string>> = {
  goblin: 'g', orc: 'o', skeleton: 's', ghoul: 'u', hound: 'h', cultist: 'c', revenant: 'R', sentinel: 'S', hollow_king: 'K',
  weaver: 'w', wraith: 'W', hulk: 'H', goblin_hexer: 'x', orc_crusher: 'O', bone_archer: 'a', bone_knight: 'k', hound_alpha: 'A',
};
const GROUND_GLYPH: Record<Terrain, string> = { water: '~', rubble: ':', chasm: '_', embers: '*', dark: '░', bridge: '=' };
const PIECE_GLYPH: Record<PieceType, string> = { barrel: 'b', chandelier: '¤', lever: '/', statue: '&', bridge: '=', runestone: 'ᚱ', sconce: 'ı' };

export function exportAsciiOverview(q: QuestDef): string {
  if (!q.map.length || !q.map[0]?.length) {
    return `== ${q.id} (0x0) empty map\nPROBLEMS:\n  Map is empty`;
  }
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
  for (const k of q.keys ?? []) if (grid[k.y]?.[k.x] !== undefined) grid[k.y][k.x] = 'k';
  for (const c of q.chests) if (grid[c.y]?.[c.x] !== undefined) grid[c.y][c.x] = c.relic ? '$' : '¢';
  for (const t of q.traders ?? []) if (grid[t.y]?.[t.x] !== undefined) grid[t.y][t.x] = 'T';
  for (const p of q.props ?? []) if (grid[p.y]?.[p.x] !== undefined) grid[p.y][p.x] = p.type === 'ward_altar' ? 'A' : 'Ω';
  for (const m of q.monsters) if (grid[m.y]?.[m.x] !== undefined) grid[m.y][m.x] = m.boss ? '!' : (MON_GLYPH[m.type] ?? 'm');
  q.start.forEach(([x, y], i) => {
    if (grid[y]?.[x] !== undefined) grid[y][x] = String(i + 1);
  });
  if (q.exit && grid[q.exit[1]]?.[q.exit[0]] !== undefined) grid[q.exit[1]][q.exit[0]] = '>';
  if (q.companion && grid[q.companion.y]?.[q.companion.x] !== undefined) grid[q.companion.y][q.companion.x] = '@';

  const arrow = ['↑', '→', '↓', '←'];
  const doors = q.doors.map(
    (d, i) =>
      `${i + 1}:${d.x},${d.y}${arrow[DIR_OF[d.d]]}${d.secret ? 's' : ''}${d.illusory ? 'i' : ''}${d.portcullis ? 'p' : ''}${d.stuck ? 'x' : ''}${d.lock ? `[${d.lock}]` : ''}${d.rune ? 'R' : ''}`
  );
  const keysList = (q.keys ?? []).map((k) => `${k.key}@${k.x},${k.y}`);
  const out: string[] = [];
  out.push(`== ${q.id} (${b.w}x${b.h}) order ${q.order}, ${q.biome}, objective ${JSON.stringify(q.objective)}, reward ${q.reward}`);
  out.push('   ' + Array.from({ length: b.w }, (_, x) => x % 10).join(''));
  grid.forEach((row, y) => out.push(String(y).padStart(2) + ' ' + row.join('')));
  out.push('doors: ' + (doors.length ? doors.join('  ') : '(none)'));
  if (keysList.length) out.push('keys: ' + keysList.join('  '));
  out.push(
    `${q.monsters.length} monsters, ${q.chests.length} chests, ${q.furniture.length} furniture, ${q.traps.length} traps, ${(q.keys ?? []).length} keys, wanderer ${q.wanderer}`
  );
  const story = q.monsters.filter(isStoryFoe).map((m) => `${m.type}@${m.x},${m.y}`);
  if (q.habitats?.length) {
    out.push(`habitats: ${q.habitats.join(', ')} (the other foes change every game)`);
    out.push('story foes: ' + (story.length ? story.join('  ') : '(none)'));
  }
  out.push(`depth ${questDepth(q)}${q.depth === undefined ? ' (from the order)' : ''}, prize ${q.prize ?? 'none'}`);
  const holds = q.chests.flatMap((c) => (c.finds?.length || c.bounty ? [`${c.finds?.join('+') ?? 'bounty'}@${c.x},${c.y}`] : []));
  if (holds.length) out.push('chest finds: ' + holds.join('  '));
  if (q.traders?.length) out.push('traders: ' + q.traders.map((t) => `${t.trader}@${t.x},${t.y}`).join('  '));
  if (q.start.length === 0) {
    out.push('PROBLEMS:\n  a quest needs 4 start tiles');
  } else {
    try {
      const errs = validateQuest(q);
      out.push(errs.length ? 'PROBLEMS:\n  ' + errs.join('\n  ') : 'valid');
    } catch (err) {
      out.push('PROBLEMS:\n  ' + (err instanceof Error ? err.message : String(err)));
    }
  }
  return out.join('\n');
}

export function serializeScenario(pack: ScenarioPack): string {
  return JSON.stringify(pack, null, 2);
}

export { parseScenario, parseScenarioObject } from './parseScenario';

function lookup(table: Record<string, string>, key: string): string {
  return table[key] ?? '';
}

function extractQuestI18n(quest: QuestDef, enTable: Record<string, string>, frTable: Record<string, string>) {
  const bosses: Record<string, LocaleText> = {};
  for (const m of quest.monsters) {
    if (m.name) bosses[m.name] = { en: lookup(enTable, m.name), fr: lookup(frTable, m.name) };
  }
  const relics: Record<string, LocaleText> = {};
  if (quest.objective.kind === 'retrieve') {
    const rk = `relic.${quest.objective.relic}`;
    relics[quest.objective.relic] = { en: lookup(enTable, rk), fr: lookup(frTable, rk) };
  }
  for (const c of quest.chests) {
    if (c.relic && !(c.relic in relics)) {
      const rk = `relic.${c.relic}`;
      relics[c.relic] = { en: lookup(enTable, rk), fr: lookup(frTable, rk) };
    }
  }
  const messages: Record<string, LocaleText> = {};
  for (const tr of quest.triggers ?? []) {
    if (!tr.message) continue;
    // in the quest's own words when it has some (i18n `messageKey`)
    const own = `${tr.message}.${quest.id}`;
    const mk = own in enTable ? own : tr.message;
    messages[tr.message] = { en: lookup(enTable, mk), fr: lookup(frTable, mk) };
  }
  const captives: Record<string, LocaleText> = {};
  const champions: Record<string, LocaleText> = {};
  for (const sq of quest.sidequests ?? []) {
    if (sq.captive) {
      const ck = `captive.${sq.captive}`;
      captives[sq.captive] = { en: lookup(enTable, ck), fr: lookup(frTable, ck) };
    }
    if (sq.kind === 'champion' && sq.target) {
      const chKey = `champion.${sq.target}`;
      champions[sq.target] = { en: lookup(enTable, chKey), fr: lookup(frTable, chKey) };
    }
  }
  return { bosses, relics, messages, captives, champions };
}

export function importCampaignQuest(id: string): ScenarioChapter | null {
  const found = QUESTS.find((q) => q.id === id);
  if (!found) return null;
  const quest = structuredClone(found);
  const enTable = en as unknown as Record<string, string>;
  const frTable = fr as unknown as Record<string, string>;
  const extracted = extractQuestI18n(quest, enTable, frTable);
  const said = (key: string) => (key in enTable ? { en: lookup(enTable, key), fr: lookup(frTable, key) } : undefined);
  const line = said(`foe.${id}.line`);
  const spoken = said(`result.${id}.spoken`);

  return {
    quest,
    i18n: {
      title: { en: lookup(enTable, `quest.${id}.title`), fr: lookup(frTable, `quest.${id}.title`) },
      brief: { en: lookup(enTable, `quest.${id}.brief`), fr: lookup(frTable, `quest.${id}.brief`) },
      goal: { en: lookup(enTable, `quest.${id}.goal`), fr: lookup(frTable, `quest.${id}.goal`) },
      ...extracted,
      ...(line && { line }),
      ...(spoken && { spoken }),
    },
    notes: `Imported from campaign quest "${id}".`,
  };
}

export function importGeneratedDelve(spec: DelveSpec): ScenarioChapter {
  const quest = structuredClone(generateFloor(spec, validateQuest));
  const enTable = en as unknown as Record<string, string>;
  const frTable = fr as unknown as Record<string, string>;
  const extracted = extractQuestI18n(quest, enTable, frTable);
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
        fr: quest.exit ? 'Trouve l’escalier vers le bas.' : 'Terrasse le Gardien des Profondeurs.',
      },
      ...extracted,
    },
    notes: `Generated from ${quest.id}.`,
  };
}
