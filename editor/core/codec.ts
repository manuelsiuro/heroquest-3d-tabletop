// Import/export codecs: TS quest codegen, EN/FR i18n snippets, ASCII overview, JSON scenario packs, campaign & delve import.

import { generateFloor } from '../../src/content/delve/generate';
import type { DelveSpec } from '../../src/content/delve/spec';
import { questDepth } from '../../src/content/depth';
import { QUESTS } from '../../src/content/quests';
import { WORLD_QUESTS } from '../../src/content/world/quests';
import { buildBoard, DIR_OF, furnitureTiles } from '../../src/engine/board';
import { isStoryFoe } from '../../src/engine/casting';
import type { MonsterType, PieceType, QuestDef, SceneryKind, Terrain } from '../../src/engine/types';
import { validateQuest } from '../../src/engine/validate';
import { en } from '../../src/i18n/en';
import { fr } from '../../src/i18n/fr';
import { chapterTexts } from '../../src/scenario/chapterTexts';
import { conditionText } from './places';
import { applyDraft, valeDraft, withoutUnmet } from './talks';
import type { LocaleText, ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';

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

/** A list with one entry on each line. */
const rows = (list: readonly unknown[]): string => (list.length ? `[\n${list.map((v) => `    ${fmtValue(v)},`).join('\n')}\n  ]` : '[]');

/**
 * How each field of a quest is written, in the order of the file; undefined leaves it out. Every field of
 * QuestDef is here: a new one does not compile until it is.
 */
const FIELDS: Record<keyof QuestDef, (q: QuestDef) => string | undefined> = {
  id: (q) => tsStr(q.id),
  order: (q) => String(q.order),
  tutorial: (q) => (q.tutorial ? 'true' : undefined),
  world: (q) => (q.world ? 'true' : undefined),
  peaceful: (q) => (q.peaceful ? 'true' : undefined),
  map: (q) => rows(q.map),
  themes: (q) => fmtValue(q.themes),
  biome: (q) => tsStr(q.biome),
  start: (q) => fmtValue(q.start),
  exit: (q) => q.exit && fmtValue(q.exit),
  doors: (q) => rows(q.doors),
  monsters: (q) => rows(q.monsters),
  chests: (q) => rows(q.chests),
  furniture: (q) => rows(q.furniture),
  traps: (q) => rows(q.traps),
  props: (q) => (q.props?.length ? rows(q.props) : undefined),
  terrain: (q) => (q.terrain?.length ? rows(q.terrain) : undefined),
  pieces: (q) => (q.pieces?.length ? rows(q.pieces) : undefined),
  companion: (q) => q.companion && fmtValue(q.companion),
  keys: (q) => (q.keys?.length ? rows(q.keys) : undefined),
  folk: (q) => (q.folk?.length ? rows(q.folk) : undefined),
  talks: (q) => (Object.keys(q.talks ?? {}).length ? `{\n${Object.entries(q.talks!).map(([who, nodes]) => `    ${who}: [\n${nodes.map((n) => `      ${fmtValue(n)},\n`).join('')}    ],\n`).join('')}  }` : undefined),
  scenery: (q) => (q.scenery?.length ? rows(q.scenery) : undefined),
  objective: (q) => fmtValue(q.objective),
  wanderer: (q) => tsStr(q.wanderer),
  habitats: (q) => (q.habitats?.length ? fmtValue(q.habitats) : undefined),
  depth: (q) => (q.depth === undefined ? undefined : String(q.depth)),
  prize: (q) => q.prize && tsStr(q.prize),
  rune: (q) => q.rune && tsStr(q.rune),
  traders: (q) => (q.traders?.length ? fmtValue(q.traders) : undefined),
  triggers: (q) => (q.triggers?.length ? rows(q.triggers) : undefined),
  roomShapes: (q) => (Object.keys(q.roomShapes ?? {}).length ? fmtValue(q.roomShapes) : undefined),
  sidequests: (q) => (q.sidequests?.length ? rows(q.sidequests) : undefined),
  reward: (q) => String(q.reward),
};

export function exportQuestTs(chapter: ScenarioChapter): string {
  const q = chapter.quest;
  let constName = q.id.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'CUSTOM_QUEST';
  if (/^\d/.test(constName)) constName = `QUEST_${constName}`;
  const docText = `${chapter.i18n.title.en || q.id}: ${chapter.i18n.goal.en || ''}`.replace(/\*\//g, '*\\/');
  const body = Object.entries(FIELDS).flatMap(([key, write]) => {
    const value = write(q);
    return value === undefined ? [] : [`  ${key}: ${value},`];
  });
  return ["import { QuestDef } from '../../engine/types';", '', `/** ${docText} */`, `export const ${constName}: QuestDef = {`, ...body, '};'].join('\n') + '\n';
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
const SCENERY_GLYPH: Record<SceneryKind, string> = { cottage: '⌂', inn: '⌂', chapel: '⌂', smithy: '⌂', menhir: '▲', tent: '△', kiln: '◠', beacon: '◬', cart: '⊞', cairn: '∴' };

export function exportAsciiOverview(q: QuestDef): string {
  if (!q.map.length || !q.map[0]?.length) {
    return `== ${q.id} (0x0) empty map\nPROBLEMS:\n  Map is empty`;
  }
  const b = buildBoard(q);
  const grid: string[][] = q.map.map((r) => r.split('').map((c): string => (c === '#' || c === ' ' ? '█' : c === '.' ? '·' : c === ',' ? ',' : ' ')));
  for (let r = 1; r < b.letters.length; r++) {
    const first = b.roomTiles[r][0];
    if (first !== undefined) grid[Math.floor(first / b.w)][first % b.w] = b.letters[r];
  }
  for (const t of q.terrain ?? []) {
    for (const [x, y] of furnitureTiles(t)) {
      if (grid[y]?.[x] !== undefined) grid[y][x] = GROUND_GLYPH[t.type];
    }
  }
  for (const s of q.scenery ?? []) {
    for (const [x, y] of furnitureTiles(s)) {
      if (grid[y]?.[x] !== undefined) grid[y][x] = SCENERY_GLYPH[s.kind];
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
  for (const f of q.folk ?? []) if (grid[f.y]?.[f.x] !== undefined) grid[f.y][f.x] = 'V';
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
  if (q.peaceful) out.push('peaceful: no foes, no events; any hero leaving by the exit takes the company along');
  const bands = new Map<string, number>();
  for (const m of q.monsters) if (m.band) bands.set(m.band, (bands.get(m.band) ?? 0) + 1);
  if (bands.size) out.push('bands: ' + [...bands].map(([b, n]) => `${b} (${n})`).join('  '));
  if (q.folk?.length) out.push('villagers: ' + q.folk.map((f) => `${f.id}@${f.x},${f.y}${f.when ? ` ${conditionText(f.when)}` : ''}`).join('  '));
  if (q.scenery?.length) out.push('scenery: ' + q.scenery.map((s) => `${s.kind}@${s.x},${s.y}${(s.w ?? 1) * (s.h ?? 1) > 1 ? ` ${s.w ?? 1}x${s.h ?? 1}` : ''}`).join('  '));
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

export { parseScenario, parseScenarioObject } from '../../src/scenario/parseScenario';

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

/** A chapter of the campaign, or a place of the vale (`vale.<place>`): one of those comes as a scenario of its own, under an id that is no place's. */
export function importCampaignQuest(id: string): ScenarioChapter | null {
  const found = QUESTS.find((q) => q.id === id) ?? WORLD_QUESTS.get(id);
  if (!found) return null;
  const { world, ...quest } = structuredClone(found);
  if (world) quest.id = id.replace('.', '_');
  const enTable = en as unknown as Record<string, string>;
  const frTable = fr as unknown as Record<string, string>;
  const extracted = extractQuestI18n(quest, enTable, frTable);
  const said = (key: string) => (key in enTable ? { en: lookup(enTable, key), fr: lookup(frTable, key) } : undefined);
  const line = said(`foe.${id}.line`);
  const spoken = said(`result.${id}.spoken`);

  const chapter: ScenarioChapter = {
    quest,
    i18n: {
      title: { en: lookup(enTable, `quest.${id}.title`), fr: lookup(frTable, `quest.${id}.title`) },
      brief: { en: lookup(enTable, `quest.${id}.brief`), fr: lookup(frTable, `quest.${id}.brief`) },
      goal: { en: lookup(enTable, `quest.${id}.goal`), fr: lookup(frTable, `quest.${id}.goal`) },
      ...extracted,
      ...(line && { line }),
      ...(spoken && { spoken }),
    },
    notes: world ? `A place of Harrow Vale (${id}). There its foes harden with the company, which a scenario’s own quest does not do.` : `Imported from campaign quest "${id}".`,
  };
  // the vale's people say what the vale gives them: elsewhere they bring their words along, less what waits for its story
  return (quest.folk ?? []).reduce((c, f) => applyDraft(c, f.id, withoutUnmet(valeDraft(f.id), []), 'replace'), chapter);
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
