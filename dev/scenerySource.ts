// The list of the scenery wanted, read from docs/scenery.md, with the models made so far.
import list from '../docs/scenery.md?raw';
import { SCENERY_MODELS, type SceneryModel } from '../src/content/scenery';

export interface SceneryRow {
  id: string;
  name: string;
  /** The part of the list it is in (its letter and title). */
  part: string;
  size: string;
  where: string[];
  /** Variant of what, light, moves, new rule. */
  kind: string;
  text: string;
  model: SceneryModel | null;
}

const made = new Map(SCENERY_MODELS.map((m) => [m.id, m]));

function read(): SceneryRow[] {
  const rows: SceneryRow[] = [];
  let part = '';
  for (const line of list.split('\n')) {
    const title = /^## ([A-Z]\. .+?) \(\d+\)$/.exec(line);
    if (title) part = title[1];
    const cells = /^\| `(\w+)` \|/.test(line) ? line.slice(1, -1).split(' | ').map((c) => c.trim()) : null;
    if (!cells) continue;
    const [id, name, size, where, kind, text] = cells;
    rows.push({ id: id.replace(/`/g, ''), name, part, size, where: where.split(', '), kind: kind.replace(/\*/g, ''), text, model: made.get(id.replace(/`/g, '')) ?? null });
  }
  return rows;
}

export const SCENERY_ROWS = read();
