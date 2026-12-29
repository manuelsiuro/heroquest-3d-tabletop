// The dead city round a board set in its streets: the rock's edge is the broken fronts of houses, with
// what is left of their rooms behind (beams, a chimney, fallen stones), and more ruins stand further
// off, beyond the board. The land's builder (outdoors.ts) draws them with what people built.

import type * as THREE from 'three';
import { rng, vnoise } from '../../lib/math';
import { type Building, Mason, type BuildingMat } from '../models/buildings';
import { blocks, face, type DeadKind } from '../models/deadHouses';
import { ruin } from '../models/ruins';

/** Built pieces round one middle (board space), which fade together when they hide the view. */
export interface Raised {
  parts: Map<BuildingMat, THREE.BufferGeometry>;
  x: number;
  y: number;
  /** How many tiles further than a house they hide the view (what is very tall). */
  reach?: number;
  /** Its foot is where it was built, not on the land there. */
  flat?: true;
  lights?: Building['lights'];
}

interface Ground {
  w: number;
  h: number;
  isFloor(x: number, y: number): boolean;
  /** Rock that a house may stand on. */
  isRock(x: number, y: number): boolean;
}

/** The four sides of a tile: the way out of the rock, and how a wall turns to face it. */
const SIDES = [
  { dx: 0, dy: 1, turn: 0 },
  { dx: 0, dy: -1, turn: Math.PI },
  { dx: 1, dy: 0, turn: Math.PI / 2 },
  { dx: -1, dy: 0, turn: -Math.PI / 2 },
] as const;
/** The longest wall in one piece, in tiles: longer ones would fade whole for one end. */
const LONGEST = 3;

