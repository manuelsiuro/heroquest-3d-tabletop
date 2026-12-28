// A step of its own near the end of a floor: some of its traps become the depths' own kinds, patches of
// mud, ice, brambles, webs, bones, acid and tall grass lie in the rooms they suit, and a few rooms get a tool
// to work (engine/tools.ts). It has a random stream of its own, and keeps to tiles where nothing stands.

import { buildBoard, type Board } from '../../engine/board';
import { DX, DY, type Biome, type QuestDef, type Terrain, type Theme, type ToolType, type TrapType } from '../../engine/types';
import { pick, shuffle, type Rand } from '../../lib/draw';
import { ownModel, sceneryPiece } from '../scenery';
import { isClear, occupancy, roomStaysOpen, type Occupancy } from './grid';
import { depthOf, floorRand, STREAM, type DelveSpec } from './spec';

type Place = Theme | Biome;

/** Where each ground lies, how often in a room that suits it, and over how many tiles. */
const GROUNDS: ReadonlyArray<{ type: Terrain; where: readonly Place[]; chance: number; tiles: [number, number] }> = [
  { type: 'mud', where: ['mine', 'graveyard'], chance: 0.2, tiles: [3, 7] },
  { type: 'ice', where: ['sunken', 'cavern'], chance: 0.16, tiles: [3, 7] },
  { type: 'brambles', where: ['ruin', 'graveyard'], chance: 0.16, tiles: [2, 4] },
  { type: 'web', where: ['cavern', 'crypt'], chance: 0.14, tiles: [1, 3] },
  { type: 'bones', where: ['catacomb', 'crypt'], chance: 0.16, tiles: [3, 6] },
  { type: 'acid', where: ['flooded', 'forge'], chance: 0.16, tiles: [1, 3] },
  { type: 'grass', where: ['ruin', 'graveyard'], chance: 0.2, tiles: [3, 8] },
];

/** How often a trap is one of the depths' own, by depth: the first floor keeps mostly to the old three. */
const NEW_TRAPS = [0.3, 0.45, 0.6];
const TRAPS: readonly TrapType[] = ['net', 'gas', 'alarm', 'frost', 'boulder', 'whirl', 'drain', 'lodestone', 'maw', 'ash'];

/** The tools, and how often each comes up where it suits. */
const TOOLS: ReadonlyArray<[ToolType, number]> = [
  ['gong', 1], ['oil_jar', 2], ['mirror', 1.5], ['spring', 2], ['mana_crystal', 2], ['valve', 1.5], ['bookstand', 1.5],
  ['grindstone', 2], ['beast_pen', 1], ['offering', 1], ['ballista', 2], ['coffin', 1.5], ['bell_rope', 1], ['ladder', 1],
];

/** Tools a floor has, by its rooms. */
const TOOLS_PER_ROOM = 0.22;

interface Ground {
  q: QuestDef;
  b: Board;
  occ: Occupancy;
  r: Rand;
}

const placesOf = (type: string): readonly string[] => sceneryPiece(ownModel(type))?.where.split(' ') ?? [];

export function withHazards(q: QuestDef, spec: DelveSpec, attempt: number): QuestDef {
  const out: QuestDef = { ...q, terrain: [...(q.terrain ?? [])], pieces: [...(q.pieces ?? [])] };
  const b = buildBoard(out);
  const g: Ground = { q: out, b, occ: occupancy(out, b.w, b.h), r: floorRand(spec, attempt, STREAM.hazards) };
  const depth = depthOf(spec);
  out.traps = q.traps.map((t) => {
    if (g.r() >= NEW_TRAPS[Math.min(depth, NEW_TRAPS.length - 1)]) return t;
    const theme = b.themes[b.region[t.y * b.w + t.x]];
    // (a corridor's: whatever the setting has)
    const fit = TRAPS.map((type): [TrapType, number] => [type, placesOf(type).reduce((n, w) => n + (w === (theme as string) ? 2 : w === q.biome ? 1.5 : 0), 0.15)]);
    return { x: t.x, y: t.y, type: pick(g.r, fit) };
  });
  // (nor the company's own room, nor the one with the way down)
  const calm = new Set([q.start[0], q.exit ?? q.start[0]].map(([x, y]) => b.region[y * b.w + x]));
  const rooms = b.roomTiles.flatMap((tiles, room) => (room > 0 && tiles.length && !calm.has(room) ? [room] : []));
  placeTools(g, shuffle(g.r, rooms), Math.round(rooms.length * TOOLS_PER_ROOM + g.r()));
  for (const room of rooms)
    for (const { type, where, chance, tiles } of GROUNDS) {
      const here = Number(where.includes(b.themes[room] as Place)) + Number(where.includes(q.biome));
      if (here && g.r() < chance * here) spread(g, room, type, tiles[0] + Math.floor(g.r() * (tiles[1] - tiles[0] + 1)));
    }
  return out;
}

