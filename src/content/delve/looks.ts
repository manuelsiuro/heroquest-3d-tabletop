// The last step of a floor: what its rooms look like. The furniture, doors and traps already placed take
// looks of content/scenery that suit the room's theme and the floor's setting, some rooms get a piece more,
// and things for the eye only are laid on the floors, walls and ceilings. The rules see no difference but
// for the added pieces, which stand where they are in nobody's way. It has a random stream of its own.

import { buildBoard, furnitureTiles, type Board } from '../../engine/board';
import { DX, DY, type DecorDef, type DoorDef, type FurnitureDef, type FurnitureType, type QuestDef } from '../../engine/types';
import { pick, shuffle, type Rand } from '../../lib/draw';
import { doorKind, isOwnModel, ownModel, questLooks, SCENERY_MODELS, type SceneryModel, type SceneryPlace } from '../scenery';
import { doorTiles, isClear, occupancy, roomParts, roomStaysOpen, type Occupancy } from './grid';
import { DELVE_SIZES, floorRand, STREAM, type DelveSpec } from './spec';

/** How many different models a floor may load: each takes about 2 MB of a phone's graphics memory. */
const LOOKS = { small: 50, large: 68 };

/** Furniture the rules know: it changes its look, never its type. */
const RULED: ReadonlySet<FurnitureType> = new Set(['sarcophagus', 'brazier']);

/** How often each keeps its plain look, whatever suits. */
const PLAIN = { door: 0.35, special: 0.4, trap: 0.25 };

/** Pieces a room gets besides its furniture: tiles along the wall and out of it, how large the room must be, and how often. */
const MORE = [[2, 2, 22, 0.7], [2, 1, 14, 0.45], [1, 1, 12, 0.35]] as const;

/** Tiles of a room for each thing on its floor and on its walls; and from how many it may have something overhead. */
const ROOM = { floor: 11, wall: 9, over: 12 };
/** The same along the corridors. */
const CORRIDOR = { floor: 26, wall: 20, over: 45 };

interface Dressing {
  q: QuestDef;
  b: Board;
  occ: Occupancy;
  r: Rand;
  /** How often each look is on the floor (a type's plain look under the type's name). */
  used: Map<string, number>;
  /** Different models so far, and the most there may be. */
  models: Set<string>;
  most: number;
  /** Written furniture stays what it is (a table another table), instead of making way for any piece of its size. */
  keep: boolean;
}

const WHERE = new Map(SCENERY_MODELS.map((m) => [m.id, new Set(m.where.split(' '))]));

/** How well a piece suits a room of `theme` in the floor's setting; 0: not at all. */
function suits(m: SceneryModel, theme: string, biome: string): number {
  const where = WHERE.get(m.id)!;
  if (where.has('any')) return 1;
  return (where.has(theme) ? 2 : 0) + (where.has(biome) ? 2.5 : 0);
}

/** The theme of region `reg`: a corridor's is `corridor`. */
const themeOf = (b: Board, reg: number): string => (reg === 0 ? 'corridor' : b.themes[reg]);

/** The tiles of region `reg` (the board lists the rooms' only). */
const tilesOf = (b: Board, reg: number): number[] => (reg > 0 ? b.roomTiles[reg] : Array.from(b.region.keys()).filter((i) => b.region[i] === 0));

/**
 * One of the pieces `ok` allows that suit `theme`, the ones the floor has seen least first; null for the
 * plain look (`plain`: its weight, `name`: what it is counted under). `room`: what the room has already.
 */
function choose(d: Dressing, theme: string, ok: (m: SceneryModel) => boolean, room: Set<string>, plain = 0, name = ''): SceneryModel | null {
  const rare = (id: string) => 1 / (1 + (d.used.get(id) ?? 0)) ** 3;
  const table: Array<[SceneryModel | null, number]> = [];
  for (const m of SCENERY_MODELS) {
    if (isOwnModel(m) || !ok(m) || room.has(m.id) || (d.models.size >= d.most && !d.models.has(m.id))) continue;
    const fit = suits(m, theme, d.q.biome);
    if (fit) table.push([m, fit * rare(m.id)]);
  }
  if (plain) table.push([null, plain * rare(name)]);
  if (!table.length) return null;
  const m = pick(d.r, table);
  const id = m?.id ?? name;
  d.used.set(id, (d.used.get(id) ?? 0) + 1);
  if (m) {
    room.add(m.id);
    d.models.add(m.id);
  }
  return m;
}

