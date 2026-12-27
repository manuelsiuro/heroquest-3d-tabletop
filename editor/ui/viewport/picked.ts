// What a click in the 3D view is on, in the quest's own numbers.

import { HERO_ORDER, type GameState, type HeroClass, type QuestDef } from '../../../src/engine/types';
import type { PickResult } from '../../../src/render/scene/world';
import { mapSize } from '../../core/grid';
import type { Tile } from '../../core/objects';
import type { Selection } from '../../core/types';

interface Picked {
  sel: Selection;
  tile: Tile;
}

function pickedFigure(figure: string, q: QuestDef, shown: GameState | null): Picked | null {
  if (figure === 'companion') return q.companion ? { sel: { kind: 'companion' }, tile: [q.companion.x, q.companion.y] } : null;
  const [kind, id] = figure.split(':');
  if (kind === 'monster') {
    // by its tile: a cast may hold fewer monsters than the quest, under other numbers
    const m = shown?.monsters.find((o) => `monster:${o.id}` === figure);
    const index = m ? q.monsters.findIndex((o) => o.x === m.x && o.y === m.y) : -1;
    return m && index >= 0 ? { sel: { kind: 'monster', index }, tile: [m.x, m.y] } : null;
  }
  const index = kind === 'hero' ? HERO_ORDER.indexOf(id as HeroClass) : -1;
  const at = q.start[index];
  return at ? { sel: { kind: 'start', index }, tile: at } : null;
}

/** A door first, then a figure, then the ground. */
export function pickedIn(q: QuestDef, p: PickResult, shown: GameState | null): Picked | null {
  const doorIndex = p.door && /^d\d+$/.test(p.door) ? Number(p.door.slice(1)) - 1 : -1;
  const door = q.doors[doorIndex];
  if (door) return { sel: { kind: 'door', index: doorIndex }, tile: [door.x, door.y] };
  const figure = p.figure && pickedFigure(p.figure, q, shown);
  if (figure) return figure;
  const { w } = mapSize(q);
  if (p.tile === null || !w) return null;
  const [x, y] = [p.tile % w, Math.floor(p.tile / w)];
  return { sel: { kind: 'tile', x, y }, tile: [x, y] };
}
