// Everything in a chapter as a list: what the outliner shows, and what the command palette finds.

import type { FolkId } from '../../src/content/world/folk';
import type { QuestDef } from '../../src/engine/types';
import { FOLK_CATALOG, THEME_CATALOG } from './catalog';
import { usedRoomLetters } from './grid';
import { idOf, KINDS, nameOf, OBJECT_KINDS, refKey, refTo, tilesOf, type Tile } from './objects';
import type { EditorIssue, ObjectKind, Selection } from './types';

export interface OutlineRow {
  key: string;
  sel: Selection;
  name: string;
  id?: string;
  /** Where it is (a room: its first tile). */
  at?: Tile;
  /** The worst thing the checks say about it. */
  problem?: { severity: EditorIssue['severity']; message: string };
}
export interface OutlineGroup {
  kind: ObjectKind | 'room';
  label: string;
  rows: OutlineRow[];
}

const keyOf = (sel: Selection): string => (sel.kind === 'room' ? `room:${sel.letter}` : 'index' in sel ? `${sel.kind}:${sel.index}` : sel.kind === 'exit' || sel.kind === 'companion' ? refKey(sel) : '');

/** The worst problem of each thing the checks point at. */
function problemsBy(issues: readonly EditorIssue[]): Map<string, NonNullable<OutlineRow['problem']>> {
  const out = new Map<string, NonNullable<OutlineRow['problem']>>();
  for (const { selection, severity, message } of issues) {
    const key = selection && keyOf(selection);
    if (key && (!out.has(key) || (severity === 'error' && out.get(key)!.severity !== 'error'))) out.set(key, { severity, message });
  }
  return out;
}

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Whether every word of the search is in the text. */
export const matches = (text: string, search: string): boolean => {
  const t = fold(text);
  return fold(search).split(/\s+/).every((w) => t.includes(w));
};

/** The chapter's things grouped by kind; a search keeps what answers it by name, id, kind or tile. */
export function outline(q: QuestDef, issues: readonly EditorIssue[] = [], search = '', who: (folk: FolkId) => string = (id) => FOLK_CATALOG[id].label): OutlineGroup[] {
  const problems = problemsBy(issues);
  const first = new Map<string, Tile>();
  q.map.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (!first.has(row[x])) first.set(row[x], [x, y]);
  });
  const rooms: OutlineGroup = {
    kind: 'room',
    label: 'Rooms',
    rows: usedRoomLetters(q).map((letter) => ({ key: `room:${letter}`, sel: { kind: 'room', letter }, name: `Room ${letter}, ${THEME_CATALOG[q.themes[letter] ?? 'hall'].label}`, at: first.get(letter), problem: problems.get(`room:${letter}`) })),
  };
  const groups = [rooms, ...OBJECT_KINDS.map((kind): OutlineGroup => ({
    kind,
    label: KINDS[kind].plural,
    rows: KINDS[kind].list(q).map((_, i) => {
      const ref = refTo(kind, i);
      return { key: refKey(ref), sel: ref, name: ref.kind === 'folk' ? who(q.folk![ref.index].id) : nameOf(q, ref), id: idOf(q, ref), at: tilesOf(q, ref)[0], problem: problems.get(refKey(ref)) };
    }),
  }))];
  const wanted = search.trim();
  return groups.flatMap((g) => {
    const rows = wanted ? g.rows.filter((r) => matches(`${r.name} ${r.id ?? ''} ${g.label} ${r.at ? `${r.at}` : ''}`, wanted)) : g.rows;
    return rows.length ? [{ ...g, rows }] : [];
  });
}