/** Floor `q` with its looks. */
export const withLooks = (q: QuestDef, spec: DelveSpec, attempt: number): QuestDef =>
  dress(q, floorRand(spec, attempt, STREAM.looks), { most: DELVE_SIZES[spec.size].rooms > 20 ? LOOKS.large : LOOKS.small, keep: false });

/** `q` with looks drawn from `r`: also what drew the written quests' (scripts/dev/dressQuests.ts). */
export function dress(q: QuestDef, r: Rand, { most, keep }: Pick<Dressing, 'most' | 'keep'>): QuestDef {
  // (the models its traps and tools need count too)
  const own = questLooks(q);
  const out: QuestDef = { ...q, furniture: q.furniture.map((f) => ({ ...f })), doors: q.doors.map((d) => ({ ...d })), traps: q.traps.map((t) => ({ ...t })) };
  const b = buildBoard(out);
  const d: Dressing = { q: out, b, occ: occupancy(out, b.w, b.h), r, used: new Map(), models: new Set(own), most, keep };
  const decor: DecorDef[] = [];
  const standing = new Map<number, FurnitureDef[]>();
  for (const f of out.furniture) {
    const reg = b.region[f.y * b.w + f.x];
    standing.set(reg, [...(standing.get(reg) ?? []), f]);
  }
  // (the rooms in no order, so none has all the new things; the doors early, for they are seen the most)
  dressDoors(d);
  // (and the traps, before the decor has used up the models a floor may load)
  for (const t of out.traps) {
    if (ownModel(t.type)) continue;
    if (d.r() < PLAIN.trap) continue;
    const look = choose(d, themeOf(b, b.region[t.y * b.w + t.x]), (m) => m.of === t.type, new Set());
    if (look) t.look = look.id;
  }
  for (const reg of shuffle(d.r, b.roomTiles.map((_, i) => i))) {
    if (!tilesOf(b, reg).length) continue;
    const room = new Set<string>();
    if (reg > 0) for (const [w, h, from, chance] of MORE) if (b.roomTiles[reg].length >= from && d.r() < chance) placeMore(d, reg, room, w, h);
    for (const f of standing.get(reg) ?? []) dressPiece(d, f, themeOf(b, reg), room);
    decor.push(...placeDecor(d, reg, room));
  }
  if (decor.length) out.decor = decor;
  return out;
}

/** Whether a solid piece stands on just the tiles of `f`, along the wall behind it. */
function fits(m: SceneryModel, f: FurnitureDef): boolean {
  const side = (f.rot ?? 0) % 2 === 1;
  return m.place === 'solid' && (m.w ?? 1) === ((side ? f.h : f.w) ?? 1) && (m.d ?? 1) === ((side ? f.w : f.h) ?? 1);
}

function dressPiece(d: Dressing, f: FurnitureDef, theme: string, room: Set<string>) {
  const ruled = RULED.has(f.type);
  const look = choose(d, theme, (m) => fits(m, f) && (m.of === f.type || (!ruled && !d.keep && !RULED.has(m.of as FurnitureType))), room, 1.5, f.type);
  if (!look) return;
  f.look = look.id;
  f.type = (look.of as FurnitureType | undefined) ?? 'fixture';
}

