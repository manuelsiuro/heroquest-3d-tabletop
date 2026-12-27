// What to look at before a campaign is given to others: a list of checks, each with where to go to mend it.

import { castReport, type CastReport } from './cast';
import { checkConditions } from './conditions';
import { mapSize } from './grid';
import { parseScenario } from '../../src/scenario/parseScenario';
import { packStats } from './stats';
import type { EditorIssue } from './types';
import type { LocaleText, QuestLocalization, ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';
import { computeReachability, diagnoseChapter } from './validate';
import type { QuestDef } from '../../src/engine/types';

export type CheckId = 'rules' | 'conditions' | 'texts' | 'reach' | 'balance' | 'phone' | 'size' | 'file';

export interface CheckItem {
  severity: 'error' | 'warning';
  message: string;
  /** The chapter it is about (none: the whole pack). */
  chapter?: number;
  /** What to show in it. */
  issue?: EditorIssue;
  /** About the campaign's settings, on the studio's board. */
  settings?: true;
}

export interface Check {
  id: CheckId;
  title: string;
  items: CheckItem[];
  /** Not run yet: what is missing. */
  pending?: string;
}

/** What a simulation says of a chapter: how often its first try is won, out of how many. */
export interface Measured {
  tries: number;
  winRate: number;
}

const LIMITS = {
  /** A side longer than this is slow to draw on a phone, and long to walk. */
  side: 96,
  floor: 2500,
  hard: 0.4,
  easy: 0.98,
  /** Fewer tries than this say nothing. */
  tries: 5,
};

/** `measured`: the last simulation, chapter by chapter (null: none was run on the pack as it is). */
export function preflight(p: ScenarioPack, measured: ReadonlyArray<Measured | undefined> | null): Check[] {
  const check = (id: CheckId, title: string, items: CheckItem[]): Check => ({ id, title, items });
  const each = (of: (c: ScenarioChapter, i: number) => CheckItem[]) => p.chapters.flatMap((c, i) => of(c, i).map((item) => ({ ...item, chapter: i })));
  // texts have their own check, which says every one that is missing
  const rules = each((c) => diagnoseChapter(c, p).filter((x) => x.severity === 'error' || x.source !== 'i18n').map((issue) => ({ severity: issue.severity, message: issue.message, issue })));
  const conditions = checkConditions(p);
  return [
    check('rules', 'The maps follow the rules', [...twins(p), ...rules]),
    check('conditions', 'Every chapter can be reached', each((_, i) => conditions[i].problems)),
    check('texts', 'Everything is written in both languages', [...packTexts(p), ...each((c) => missingTexts(c))]),
    check('reach', 'Everything on the maps can be reached', each((c) => outOfReach(c.quest))),
    {
      ...check('balance', 'The chapters are balanced', [...packStats(p).warnings.map((w): CheckItem => ({ severity: 'warning', ...w })), ...(measured ? each((c, i) => (c.quest.peaceful ? [] : balance(measured[i]))) : [])]),
      ...(!measured && { pending: 'Run a simulation of the campaign to know how often each chapter is won.' }),
    },
    check('phone', 'It runs on a phone', each((c) => figures(c.quest))),
    check('size', 'The maps have a playable size', each((c) => size(c.quest))),
    check('file', 'The game reads the file back whole', lostInFile(p)),
  ];
}

function twins(p: ScenarioPack): CheckItem[] {
  const ids = p.chapters.map((c) => c.quest.id);
  return ids.flatMap((id, i): CheckItem[] => (ids.indexOf(id) < i ? [{ severity: 'error', message: `The quest id “${id}” is already that of chapter ${ids.indexOf(id) + 1}: each chapter needs its own.`, chapter: i }] : []));
}

const LANGUAGES = [
  ['en', 'English'],
  ['fr', 'French'],
] as const;

/** `must`: a text is expected. Else both languages may be empty, but not only one. */
function missing(what: string, t: LocaleText | undefined, must: boolean): CheckItem[] {
  const gaps = LANGUAGES.filter(([k]) => !t?.[k].trim());
  if (!gaps.length || (!must && gaps.length === LANGUAGES.length)) return [];
  return [{ severity: 'warning', message: `${what}: no text in ${gaps.map(([, name]) => name).join(' and ')}.` }];
}

const packTexts = (p: ScenarioPack): CheckItem[] => [
  ...missing('The scenario’s title', p.title, true),
  ...missing('The scenario’s description', p.description, true),
  ...[...missing('The prologue', p.campaign?.prologue, false), ...missing('The epilogue', p.campaign?.epilogue, false)].map((x): CheckItem => ({ ...x, settings: true })),
];

/** The texts the quest asks for, and those begun in one language only. */
function missingTexts({ quest: q, i18n }: ScenarioChapter): CheckItem[] {
  const asked: Partial<Record<keyof QuestLocalization, Set<string>>> = {
    bosses: new Set(q.monsters.flatMap((m) => m.name ?? [])),
    relics: new Set([...(q.objective.kind === 'retrieve' ? [q.objective.relic] : []), ...q.chests.flatMap((c) => c.relic ?? [])]),
    messages: new Set((q.triggers ?? []).flatMap((t) => t.message ?? [])),
    captives: new Set((q.sidequests ?? []).flatMap((s) => s.captive ?? [])),
    talks: new Set([
      ...(q.folk ?? []).flatMap((f) => f.name ?? []),
      ...Object.entries(q.talks ?? {}).flatMap(([folk, nodes]) => nodes.map((n) => `talk.${folk}.${n.id}`)),
    ]),
  };
  const table = (kind: 'bosses' | 'relics' | 'messages' | 'captives' | 'champions' | 'talks') => {
    const need = asked[kind] ?? new Set<string>();
    const have = i18n[kind] ?? {};
    return [...new Set([...need, ...Object.keys(have)])].flatMap((k) => missing(`“${k}”`, Object.hasOwn(have, k) ? have[k] : undefined, need.has(k)));
  };
  return [
    ...missing('Its title', i18n.title, true),
    ...missing('Its briefing', i18n.brief, true),
    ...missing('Its goal', i18n.goal, true),
    ...missing('Its master’s line', i18n.line, false),
    ...missing('Its victory words', i18n.spoken, false),
    ...(['bosses', 'relics', 'messages', 'captives', 'champions', 'talks'] as const).flatMap(table),
  ];
}

const NEAR = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** Chests, foes, keys and the like that no hero can ever walk up to, whatever they open. */
function outOfReach(q: QuestDef): CheckItem[] {
  const map = computeReachability(q);
  if (!map) return [];
  const { w, h, allReach } = map;
  const near = (x: number, y: number) => NEAR.some(([dx, dy]) => x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && allReach[(y + dy) * w + x + dx] === 1);
  const look = <T extends { x: number; y: number }>(kind: 'chest' | 'monster' | 'key' | 'trader' | 'prop', list: readonly T[] | undefined, name: (t: T, i: number) => string) =>
    (list ?? []).flatMap((t, i): CheckItem[] =>
      near(t.x, t.y)
        ? []
        : [{ severity: 'warning', message: `${name(t, i)} at (${t.x}, ${t.y}) can never be reached.`, issue: { id: `r-${kind}-${i}`, severity: 'warning', source: 'design', message: '', tile: [t.x, t.y], selection: { kind, index: i } } }],
    );
  return [
    ...look('chest', q.chests, (_, i) => `Chest ${i + 1}`),
    ...look('monster', q.monsters, (m) => `The ${m.type.replaceAll('_', ' ')}`),
    ...look('key', q.keys, (k) => `The ${k.key} key`),
    ...look('trader', q.traders, (t) => `The ${t.trader}`),
    ...look('prop', q.props, (t) => `The ${t.type.replaceAll('_', ' ')}`),
  ];
}

function balance(m: Measured | undefined): CheckItem[] {
  if (!m || m.tries < LIMITS.tries) return [{ severity: 'warning', message: 'Too few simulated companies played it to say how hard it is.' }];
  const rate = `the bot wins ${Math.round(m.winRate * 100)}% of its first tries`;
  if (m.winRate < LIMITS.hard) return [{ severity: 'warning', message: `Too hard: ${rate}.` }];
  return m.winRate >= LIMITS.easy ? [{ severity: 'warning', message: `Perhaps too easy: ${rate}.` }] : [];
}

const drawn = new WeakMap<QuestDef, CastReport | null>();

function figures(q: QuestDef): CheckItem[] {
  let r = drawn.get(q);
  if (r === undefined) drawn.set(q, (r = castReport(q)));
  if (!r?.models.over.length) return [];
  return [{ severity: 'warning', message: `${r.models.over.length} games in ${r.games} load up to ${r.models.max} creature models (a phone holds ${r.models.limit} well): use fewer kinds of creatures, or habitats.` }];
}

function size(q: QuestDef): CheckItem[] {
  const { w, h } = mapSize(q);
  const floor = q.map.join('').replace(/[# ]/g, '').length;
  if (Math.max(w, h) <= LIMITS.side && floor <= LIMITS.floor) return [];
  return [{ severity: 'warning', message: `A very large map (${w} × ${h}, ${floor} tiles of floor): long to cross, and slow on a phone.` }];
}

/** What the file would lose or refuse, read as the game reads it. */
function lostInFile(p: ScenarioPack): CheckItem[] {
  const { pack, error } = parseScenario(JSON.stringify(p));
  if (!pack) return [{ severity: 'error', message: error ?? 'The file cannot be read back.' }];
  const lost: CheckItem[] = [];
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  if (!same(p.campaign, pack.campaign)) lost.push({ severity: 'error', message: 'The campaign’s settings (camp, prologue, epilogue) are lost in the file.', settings: true });
  p.chapters.forEach((c, chapter) => {
    const back = pack.chapters[chapter];
    const gone = Object.keys(c.quest).filter((k) => !same(c.quest[k as keyof QuestDef], back.quest[k as keyof QuestDef]));
    if (gone.length) lost.push({ severity: 'error', message: `Lost in the file: ${gone.join(', ')}.`, chapter });
    if (!same(c.when, back.when)) lost.push({ severity: 'error', message: 'Its condition is lost in the file.', chapter });
    const words = (['line', 'spoken', 'talks'] as const).filter((k) => c.i18n[k] && !same(c.i18n[k], back.i18n[k]));
    if (words.length) lost.push({ severity: 'error', message: `Texts lost in the file: ${words.join(', ')}.`, chapter });
  });
  return lost;
}
