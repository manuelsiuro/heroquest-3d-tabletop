// The modelled dungeon scenery (src/content/scenery) as the editor places it: solid pieces are furniture with a
// look, the rest is the map's `decor`; doors, traps and furniture may wear a look of their kind.

import { doorKind, isOwnModel, SCENERY_MODELS, sceneryPiece, type SceneryModel, type SceneryPlace } from '../../src/content/scenery';
import type { DecorDef, DoorDef, FurnitureDef, FurnitureType, QuestDef, TrapType } from '../../src/engine/types';
import { ALL_THEMES } from '../../src/scenario/pack';
import { BIOME_CATALOG, THEME_CATALOG } from './catalog';
import { isValidFloorTile } from './grid';
import { placeFurniture, putObject, type Placed } from './ops';
import type { DoorPreset } from './types';

type Rot = 0 | 1 | 2 | 3;

/** What the scenery tool can put down. */
export const PLACEABLE: readonly SceneryModel[] = SCENERY_MODELS.filter((m) => m.place !== 'door' && !isOwnModel(m) && !isTrapLook(m));

function isTrapLook(m: SceneryModel): boolean {
  return m.of === 'pit' || m.of === 'spear' || m.of === 'glyph';
}

export const PLACE_CATALOG: Record<Exclude<SceneryPlace, 'door'>, { label: string; short: string; color: string; note: string }> = {
  solid: { label: 'Standing', short: 'SCN', color: '#a58d6f', note: 'Solid: nobody walks through it. It turns its back to the side it is turned to.' },
  floor: { label: 'On the floor', short: 'FLR', color: '#7f8f68', note: 'Lies on the floor, for the eye only: everyone walks over it.' },
  wall: { label: 'On a wall', short: 'WAL', color: '#6f86a5', note: 'Hangs on the wall of its tile. It needs a wall of full height on that side.' },
  overhead: { label: 'Overhead', short: 'TOP', color: '#8d74a8', note: 'Hangs from the ceiling, for the eye only: everyone walks under it.' },
};

export const placeOf = (look: string): Exclude<SceneryPlace, 'door'> => {
  const place = sceneryPiece(look)?.place;
  return place === undefined || place === 'door' ? 'solid' : place;
};
export const lookName = (look: string | undefined): string | undefined => sceneryPiece(look)?.name;

/** Where a piece belongs, as the filter lists it: room themes, then settings. */
export const BELONGS: ReadonlyArray<readonly [string, string]> = [
  ['corridor', 'Corridors'],
  ...ALL_THEMES.map((t) => [t, `${THEME_CATALOG[t].label} rooms`] as const),
  ...(['gate', 'catacomb', 'mine', 'cavern', 'graveyard', 'sunken', 'ruin'] as const).map((b) => [b, BIOME_CATALOG[b].label] as const),
];
const NAMES = new Map(BELONGS);
export const belongs = (m: SceneryModel): string => m.where.split(' ').map((w) => NAMES.get(w) ?? w).join(', ');

/** The placeable pieces a search, a place and a room or setting leave. */
export function findLooks(text: string, place: SceneryPlace | '', where: string): SceneryModel[] {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return PLACEABLE.filter((m) => {
    const said = `${m.name} ${m.id} ${m.where}`.toLowerCase();
    return (!place || m.place === place) && (!where || m.where.split(' ').includes(where)) && words.every((w) => said.includes(w));
  });
}

/** The tiles a solid piece takes when turned. */
export function lookSize(look: string, rot: Rot): { w: number; h: number } {
  const { w = 1, d = 1 } = sceneryPiece(look) ?? {};
  return rot % 2 ? { w: d, h: w } : { w, h: d };
}

/** Puts a piece down: furniture if it is solid, else decor (one of its place on a tile). */
export function placeLook(q: QuestDef, x: number, y: number, look: string, rot: Rot): { kind: 'furniture' | 'decor' } & Placed {
  if (placeOf(look) === 'solid') return { kind: 'furniture', ...placeFurniture(q, x, y, (sceneryPiece(look)?.of as FurnitureType | undefined) ?? 'fixture', { ...lookSize(look, rot), rot, look }) };
  const there = (q.decor ?? []).findIndex((o) => o.x === x && o.y === y && placeOf(o.look) === placeOf(look));
  const entry: DecorDef = { look, x, y };
  if (rot) entry.rot = rot;
  return { kind: 'decor', ...putObject(q, 'decor', there, entry) };
}