/** One more solid piece of `w` tiles by `h` (as its room sees it), its back to a wall and nothing solid beside it: in nobody's way. */
function placeMore(d: Dressing, reg: number, room: Set<string>, w: number, h: number) {
  const { q, b, occ, r } = d;
  const tiles = b.roomTiles[reg];
  const parts = roomParts(tiles, b.w, occ.solid);
  const inRoom = (x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h && b.region[y * b.w + x] === reg;
  for (let tries = 0; tries < 90; tries++) {
    const i = tiles[Math.floor(r() * tiles.length)];
    const back = Math.floor(r() * 4) as 0 | 1 | 2 | 3;
    const f: FurnitureDef = { type: 'fixture', x: i % b.w, y: Math.floor(i / b.w) };
    const [fw, fh] = back % 2 ? [h, w] : [w, h];
    if (fw > 1) f.w = fw;
    if (fh > 1) f.h = fh;
    if (back) f.rot = back;
    const own = furnitureTiles(f);
    if (own.some(([x, y]) => !inRoom(x, y) || !isClear(occ, y * b.w + x))) continue;
    const mine = (x: number, y: number) => own.some(([u, v]) => u === x && v === y);
    if (own.some(([x, y]) => !mine(x + DX[back], y + DY[back]) && inRoom(x + DX[back], y + DY[back]))) continue;
    const around = own.flatMap(([x, y]) => DX.map((dx, k) => [x + dx, y + DY[k]] as const)).filter(([x, y]) => inRoom(x, y) && !mine(x, y)).map(([x, y]) => y * b.w + x);
    if (around.some((n) => occ.solid[n])) continue;
    const filled = own.map(([x, y]) => y * b.w + x);
    if (!roomStaysOpen(tiles, b.w, occ.solid, filled, parts)) continue;
    // (a brazier is for the rules to place, and a tomb beside a ghoul would hide it)
    const alone = around.every((n) => !occ.taken[n]);
    const look = choose(d, themeOf(b, reg), (m) => fits(m, f) && m.of !== 'brazier' && (alone || m.of !== 'sarcophagus'), room);
    if (!look) return;
    f.look = look.id;
    if (look.of) f.type = look.of as FurnitureType;
    q.furniture.push(f);
    for (const t of filled) occ.taken[t] = occ.solid[t] = 1;
    return;
  }
}

function dressDoors(d: Dressing) {
  const { b, r } = d;
  /** The room a door leads into (of two, the smaller letter's). */
  const roomOf = (door: DoorDef) => {
    const regs = doorTiles(door, b.w).map((i) => b.region[i]);
    return regs[0] > 0 ? regs[0] : Math.max(0, regs[1]);
  };
  // the doors of one room are alike
  const plain = new Map<number, string | undefined>();
  for (const door of d.q.doors) {
    const kind = doorKind(door);
    if (!kind) continue;
    const reg = roomOf(door);
    const pickOne = () => choose(d, themeOf(b, reg), (m) => m.of === kind, new Set())?.id;
    let look: string | undefined;
    if (kind === 'door') {
      if (!plain.has(reg)) plain.set(reg, r() < PLAIN.door ? undefined : pickOne());
      look = plain.get(reg);
    } else if (r() >= PLAIN.special) look = pickOne();
    if (look) door.look = look;
  }
}

/** Things for the eye only in region `reg`: on the floor, on the walls, overhead. */
function placeDecor(d: Dressing, reg: number, room: Set<string>): DecorDef[] {
  const { b, occ, r } = d;
  const tiles = tilesOf(b, reg);
  const theme = themeOf(b, reg);
  const per = reg === 0 ? CORRIDOR : ROOM;
  const out: DecorDef[] = [];
  const at = (i: number) => ({ x: i % b.w, y: Math.floor(i / b.w) });
  /** The sides of tile i with a wall (a door is none). */
  const walls = (i: number) => (occ.doorway[i] ? [] : [0, 1, 2, 3].filter((k) => b.region[i + DY[k] * b.w + DX[k]] !== reg));
  const long = (m: SceneryModel) => m.place !== 'wall' && (m.w ?? 1) !== (m.d ?? 1);
  /** The ways a long piece can lie on tile i: the tiles at both its ends are as clear as its own. */
  const lies = (m: SceneryModel, i: number, ok: (i: number) => boolean) =>
    [0, 1, 2, 3].filter((rot) => {
      const k = (m.d ?? 1) > 1 ? rot : rot + 1;
      return [k % 4, (k + 2) % 4].map((side) => i + DY[side] * b.w + DX[side]).every((j) => b.region[j] === reg && ok(j));
    });
  // (`of`: the look of a trap, which would show one where there is none)
  const lay = (place: SceneryPlace, want: number, ok: (i: number) => boolean) => {
    // (corridors run far: what is seen in one part may come back in another)
    for (let n = 0, tries = 0; n < want && tries < want * 12; tries++) {
      const i = tiles[Math.floor(r() * tiles.length)];
      if (!ok(i)) continue;
      const look = choose(d, theme, (m) => m.place === place && !m.of && (!long(m) || lies(m, i, ok).length > 0), reg === 0 ? new Set() : room);
      if (!look) return;
      // (its back to a wall, where there is one)
      const sides = long(look) ? lies(look, i, ok) : walls(i);
      const rot = sides.length ? sides[Math.floor(r() * sides.length)] : Math.floor(r() * 4);
      out.push({ look: look.id, ...at(i), ...(rot ? { rot: rot as 1 | 2 | 3 } : {}) });
      occ.taken[i] = 1;
      n++;
    }
  };
  const some = (n: number) => Math.floor(n + r());
  const clear = (i: number) => isClear(occ, i);
  lay('floor', some(tiles.length / per.floor), clear);
  lay('wall', some(tiles.length / per.wall), (i) => clear(i) && walls(i).length > 0);
  lay('overhead', reg === 0 ? some(tiles.length / CORRIDOR.over) : tiles.length >= ROOM.over && r() < 0.5 ? 1 : 0, clear);
  return out;
}