export function deadStreets({ w, h, isFloor, isRock }: Ground, beyond: number, seed: number): Raised[] {
  const r = rng(seed + 4711);
  const out: Raised[] = [];
  const raise = (x: number, y: number, build: (m: Mason) => void) => {
    const m = new Mason(Math.floor(r() * 1e6));
    build(m);
    out.push({ parts: m.done().parts, x, y });
  };
  /** One house keeps to one stone. */
  const stoneAt = (x: number, y: number): BuildingMat => (['stone', 'daub', 'brick', 'stone', 'mossy'] as const)[Math.floor(vnoise(x * 0.23 + seed, y * 0.23, 5) * 14) % 5];
  const tall = (x: number, y: number) => 0.35 + vnoise(x * 0.42, y * 0.42, seed * 0.1) * 1.75;

  // ---- fronts along the streets
  const done = new Set<string>();
  SIDES.forEach(({ dx, dy, turn }, s) => {
    const edge = (x: number, y: number) => isRock(x, y) && isFloor(x + dx, y + dy);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!edge(x, y) || done.has(`${s},${x},${y}`)) continue;
        // along the wall, as far as it goes straight
        const [ax, ay] = dx ? [0, 1] : [1, 0];
        const most = 1 + Math.floor(r() * LONGEST);
        let n = 0;
        while (n < most && edge(x + ax * n, y + ay * n) && !done.has(`${s},${x + ax * n},${y + ay * n}`)) done.add(`${s},${x + ax * n},${y + ay * n++}`);
        const [mx, my] = [x + 0.5 + (ax * (n - 1)) / 2, y + 0.5 + (ay * (n - 1)) / 2];
        const mat = stoneAt(mx, my);
        if (r() < 0.12) {
          // this one is down
          raise(mx, my, (m) => {
            face(m, { w: n, h: () => 0.14, mat, x: dx * 0.34, z: dy * 0.34, turn, ragged: 0.2 });
            blocks(m, 5 * n, dx ? 0.7 : n, dx ? n : 0.7, 0.2, 0, mat);
          });
          continue;
        }
        const door = r() < 0.45 ? Math.floor(r() * n) : -1;
        // seen from the street, left to right: which way that runs along the board
        const way = dx > 0 || dy < 0 ? -1 : 1;
        raise(mx, my, (m) => {
          face(m, {
            w: n + 0.02,
            h: (t) => tall(x + 0.5 + ax * n * (way > 0 ? t : 1 - t), y + 0.5 + ay * n * (way > 0 ? t : 1 - t)),
            mat,
            thick: 0.18,
            x: dx * 0.36,
            z: dy * 0.36,
            turn,
            ragged: 0.2,
            holes: Array.from({ length: n }, (_, i) => (i === door ? [i + 0.5 - n / 2, 0, 0.42, 0.72] : [i + 0.5 - n / 2, 0.42, 0.26, 0.36])),
          });
          m.box('stone', dx ? 0.26 : n, 0.12, dx ? n : 0.26, dx * 0.36, 0.05, dy * 0.36);
          const over = [x + 0.5 + ax * (way > 0 ? door : n - 1 - door), y + 0.5 + ay * (way > 0 ? door : n - 1 - door)] as const;
          if (door >= 0 && tall(...over) > 1.05) m.box('timber', dx ? 0.24 : 0.52, 0.07, dx ? 0.52 : 0.24, dx * 0.36 + ax * way * (door + 0.5 - n / 2), 0.76, dy * 0.36 + ay * way * (door + 0.5 - n / 2));
          blocks(m, 2, dx ? 0.5 : n, dx ? n : 0.5, 0.16, 0, mat);
        });
      }
  });

  // ---- rooms behind them: burnt beams, a hearth, stones
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!isRock(x, y)) continue;
      const pick = r();
      const at = (m: Mason) => tall(x, y) * (0.6 + m.r() * 0.3);
      if (pick < 0.16) raise(x + 0.5, y + 0.5, (m) => blocks(m, 6, 0.9, 0.9, 0.22, 0, r() < 0.6 ? stoneAt(x, y) : 'soot'));
      else if (pick < 0.3)
        raise(x + 0.5, y + 0.5, (m) => {
          for (let i = 0; i < 3; i++) m.box('char', 0.09, 0.09, 0.9 + m.r() * 0.5, (m.r() - 0.5) * 0.5, 0.2 + at(m) * 0.3, (m.r() - 0.5) * 0.4, [(m.r() - 0.3) * 0.8, m.r() * 3, 0]);
        });
      else if (pick < 0.36 && !SIDES.some(({ dx, dy }) => isFloor(x + dx, y + dy)))
        raise(x + 0.5, y + 0.5, (m) => {
          const top = 1.5 + m.r() * 0.7;
          m.box('soot', 0.6, 0.6, 0.45, 0, 0.3, 0);
          m.box('brick', 0.36, top, 0.32, 0, top / 2, 0);
          m.box('stone', 0.44, 0.09, 0.4, 0, top, 0);
        });
    }

  // ---- the city goes on beyond the board, in rows, as if along more streets
  const KINDS: readonly DeadKind[] = ['gabled', 'halfroof', 'corner', 'terrace', 'shell', 'burnt', 'gabled', 'arcade', 'stump'];
  for (let y = -beyond + 2; y < h + beyond - 1; y += 3.9)
    for (let x = -beyond + 2; x < w + beyond - 1; x += 4.3) {
      const [px, py] = [x + (r() - 0.5) * 1.1, y + (r() - 0.5) * 0.8];
      const kind = KINDS[Math.floor(r() * KINDS.length)];
      const turn = Math.floor(r() * 4) * (Math.PI / 2) + (r() - 0.5) * 0.2;
      const clear = px < -1.6 || py < -1.4 || px > w + 1.6 || py > h + 1.4;
      if (!clear || r() < 0.14) continue;
      const b = ruin(kind, kind === 'terrace' ? 4.4 : 3.6, 3.4, Math.floor(r() * 1e6));
      for (const g of b.parts.values()) g.rotateY(turn).scale(1.12, 1.12, 1.12);
      out.push({ parts: b.parts, x: px, y: py });
    }
  return out;
}
