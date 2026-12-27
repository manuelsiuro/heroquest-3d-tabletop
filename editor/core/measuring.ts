// Distances and sight, as the game counts them: its own path search and its own line of sight.

import { buildBoard, cheb, inside, type Board } from '../../src/engine/board';
import { computeVisible, lineOfSight } from '../../src/engine/los';
import { cheapest, stepsTo } from '../../src/engine/path';
import type { DoorState, GameState, QuestDef } from '../../src/engine/types';
import { questGround } from '../../src/engine/validate';
import type { Tile } from './objects';

export interface Measure {
  from: Tile;
  to: Tile;
  /** Steps in a straight line, diagonals counted as one (the reach of arrows and spells). */
  straight: number;
  /** The way on foot, both ends included; none when there is none. */
  path: Tile[] | null;
  steps: number;
  /** The way goes through a door that has to be found, or opened from afar or with a key. */
  through: string[];
}

const doorsAs = (q: QuestDef, open: (d: QuestDef['doors'][number]) => boolean): DoorState[] => q.doors.map((d) => ({ open: open(d), portcullis: d.portcullis }) as DoorState);
const plain = (d: QuestDef['doors'][number]) => !d.secret && !d.portcullis && !d.rune && !d.lock && !d.stuck;

const boards = new WeakMap<QuestDef, { board: Board; blocked: Uint8Array }>();
function boardWith(q: QuestDef) {
  let b = boards.get(q);
  if (!b) {
    const board = buildBoard(q);
    const ground = questGround(q, board);
    b = { board, blocked: board.solid.map((s, i) => (s || ground.solidPiece[i] || ground.chasm[i] ? 1 : 0)) };
    boards.set(q, b);
  }
  return b;
}

/** The distance between two tiles: straight, and walking round walls, furniture and chasms. */
export function measure(q: QuestDef, from: Tile, to: Tile): Measure {
  const { board: b, blocked } = boardWith(q);
  const out: Measure = { from, to, straight: cheb(...from, ...to), path: null, steps: 0, through: [] };
  if (!inside(b, ...from) || !inside(b, ...to)) return out;
  const goal = to[1] * b.w + to[0];
  const walkable = (i: number) => b.region[i] >= 0 && (i === goal || !blocked[i]);
  // ordinary doors first; the others only when there is no way without
  for (const open of [plain, () => true]) {
    const r = cheapest(b, doorsAs(q, open), [from[1] * b.w + from[0]], walkable, () => 1, 9999, (i) => i === goal);
    if (r.dist[goal] < 0) continue;
    const steps = [from[1] * b.w + from[0], ...stepsTo(r, goal)];
    out.path = steps.map((i): Tile => [i % b.w, Math.floor(i / b.w)]);
    out.steps = r.dist[goal];
    for (let k = 1; k < steps.length; k++) {
      const d = [-b.w, 1, b.w, -1].indexOf(steps[k] - steps[k - 1]);
      const e = b.edge[steps[k - 1] * 4 + d];
      if (e < 0 || plain(q.doors[e])) continue;
      const door = q.doors[e];
      out.through.push(door.rune ? 'a sealed door' : door.secret ? 'a secret door' : door.portcullis ? 'a portcullis' : door.lock ? 'a locked door' : 'a stuck door');
    }
    break;
  }
  return out;
}

export interface Sight {
  from: Tile;
  w: number;
  /** 2: in the line of sight; 1: seen because its room is lit. */
  seen: Uint8Array;
}

/** What someone on a tile sees, with the doors shut (as the game starts) or all open. */
export function sightFrom(q: QuestDef, from: Tile, doorsOpen: boolean): Sight | null {
  const { board: b } = boardWith(q);
  if (!inside(b, ...from) || b.region[from[1] * b.w + from[0]] < 0) return null;
  const doors = doorsAs(q, () => doorsOpen);
  const hero = { alive: true, escaped: false, x: from[0], y: from[1] };
  const seen = computeVisible(b, { doors, heroes: [hero], mutators: [] } as unknown as GameState);
  for (let i = 0; i < seen.length; i++) if (seen[i] && lineOfSight(b, doors, ...from, i % b.w, Math.floor(i / b.w))) seen[i] = 2;
  return { from, w: b.w, seen };
}
