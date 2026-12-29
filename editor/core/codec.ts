// Import/export codecs: TS quest codegen, EN/FR i18n snippets, ASCII overview, JSON scenario packs, campaign & delve import.

import { generateFloor } from '../../src/content/delve/generate';
import type { DelveSpec } from '../../src/content/delve/spec';
import { questDepth } from '../../src/content/depth';
import { CHAPTERS } from '../../src/content/quests';
import { WORLD_QUESTS } from '../../src/content/world/quests';
import { regionOfQuest } from '../../src/content/world/regions';
import { buildBoard, DIR_OF, furnitureTiles, type Board } from '../../src/engine/board';
import { isStoryFoe } from '../../src/engine/casting';
import type { MonsterType, PieceType, QuestDef, SceneryKind, Terrain } from '../../src/engine/types';
import { TOOL_TYPES, type ToolType } from '../../src/engine/types';
import { validateQuest } from '../../src/engine/validate';
import { chapterTexts } from '../../src/scenario/chapterTexts';
import { gameText } from './gameText';
import { LAND_LABELS } from './lands';
import { conditionText } from './places';
import { applyDraft, BLANK, ownDraft, withoutUnmet } from './talks';
import type { LocaleText, ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';

type Texts = Record<string, LocaleText>;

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
  decor: (q) => (q.decor?.length ? rows(q.decor) : undefined),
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
const GROUND_GLYPH: Record<Terrain, string> = { water: '~', rubble: ':', chasm: '_', embers: '*', dark: '░', bridge: '=', mud: '≈', ice: '◇', brambles: '×', web: '※', bones: '÷', acid: '°', grass: '"', oil: '•' };
/** The tools: a circled letter each, in their order. */
const toolGlyphs = Object.fromEntries(TOOL_TYPES.map((k, i) => [k, String.fromCodePoint(0x24d0 + i)])) as Record<ToolType, string>;
const PIECE_GLYPH: Record<PieceType, string> = { barrel: 'b', chandelier: '¤', lever: '/', statue: '&', bridge: '=', runestone: 'ᚱ', sconce: 'ı', ...toolGlyphs };
const SCENERY_GLYPH: Record<SceneryKind, string> = {
  cottage: '⌂', inn: '⌂', chapel: '⌂', smithy: '⌂', menhir: '▲', tent: '△', kiln: '◠', beacon: '◬', cart: '⊞', cairn: '∴',
  stilthouse: '⌂', lighthouse: '◬', hull: '◡', netrack: '#', claybrick: '⌂', awning: '△', obelisk: '▲', mirror: '◯', longhouse: '⌂', icehut: '◠', bonegate: '∩', frozenship: '◡', roothouse: '⌂', treehouse: '⌂', giantcap: '♠', idol: '▲',
};

/** The board drawn over the map's letters, one layer after the other: the last one on a tile is seen. */
function drawMap(q: QuestDef, b: Board): string[][] {
  const grid = q.map.map((r) => r.split('').map((c): string => (c === '#' || c === ' ' ? '█' : c === '.' ? '·' : c === ',' ? ',' : ' ')));
  const put = (glyph: string, ...tiles: ReadonlyArray<readonly [number, number]>) => {
    for (const [x, y] of tiles) if (grid[y]?.[x] !== undefined) grid[y][x] = glyph;
  };
  for (let r = 1; r < b.letters.length; r++) {
    const first = b.roomTiles[r][0];
    if (first !== undefined) put(b.letters[r], [first % b.w, Math.floor(first / b.w)]);
  }
  for (const t of q.terrain ?? []) put(GROUND_GLYPH[t.type], ...furnitureTiles(t));
  for (const s of q.scenery ?? []) put(SCENERY_GLYPH[s.kind], ...furnitureTiles(s));
  for (const p of q.pieces ?? []) put(PIECE_GLYPH[p.type], ...((p.type === 'bridge' && p.tiles) || [[p.x, p.y] as const]));
  for (const f of q.furniture) put('▒', ...furnitureTiles(f));
  for (const t of q.traps) put('^', [t.x, t.y]);
  for (const k of q.keys ?? []) put('k', [k.x, k.y]);
  for (const c of q.chests) put(c.relic ? '$' : '¢', [c.x, c.y]);
  for (const t of q.traders ?? []) put('T', [t.x, t.y]);
  for (const f of q.folk ?? []) put('V', [f.x, f.y]);
  for (const p of q.props ?? []) put(p.type === 'ward_altar' ? 'A' : 'Ω', [p.x, p.y]);
  for (const m of q.monsters) put(m.boss ? '!' : (MON_GLYPH[m.type] ?? 'm'), [m.x, m.y]);
  q.start.forEach((at, i) => put(String(i + 1), at));
  if (q.exit) put('>', q.exit);
  if (q.companion) put('@', [q.companion.x, q.companion.y]);
  return grid;
}

function problems(q: QuestDef): string {
  // the engine's check starts from the first start tile
  if (q.start.length === 0) return 'PROBLEMS:\n  a quest needs 4 start tiles';
  try {
    const errs = validateQuest(q);
    return errs.length ? 'PROBLEMS:\n  ' + errs.join('\n  ') : 'valid';
  } catch (err) {
    return 'PROBLEMS:\n  ' + (err instanceof Error ? err.message : String(err));
  }
}

export function exportAsciiOverview(q: QuestDef): string {
  if (!q.map.length || !q.map[0]?.length) {
    return `== ${q.id} (0x0) empty map\nPROBLEMS:\n  Map is empty`;
  }
  const b = buildBoard(q);
  const arrow = ['↑', '→', '↓', '←'];
  const doors = q.doors.map(
    (d, i) =>
      `${i + 1}:${d.x},${d.y}${arrow[DIR_OF[d.d]]}${d.secret ? 's' : ''}${d.illusory ? 'i' : ''}${d.portcullis ? 'p' : ''}${d.stuck ? 'x' : ''}${d.lock ? `[${d.lock}]` : ''}${d.rune ? 'R' : ''}`
  );
  const keysList = (q.keys ?? []).map((k) => `${k.key}@${k.x},${k.y}`);
  const out: string[] = [];
  out.push(`== ${q.id} (${b.w}x${b.h}) order ${q.order}, ${q.biome}, objective ${JSON.stringify(q.objective)}, reward ${q.reward}`);
  out.push('   ' + Array.from({ length: b.w }, (_, x) => x % 10).join(''));
  drawMap(q, b).forEach((row, y) => out.push(String(y).padStart(2) + ' ' + row.join('')));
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
  out.push(problems(q));
  return out.join('\n');
}

export function serializeScenario(pack: ScenarioPack): string {
  return JSON.stringify(pack, null, 2);
}

/** The game's words for a key; blank where it has none. */
const words = (key: string): LocaleText => gameText(key) ?? { ...BLANK };

/** The words of what a quest names: bosses, relics, trigger messages, captives, champions. */
function namedTexts(quest: QuestDef) {
  const texts = { bosses: {} as Texts, relics: {} as Texts, messages: {} as Texts, captives: {} as Texts, champions: {} as Texts };
  for (const { name } of quest.monsters) if (name) texts.bosses[name] = words(name);
  const relics = [quest.objective.kind === 'retrieve' ? quest.objective.relic : undefined, ...quest.chests.map((c) => c.relic)];
  for (const relic of relics) if (relic) texts.relics[relic] = words(`relic.${relic}`);
  for (const { message } of quest.triggers ?? [])
    // in the quest's own words when it has some (i18n `messageKey`)
    if (message) texts.messages[message] = gameText(`${message}.${quest.id}`) ?? words(message);
  for (const { kind, captive, target } of quest.sidequests ?? []) {
    if (captive) texts.captives[captive] = words(`captive.${captive}`);
    if (kind === 'champion' && target) texts.champions[target] = words(`champion.${target}`);
  }
  return texts;
}

/** A chapter of a land's campaign, or a place of a land (`vale.<place>`): one of those comes as a scenario of its own, under an id that is no place's. */
export function importCampaignQuest(id: string): ScenarioChapter | null {
  const found = CHAPTERS.get(id) ?? WORLD_QUESTS.get(id);
  if (!found) return null;
  const { world, ...quest } = structuredClone(found);
  if (world) quest.id = id.replace('.', '_');
  const land = LAND_LABELS[regionOfQuest(world ? `${id}@1` : id)!.id];
  const line = gameText(`foe.${id}.line`);
  const spoken = gameText(`result.${id}.spoken`);

  const chapter: ScenarioChapter = {
    quest,
    i18n: {
      title: words(`quest.${id}.title`),
      brief: words(`quest.${id}.brief`),
      goal: words(`quest.${id}.goal`),
      ...namedTexts(quest),
      ...(line && { line }),
      ...(spoken && { spoken }),
    },
    notes: world ? `A place of ${land} (${id}). There its foes harden with the company, which a scenario’s own quest does not do.` : `Imported from campaign quest "${id}" (${land}).`,
  };
  // a land's people say what the land gives them: elsewhere they bring their words along, less what waits for its story
  return (quest.folk ?? []).reduce((c, f) => applyDraft(c, f.id, withoutUnmet(ownDraft(f.id), []), 'replace'), chapter);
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
        fr: quest.exit ? 'Trouve l’escalier vers le bas.' : 'Terrasse le Gardien des Profondeurs.',
      },
      ...namedTexts(quest),
    },
    notes: `Generated from ${quest.id}.`,
  };
}