/** A patch of `n` tiles of `type` somewhere in the room, each next to another. */
function spread({ q, b, occ, r }: Ground, room: number, type: Terrain, n: number) {
  const tiles = b.roomTiles[room];
  // acid shuts a way to foes and careful heroes: it leaves the room in one piece
  const open = (i: number, patch: number[]) => isClear(occ, i) && (type !== 'acid' || roomStaysOpen(tiles, b.w, occ.solid, [...patch, i]));
  const patch: number[] = [];
  for (let tries = 0; tries < 12 && !patch.length; tries++) {
    const i = tiles[Math.floor(r() * tiles.length)];
    if (open(i, patch)) patch.push(i);
  }
  for (let tries = 0; patch.length && patch.length < n && tries < n * 6; tries++) {
    const from = patch[Math.floor(r() * patch.length)];
    const d = Math.floor(r() * 4);
    const i = from + DY[d] * b.w + DX[d];
    if (b.region[i] === room && !patch.includes(i) && open(i, patch)) patch.push(i);
  }
  for (const i of patch) {
    q.terrain!.push({ type, x: i % b.w, y: Math.floor(i / b.w) });
    occ.taken[i] = 1;
  }
}

/** Up to `most` tools, each kind once (a ladder: its two ends), one to a room. */
function placeTools(g: Ground, rooms: number[], most: number) {
  const { q, b, r } = g;
  const used = new Set<ToolType>();
  let n = 0;
  for (const room of rooms) {
    if (n >= most) return;
    const here = [b.themes[room] as string, q.biome as string];
    const table = TOOLS.filter(([t]) => !used.has(t) && placesOf(t).some((w) => here.includes(w)));
    if (!table.length) continue;
    const type = pick(r, table);
    if (type === 'ladder') {
      // the other end: the farthest room that has a place for it
      const [x, y] = [b.roomTiles[room][0] % b.w, Math.floor(b.roomTiles[room][0] / b.w)];
      const far = rooms.filter((o) => o !== room).sort((a, c) => away(c) - away(a))[0];
      function away(o: number) {
        const i = b.roomTiles[o][0];
        return Math.abs((i % b.w) - x) + Math.abs(Math.floor(i / b.w) - y);
      }
      const ends = far === undefined ? [] : [spot(g, room), spot(g, far)];
      if (ends.length < 2 || ends.includes(-1)) continue;
      ends.forEach((i) => stand(g, type, i));
    } else {
      const i = spot(g, room);
      if (i < 0) continue;
      stand(g, type, i);
    }
    used.add(type);
    n++;
  }
}

/** A clear tile of the room by its wall where something solid is in nobody's way, or -1. */
function spot({ b, occ, r }: Ground, room: number): number {
  const tiles = b.roomTiles[room];
  for (let tries = 0; tries < 40; tries++) {
    const i = tiles[Math.floor(r() * tiles.length)];
    if (!isClear(occ, i)) continue;
    const around = [0, 1, 2, 3].map((d) => i + DY[d] * b.w + DX[d]);
    if (around.every((j) => b.region[j] === room) || around.some((j) => b.region[j] === room && occ.solid[j])) continue;
    if (roomStaysOpen(tiles, b.w, occ.solid, [i])) return i;
  }
  return -1;
}

function stand({ q, b, occ }: Ground, type: ToolType, i: number) {
  q.pieces!.push({ type, x: i % b.w, y: Math.floor(i / b.w) });
  occ.taken[i] = occ.solid[i] = 1;
}