export function updateDecor(q: QuestDef, index: number, patch: Partial<DecorDef>): QuestDef {
  const o = q.decor?.[index];
  if (!o) return q;
  const next = { ...o, ...patch };
  if (!next.rot) delete next.rot;
  return putObject(q, 'decor', index, next).quest;
}
export const rotateDecor = (q: QuestDef, index: number): QuestDef => updateDecor(q, index, { rot: (((q.decor?.[index]?.rot ?? 0) + 1) % 4) as Rot });

const named = (list: readonly SceneryModel[]): Array<[string, string]> => list.map((m) => [m.id, m.name]);

/** The looks a piece of furniture may wear: those of its type (a fixture: those of none) as large as it is. */
export function furnitureLooks(f: FurnitureDef): Array<[string, string]> {
  const side = (f.rot ?? 0) % 2 === 1;
  const [w, d] = side ? [f.h ?? 1, f.w ?? 1] : [f.w ?? 1, f.h ?? 1];
  return named(PLACEABLE.filter((m) => m.place === 'solid' && m.of === (f.type === 'fixture' ? undefined : f.type) && (m.w ?? 1) === w && (m.d ?? 1) === d));
}
export const trapLooks = (type: TrapType): Array<[string, string]> => named(SCENERY_MODELS.filter((m) => m.of === type));
export function doorLooks(d: Parameters<typeof doorKind>[0]): Array<[string, string]> {
  const kind = doorKind(d);
  return kind ? named(SCENERY_MODELS.filter((m) => m.of === kind)) : [];
}

const PRESET_DOOR: Partial<Record<DoorPreset, Pick<DoorDef, 'secret' | 'stuck' | 'rune' | 'lock'>>> = { wood: {}, secret: { secret: true }, stuck: { stuck: true }, rune: { rune: true }, locked: { lock: 'iron' } };
/** The looks of the doors a preset makes. */
export const presetLooks = (preset: DoorPreset): Array<[string, string]> => {
  const d = PRESET_DOOR[preset];
  return d ? doorLooks(d) : [];
};

/** Looks a door, a trap or a piece of furniture cannot wear any more, for its kind or its size was changed. */
export function badLooks(q: QuestDef): Array<{ kind: 'door' | 'trap' | 'furniture'; index: number }> {
  const bad = <T extends { look?: string }>(kind: 'door' | 'trap' | 'furniture', list: readonly T[], may: (o: T) => ReadonlyArray<readonly [string, string]>) =>
    list.flatMap((o, index) => (o.look && !may(o).some(([id]) => id === o.look) ? [{ kind, index }] : []));
  return [...bad('door', q.doors, doorLooks), ...bad('trap', q.traps, (t) => trapLooks(t.type)), ...bad('furniture', q.furniture, furnitureLooks)];
}
/** Decor on the rock, or for a wall where there is none. */
export const badDecor = (q: QuestDef): number[] => (q.decor ?? []).flatMap((o, i) => (!isValidFloorTile(q, o.x, o.y) || (placeOf(o.look) === 'wall' && !wallBeside(q, o)) ? [i] : []));

function wallBeside(q: QuestDef, { x, y, rot = 0 }: DecorDef): boolean {
  const beside = q.map[y + [-1, 0, 1, 0][rot]]?.[x + [0, 1, 0, -1][rot]] ?? '#';
  const own = q.map[y]?.[x];
  const door = q.doors.some((d) => {
    const k = 'NESW'.indexOf(d.d);
    return (d.x === x && d.y === y && k === rot) || (d.x + [0, 1, 0, -1][k] === x && d.y + [-1, 0, 1, 0][k] === y && (k + 2) % 4 === rot);
  });
  return beside !== own && !door && !(own === '.' && beside === ',') && !(own === ',' && beside === '.');
}
