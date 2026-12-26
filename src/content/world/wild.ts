// An ambush on the road: a small open-air board made from its id (the land, the company's level, a
// seed), with the way out on the far side and foes between. Same id, same board.

import type { MonsterPlacement, QuestDef } from '../../engine/types';
import { hashStr, rng } from '../../lib/math';
import type { HabitatId } from '../bestiary/habitats';
import type { Wild } from './ids';

const W = 22;
const H = 14;
const HOMES: Record<Wild, HabitatId[]> = { forest: ['warrens', 'wilds', 'orcholds'], peaks: ['wilds', 'giants', 'warrens'], streets: ['warrens', 'orcholds'] };
/** Foes by level: at order 0 a couple, more as the company grows. */
const foesAt = (level: number) => 5 + Math.floor(level / 2);
const TRIES = 40;

function draft(id: string, land: Wild, level: number, attempt: number): QuestDef {
  const r = rng(hashStr(`${id}:${attempt}`));
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const g: string[][] = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || y === 0 || x === W - 1 || y === H - 1 ? '#' : '.')));
  // a ragged rim, then clumps of trees or rock
  for (let x = 1; x < W - 1; x++) {
    if (r() < 0.45) g[1][x] = '#';
    if (r() < 0.45) g[H - 2][x] = '#';
  }
  const heavy = land !== 'forest';
  for (let k = 0; k < (heavy ? 6 : 10); k++) {
    let x = int(4, W - 5);
    let y = int(2, H - 3);
    for (let n = heavy ? int(4, 7) : int(2, 4); n > 0; n--) {
      g[y][x] = '#';
      if (r() < 0.5) x = Math.max(3, Math.min(W - 4, x + (r() < 0.5 ? 1 : -1)));
      else y = Math.max(1, Math.min(H - 2, y + (r() < 0.5 ? 1 : -1)));
    }
  }
  // the road across, winding
  const y0 = int(4, H - 5);
  let y = y0;
  const road: Array<[number, number]> = [];
  for (let x = 1; x < W - 1; x++) {
    road.push([x, y]);
    if (x > 3 && x < W - 4 && r() < 0.45) {
      y = Math.max(2, Math.min(H - 3, y + (r() < 0.5 ? 1 : -1)));
      road.push([x, y]);
    }
  }
  for (let yy = y0 - 1; yy <= y0 + 1; yy++) for (let x = 1; x <= 3; x++) g[yy][x] = '.';
  for (let dy = -1; dy <= 1; dy++) for (let x = W - 4; x < W - 1; x++) g[y + dy][x] = '.';
  for (const [x, yy] of road) g[yy][x] = ',';

  const taken = new Set<string>();
  const free = (x: number, yy: number) => g[yy]?.[x] !== undefined && g[yy][x] !== '#' && !taken.has(`${x},${yy}`);
  const take = (x: number, yy: number) => taken.add(`${x},${yy}`);
  const start: QuestDef['start'] = [[2, y0], [1, y0], [1, y0 + 1], [1, y0 - 1]];
  const exit: [number, number] = [W - 2, y];
  for (const [x, yy] of [...start, exit]) take(x, yy);
  /** A free tile near (x, y), if any. */
  const near = (x: number, yy: number, d: number): [number, number] | null => {
    for (let k = 0; k < 30; k++) {
      const at: [number, number] = [x + int(-d, d), yy + int(-d, d)];
      if (at[0] > 6 && at[0] < W - 1 && free(...at)) {
        take(...at);
        return at;
      }
    }
    return null;
  };
  const monsters: MonsterPlacement[] = [];
  const total = foesAt(level);
  const mid = Math.ceil(total / 2);
  for (let i = 0; i < total; i++) {
    const first = i < mid;
    const at = near(first ? 11 : 17, first ? int(4, H - 5) : y, 2);
    const type = level < 2 ? (i % 3 === 2 ? 'hound' : 'goblin') : i % 4 === 3 ? 'cultist' : i % 4 === 1 ? 'goblin' : 'orc';
    if (at) monsters.push({ type, x: at[0], y: at[1], band: first ? 'a' : 'b' });
  }
  const chest = near(14, int(3, H - 4), 3);
  const rubble = near(9, int(3, H - 4), 2);
  return {
    id,
    order: level,
    world: true,
    map: g.map((row) => row.join('')),
    themes: {},
    biome: land,
    habitats: HOMES[land],
    start,
    exit,
    doors: [],
    monsters,
    chests: chest ? [{ x: chest[0], y: chest[1], gold: 30 + level * 8, kind: 'pile' }] : [],
    furniture: [],
    traps: [],
    terrain: rubble ? [{ type: heavy ? 'rubble' : 'dark', x: rubble[0], y: rubble[1] }] : [],
    objective: { kind: 'escape' },
    wanderer: land === 'forest' ? 'dusk_jackal' : 'mudcreek_goblin',
    reward: 20,
  };
}

/** Makes the board, trying again until `faults` finds none. */
export function wildBoard(id: string, land: Wild, level: number, faults: (q: QuestDef) => string[]): QuestDef {
  let q = draft(id, land, level, 0);
  for (let k = 1; k < TRIES && faults(q).length; k++) q = draft(id, land, level, k);
  return q;
}
