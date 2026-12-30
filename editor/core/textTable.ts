// Every text of a scenario as the rows of one table, in English and French, and the same as a CSV file
// for a translator. The rows are the texts there are and those the chapters ask for; a text nothing
// asks for is said to be unused.

import { FOLK_IDS } from '../../src/content/world/folk';
import type { QuestDef } from '../../src/engine/types';
import { bossLines, isBlank, talkKeys } from '../../src/scenario/chapterTexts';
import { gameText } from './gameText';
import { BLANK, setTalkText } from './talks';
import type { LocaleText, QuestLocalization, ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';
import { frenchFixed, hasFrenchTypographyIssue } from './french';

export const TEXT_KINDS = ['pack', 'chapter', 'boss', 'relic', 'message', 'captive', 'champion', 'talk', 'name'] as const;
export type TextKind = (typeof TEXT_KINDS)[number];

export interface TextRow {
  /** Its place in the pack, or null: a text of the pack itself. */
  chapter: number | null;
  kind: TextKind;
  key: string;
  value: LocaleText;
  /** What the game shows when nothing is written here. */
  game?: LocaleText;
  /** It may stay empty: the boss's line, the words of victory, an answer the game has words for. */
  optional?: boolean;
  unused?: boolean;
}

export const rowId = (r: Pick<TextRow, 'chapter' | 'kind' | 'key'>) => `${r.chapter ?? '-'}|${r.kind}|${r.key}`;
/** Still to be written in one language or both (one language only: also when it may stay empty). */
export const lacks = (r: TextRow): boolean => !(r.value.en.trim() && r.value.fr.trim()) && !((r.optional || r.unused) && isBlank(r.value));

type RecordKind = 'boss' | 'relic' | 'message' | 'captive' | 'champion';
const RECORDS = { boss: 'bosses', relic: 'relics', message: 'messages', captive: 'captives', champion: 'champions' } as const satisfies Record<RecordKind, keyof QuestLocalization>;
const PREFIX: Record<RecordKind, string> = { boss: '', relic: 'relic.', message: '', captive: 'captive.', champion: 'champion.' };

const present = (list: Array<string | undefined>) => [...new Set(list.filter((x): x is string => Boolean(x)))];

/** The names and messages a quest refers to, by the record of the texts they belong in. */
export const usedKeys = (q: QuestDef): Record<RecordKind, string[]> => ({
  // (the game has common words for a second act, none for a lair)
  boss: present([...q.monsters.map((m) => m.name), ...q.monsters.map((m) => (m.name && m.lair ? bossLines(m.name).lair : undefined))]),
  relic: present([q.objective.kind === 'retrieve' ? q.objective.relic : undefined, ...q.chests.map((c) => c.relic), ...(q.sidequests ?? []).map((s) => s.relic)]),
  message: present((q.triggers ?? []).map((t) => t.message)),
  captive: present((q.sidequests ?? []).map((s) => s.captive)),
  // (a side quest's champion is a monster, named with the others)
  champion: [],
});

/** A text beside a used one that the game would also show: a boss's second wind, a message in this quest's words, a champion's name. */
const alsoUsed = (q: QuestDef, kind: RecordKind, key: string, used: string[]) =>
  (kind === 'champion' && q.monsters.some((m) => m.name === `champion.${key}`)) ||
  (kind === 'boss' && used.some((name) => bossLines(name).phase === key)) ||
  (kind === 'message' && key.endsWith(`.${q.id}`) && used.includes(key.slice(0, -q.id.length - 1)));

export const hasBoss = (q: QuestDef) => q.monsters.some((m) => m.boss);

function chapterRows(c: ScenarioChapter, chapter: number): TextRow[] {
  const { quest: q, i18n } = c;
  const row = (kind: TextKind, key: string, value: LocaleText | undefined, more: Partial<TextRow> = {}): TextRow => ({ chapter, kind, key, value: value ?? BLANK, ...more });
  const rows = [
    row('chapter', 'title', i18n.title),
    row('chapter', 'brief', i18n.brief),
    row('chapter', 'goal', i18n.goal),
    row('chapter', 'line', i18n.line, { optional: true, ...(!hasBoss(q) && !isBlank(i18n.line) && { unused: true }) }),
    row('chapter', 'spoken', i18n.spoken, { optional: true }),
  ];
  const used = usedKeys(q);
  for (const kind of Object.keys(RECORDS) as RecordKind[]) {
    const texts = i18n[RECORDS[kind]] ?? {};
    const game = (key: string) => gameText(PREFIX[kind] + key);
    for (const key of used[kind]) rows.push(row(kind, key, texts[key], { game: game(key) }));
    for (const [key, v] of Object.entries(texts)) if (!used[kind].includes(key)) rows.push(row(kind, key, v, alsoUsed(q, kind, key, used[kind]) ? {} : { unused: true }));
  }
  const talks = i18n.talks ?? {};
  const { said, answers } = talkKeys(q);
  const shared = new Set(answers.map(([, any]) => any));
  const wanted: Array<[string, Partial<TextRow>]> = said.map((k) => [k, {}]);
  for (const [own, any] of answers) {
    const words = [gameText(own), talks[any], gameText(any)].find((v) => !isBlank(v));
    wanted.push([own, words ? { game: words, optional: true } : {}]);
  }
  // each line, then its answers
  const place = new Map<string, number>();
  for (const folk of FOLK_IDS) for (const n of q.talks?.[folk] ?? []) for (const k of [`talk.${folk}.${n.id}`, ...n.replies.map((r) => `talk.${folk}.${n.id}.${r.id}`)]) if (!place.has(k)) place.set(k, place.size);
  wanted.sort(([a], [b]) => place.get(a)! - place.get(b)!);
  for (const [key, more] of wanted) rows.push(row('talk', key, talks[key], more));
  const names = present((q.folk ?? []).map((f) => f.name));
  for (const key of names) rows.push(row('name', key, talks[key], { game: gameText(key) }));
  for (const [key, v] of Object.entries(talks)) {
    if (place.has(key) || names.includes(key)) continue;
    const title = key.endsWith('.title') && names.includes(key.slice(0, -'.title'.length));
    rows.push(row(key.startsWith('talk.') ? 'talk' : 'name', key, v, title || shared.has(key) ? {} : { unused: true }));
  }
  return rows;
}

export function textRows(pack: ScenarioPack): TextRow[] {
  const row = (key: string, value: LocaleText): TextRow => ({ chapter: null, kind: 'pack', key, value, optional: key !== 'title' });
  return [
    row('title', pack.title),
    row('description', pack.description),
    ...(pack.campaign ? [row('prologue', pack.campaign.prologue), row('epilogue', pack.campaign.epilogue)] : []),
    ...pack.chapters.flatMap(chapterRows),
  ];
}

/** Writes one text; null takes an unused one away. */
export function setRowText(pack: ScenarioPack, r: Pick<TextRow, 'chapter' | 'kind' | 'key'>, v: LocaleText | null): ScenarioPack {
  const text = v ?? BLANK;
  if (r.chapter === null) {
    if (r.key === 'title' || r.key === 'description') return { ...pack, [r.key]: text };
    return pack.campaign ? { ...pack, campaign: { ...pack.campaign, [r.key]: text } } : pack;
  }
  return { ...pack, chapters: pack.chapters.map((c, i) => (i === r.chapter ? setChapterText(c, r.kind, r.key, v) : c)) };
}

function setChapterText(c: ScenarioChapter, kind: TextKind, key: string, v: LocaleText | null): ScenarioChapter {
  if (kind === 'talk' || kind === 'name') return setTalkText(c, key, v ?? BLANK);
  if (kind === 'chapter') {
    const { [key as 'line']: _, ...rest } = c.i18n;
    return { ...c, i18n: (key === 'line' || key === 'spoken') && isBlank(v ?? undefined) ? rest : { ...c.i18n, [key]: v ?? BLANK } };
  }
  const field = RECORDS[kind as RecordKind];
  const { [key]: _, ...others } = c.i18n[field] ?? {};
  // (in its place, not at the end: the row must not move under the author's hands)
  return { ...c, i18n: { ...c.i18n, [field]: v ? { ...c.i18n[field], [key]: v } : others } };
}

/** French apostrophes and spaces put right in every text; `count`: how many changed. */
export function fixAllFrench(pack: ScenarioPack): { pack: ScenarioPack; count: number } {
  const bad = textRows(pack).filter((r) => hasFrenchTypographyIssue(r.value.fr));
  return { pack: bad.reduce((p, r) => setRowText(p, r, frenchFixed(r.value)), pack), count: bad.length };
}

export function dropUnused(pack: ScenarioPack): { pack: ScenarioPack; count: number } {
  const bad = textRows(pack).filter((r) => r.unused);
  return { pack: bad.reduce((p, r) => setRowText(p, r, null), pack), count: bad.length };
}

// ---------------------------------------------------------------- CSV (RFC 4180)

const COLUMNS = ['chapter', 'kind', 'key', 'en', 'fr'] as const;
type Column = (typeof COLUMNS)[number];
const MAX_FILE = 4_000_000;
const MAX_CELL = 20_000;

/** A spreadsheet runs a cell that starts like a formula: an apostrophe before it makes it text, and is taken off again on the way back. */
const FORMULA = /^'*[=+\-@\t\r\n＝＋－＠]/;
const guarded = (s: string) => (FORMULA.test(s) ? `'${s}` : s);
const unguarded = (s: string) => (s.startsWith("'") && FORMULA.test(s) ? s.slice(1) : s);
const cell = (s: string) => {
  const safe = guarded(s);
  return /[",;\r\n\t]|^\s|\s$/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

/** The chapter of a row as the file names it: its place and its quest, so that both a person and the import know it. */
const chapterName = (pack: ScenarioPack, i: number | null) => (i === null ? '' : `${i + 1} ${pack.chapters[i].quest.id}`);

/** Opens with a byte order mark: without it a spreadsheet reads the French accents wrong. */
export const exportCsv = (pack: ScenarioPack): string =>
  `\ufeff${[COLUMNS as readonly string[], ...textRows(pack).map((r) => [chapterName(pack, r.chapter), r.kind, r.key, r.value.en, r.value.fr])].map((cells) => cells.map(cell).join(',')).join('\r\n')}\r\n`;

/** The cells of a CSV file, or the fault that stops its reading. */
export function parseCsv(text: string): { rows: Array<{ line: number; cells: string[] }> } | { error: string } {
  if (text.length > MAX_FILE) return { error: 'The file is too large to be a table of texts.' };
  const src = text.replace(/^\ufeff/, '');
  // a spreadsheet set to French writes “;” between the cells
  const head = src.slice(0, src.search(/[\r\n]|$/));
  const sep = [',', ';', '\t'].reduce((a, b) => (head.split(b).length > head.split(a).length ? b : a));
  const rows: Array<{ line: number; cells: string[] }> = [];
  let line = 1;
  let row = { line, cells: [] as string[] };
  let i = 0;
  const endRow = () => {
    if (row.cells.length > 1 || row.cells[0] !== '') rows.push(row);
  };
  while (i <= src.length) {
    let value = '';
    if (src[i] === '"') {
      const from = line;
      for (i++; ; i++) {
        if (i >= src.length) return { error: `Line ${from}: a quoted text is never closed.` };
        if (src[i] === '"') {
          if (src[i + 1] !== '"') break;
          i++;
        }
        if (src[i] === '\n' || (src[i] === '\r' && src[i + 1] !== '\n')) line++;
        value += src[i];
      }
      i++;
      if (i < src.length && src[i] !== sep && src[i] !== '\r' && src[i] !== '\n') return { error: `Line ${line}: there is something after a closing quote.` };
    } else {
      const from = i;
      while (i < src.length && src[i] !== sep && src[i] !== '\r' && src[i] !== '\n') i++;
      value = src.slice(from, i);
    }
    row.cells.push(value);
    if (src[i] === sep) {
      i++;
      continue;
    }
    endRow();
    if (i >= src.length) break;
    i += src[i] === '\r' && src[i + 1] === '\n' ? 2 : 1;
    line++;
    row = { line, cells: [] };
    if (i >= src.length) break;
  }
  return { rows };
}

export interface CsvImport {
  pack: ScenarioPack;
  /** Texts that differ from the pack's. */
  changed: number;
  /** Rows left out, and why. */
  notes: string[];
}

/** A translator's file read back. Only texts the pack has or asks for are taken; an empty cell leaves the text as it is. */
export function importCsv(pack: ScenarioPack, text: string): CsvImport | { error: string } {
  const read = parseCsv(text);
  if ('error' in read) return read;
  const [head, ...body] = read.rows;
  if (!head) return { error: 'The file is empty.' };
  const names = head.cells.map((c) => unguarded(c).trim().toLowerCase());
  const at = Object.fromEntries(COLUMNS.map((c) => [c, names.indexOf(c)])) as Record<Column, number>;
  const none = COLUMNS.filter((c) => c !== 'en' && c !== 'fr' && at[c] < 0);
  if (none.length) return { error: `The first line must name the columns ${COLUMNS.join(', ')}: ${none.join(', ')} missing.` };
  if (at.en < 0 && at.fr < 0) return { error: 'The file has neither an “en” nor a “fr” column.' };

  // by quest first: the chapters may have been put in another order since
  const chapterOf = (name: string): number | null | undefined => {
    if (!name) return null;
    const [, place, id] = /^(\d+) (.*)$/.exec(name) ?? [];
    const same = pack.chapters.flatMap((c, i) => (c.quest.id === (id ?? name) ? [i] : []));
    return same.includes(Number(place) - 1) ? Number(place) - 1 : same.length === 1 ? same[0] : undefined;
  };
  const rows = new Map(textRows(pack).map((r) => [rowId(r), r]));
  const done = new Set<string>();
  const notes: string[] = [];
  let next = pack;
  let changed = 0;
  for (const { line, cells } of body) {
    const get = (c: Column) => (at[c] < 0 ? '' : unguarded(cells[at[c]] ?? ''));
    const chapter = chapterOf(get('chapter').trim());
    const id = rowId({ chapter: chapter ?? null, kind: get('kind').trim() as TextKind, key: get('key').trim() });
    const row = chapter === undefined ? undefined : rows.get(id);
    const name = `Line ${line} (${[get('chapter'), get('key')].filter(Boolean).join(', ').slice(0, 60)})`;
    if (cells.length > head.cells.length) notes.push(`${name}: more cells than columns, left out.`);
    else if (!row) notes.push(`${name}: this scenario has no such text, left out.`);
    else if (done.has(id)) notes.push(`${name}: the text is there twice, the first is kept.`);
    else if (get('en').length > MAX_CELL || get('fr').length > MAX_CELL) notes.push(`${name}: the text is too long, left out.`);
    else {
      done.add(id);
      const read = (c: 'en' | 'fr') => get(c).replace(/\r\n?/g, '\n') || row.value[c];
      const value = { en: read('en'), fr: read('fr') };
      if (value.en === row.value.en && value.fr === row.value.fr) continue;
      next = setRowText(next, row, value);
      changed++;
    }
  }
  return { pack: next, changed, notes };
}
