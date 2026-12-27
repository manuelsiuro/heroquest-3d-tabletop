// The open air's own things: the people to talk to, and the scenery on the rock tiles.

import { FOLK_IDS, type Condition, type FolkId } from '../../src/content/world/folk';
import { DIR_OF, furnitureTiles } from '../../src/engine/board';
import { DX, DY, type FolkDef, type QuestDef, type SceneryDef, type SceneryKind } from '../../src/engine/types';
import { SCENERY_CATALOG } from './catalog';
import { setTiles } from './digging';
import { isFloorChar, isValidFloorTile, mapSize, takenTiles } from './grid';
import { SCENERY_MAX } from '../../src/scenario/pack';

// ---------------------------------------------------------------- villagers

/** Everybody stands on a board once at most: these are still free. */
export const freeFolk = (q: QuestDef): FolkId[] => FOLK_IDS.filter((id) => !q.folk?.some((f) => f.id === id));

/** Places a villager, or brings them over when they stand on the board already. One who stood on the tile makes way. */
export function placeFolk(q: QuestDef, x: number, y: number, id: FolkId): { quest: QuestDef; index: number } {
  const old = q.folk?.find((f) => f.id === id);
  const folk = (q.folk ?? []).filter((f) => f.id !== id && !(f.x === x && f.y === y));
  return { quest: { ...q, folk: [...folk, { ...old, id, x, y }] }, index: folk.length };
}

/** A condition without its empty lists, or none at all. */
export function tidyCondition(when: Condition | undefined): Condition | undefined {
  const has = when?.has?.filter(Boolean);
  const not = when?.not?.filter(Boolean);
  if (!has?.length && !not?.length) return undefined;
  return { ...(has?.length ? { has } : {}), ...(not?.length ? { not } : {}) };
}

/** A condition in words: "if won:gate, not if met:odo". */
export const conditionText = (when: Condition): string =>
  [when.has?.length ? `if ${when.has.join(' and ')}` : '', when.not?.length ? `not if ${when.not.join(' or ')}` : ''].filter(Boolean).join(', ');

export function updateFolk(q: QuestDef, index: number, patch: Partial<FolkDef>): QuestDef {
  const folk = q.folk ?? [];
  if (!folk[index]) return q;
  const next: FolkDef = { ...folk[index], ...patch };
  if (folk.some((f, i) => i !== index && f.id === next.id)) return q;
  if (!next.name) delete next.name;
  next.when = tidyCondition(next.when);
  if (!next.when) delete next.when;
  return { ...q, folk: folk.map((f, i) => (i === index ? next : f)) };
}

export const moveFolk = (q: QuestDef, index: number, x: number, y: number): QuestDef => (isValidFloorTile(q, x, y) ? updateFolk(q, index, { x, y }) : q);

export function removeFolk(q: QuestDef, index: number): QuestDef {
  const folk = (q.folk ?? []).filter((_, i) => i !== index);
  return { ...q, folk: folk.length ? folk : undefined };
}

// ---------------------------------------------------------------- peace

/** A peaceful place is left, not won: its objective is the way out. */
export function setPeaceful(q: QuestDef, on: boolean): QuestDef {
  const { peaceful: _, ...rest } = q;
  return on ? { ...rest, peaceful: true, objective: { kind: 'escape' } } : rest;
}

// ---------------------------------------------------------------- scenery

const key = (x: number, y: number) => `${x},${y}`;

/** The tiles somebody or something needs as floor: what stands on them, and both sides of a door. */
function neededFloor(q: QuestDef): Set<string> {
  const out = takenTiles(q);
  for (const d of q.doors) {
    out.add(key(d.x, d.y));
    out.add(key(d.x + DX[DIR_OF[d.d]], d.y + DY[DIR_OF[d.d]]));
  }
  return out;
}

/** Whether a plot lies in the open: more floor than rock around it. */
function inTheOpen(q: QuestDef, s: SceneryDef): boolean {
  let n = 0;
  for (let y = s.y - 1; y <= s.y + (s.h ?? 1); y++)
    for (let x = s.x - 1; x <= s.x + (s.w ?? 1); x++) {
      if (x >= s.x && y >= s.y && x < s.x + (s.w ?? 1) && y < s.y + (s.h ?? 1)) continue;
      n += isValidFloorTile(q, x, y) ? 1 : -1;
    }
  return n > 0;
}

/** The map with the plots of these pieces, where they lie in the open, made ground again: they are about to go. */
export function openPlots(q: QuestDef, indexes: readonly number[]): QuestDef {
  const going = new Set(indexes);
  const others = new Set((q.scenery ?? []).flatMap((s, i) => (going.has(i) ? [] : furnitureTiles(s).map(([x, y]) => key(x, y)))));
  const { w, h } = mapSize(q);
  const left = indexes.flatMap((i) => (q.scenery?.[i] && inTheOpen(q, q.scenery[i]) ? furnitureTiles(q.scenery[i]) : []));
  return setTiles(q, left.filter(([x, y]) => x > 0 && y > 0 && x < w - 1 && y < h - 1 && !others.has(key(x, y))).map(([x, y]) => [x, y, '.'] as const));
}

/** Gives these pieces the rock they need: free floor under them becomes rock. Or why one of them cannot stand. */
export function seatScenery(q: QuestDef, indexes: readonly number[]): { quest: QuestDef; reason?: undefined } | { quest?: undefined; reason: string } {
  if (!indexes.length) return { quest: q };
  const needed = neededFloor(q);
  const own = new Set(indexes);
  const taken = new Set((q.scenery ?? []).flatMap((s, i) => (own.has(i) ? [] : furnitureTiles(s).map(([x, y]) => key(x, y)))));
  for (const index of indexes) {
    const plot = furnitureTiles(q.scenery![index]);
    const bad = plot.find(([x, y]) => q.map[y]?.[x] === undefined || taken.has(key(x, y)) || (isFloorChar(q.map[y][x]) && needed.has(key(x, y))));
    if (bad) return { reason: `${SCENERY_CATALOG[q.scenery![index].kind].label} has no room at (${bad[0]}, ${bad[1]}).` };
    for (const [x, y] of plot) taken.add(key(x, y));
  }
  return { quest: setTiles(q, indexes.flatMap((i) => furnitureTiles(q.scenery![i]).map(([x, y]) => [x, y, '#'] as const))) };
}

/**
 * Stands a piece of scenery on the map in place of the one at `index` (one more past the end). It needs rock: free
 * floor under it becomes rock, and a plot it leaves in the open becomes ground again, so a house can be
 * moved about a meadow. Null when it would leave the map, or cover another piece or something that needs the floor.
 */
function standScenery(q: QuestDef, index: number, next: SceneryDef): QuestDef | null {
  const list = q.scenery ?? [];
  const scenery = list[index] ? list.map((s, i) => (i === index ? next : s)) : [...list, next];
  return seatScenery({ ...openPlots(q, [index]), scenery }, [index]).quest ?? null;
}

const tidy = (s: SceneryDef): SceneryDef => {
  const next = { ...s };
  if ((next.w ?? 1) <= 1) delete next.w;
  if ((next.h ?? 1) <= 1) delete next.h;
  if (!next.face || next.face === 'S') delete next.face;
  return next;
};

/** Stands a new piece with its corner on a tile, or changes the one that stands there, where it stands. Null: no room. */
export function placeScenery(
  q: QuestDef,
  x: number,
  y: number,
  kind: SceneryKind,
  opts: Pick<SceneryDef, 'w' | 'h' | 'face'> = {}
): { quest: QuestDef; index: number } | null {
  const list = q.scenery ?? [];
  const hit = list.findIndex((s) => furnitureTiles(s).some(([sx, sy]) => sx === x && sy === y));
  const index = hit < 0 ? list.length : hit;
  const at = list[hit] ?? { x, y };
  const quest = standScenery(q, index, tidy({ kind, x: at.x, y: at.y, ...opts }));
  return quest && { quest, index };
}

/** The same quest when there is no room for the change. */
export function updateScenery(q: QuestDef, index: number, patch: Partial<SceneryDef>): QuestDef {
  const cur = q.scenery?.[index];
  if (!cur) return q;
  const size = (n: number | undefined) => Math.max(1, Math.min(SCENERY_MAX, Math.round(n ?? 1)));
  const next = { ...cur, ...patch };
  return standScenery(q, index, tidy({ ...next, w: size(next.w), h: size(next.h) })) ?? q;
}

export const moveScenery = (q: QuestDef, index: number, x: number, y: number): QuestDef => updateScenery(q, index, { x, y });

const TURN = { S: 'W', W: 'N', N: 'E', E: 'S' } as const;

/** A quarter turn clockwise: the front and the plot turn together. */
export const turned = (s: Pick<SceneryDef, 'w' | 'h' | 'face'>): Pick<SceneryDef, 'w' | 'h' | 'face'> => ({ w: s.h, h: s.w, face: TURN[s.face ?? 'S'] });

export const rotateScenery = (q: QuestDef, index: number): QuestDef => (q.scenery?.[index] ? updateScenery(q, index, turned(q.scenery[index])) : q);

/** The scenery goes, the rock it stood on stays (or becomes ground again, in the open). */
export function removeScenery(q: QuestDef, index: number): QuestDef {
  if (!q.scenery?.[index]) return q;
  const scenery = q.scenery.filter((_, i) => i !== index);
  return { ...openPlots(q, [index]), scenery: scenery.length ? scenery : undefined };
}

/** The nearest place to (ox, oy) where a piece could stand, on rock alone if there is any near. */
function nearestStand(q: QuestDef, index: number, s: SceneryDef): QuestDef | null {
  const { w, h } = mapSize(q);
  const spots = Array.from({ length: w * h }, (_, i): [number, number] => [i % w, Math.floor(i / w)])
    .filter(([x, y]) => x !== s.x || y !== s.y)
    .sort((a, b) => Math.abs(a[0] - s.x) + Math.abs(a[1] - s.y) - Math.abs(b[0] - s.x) - Math.abs(b[1] - s.y));
  const onRock = (x: number, y: number) => furnitureTiles({ ...s, x, y }).every(([tx, ty]) => !isValidFloorTile(q, tx, ty));
  for (const rock of [true, false])
    for (const [x, y] of spots) {
      if (x + (s.w ?? 1) > w || y + (s.h ?? 1) > h || onRock(x, y) !== rock) continue;
      const done = standScenery(q, index, { ...s, x, y });
      if (done) return done;
    }
  return null;
}

/** The pieces that do not stand on free rock of their own. */
export function badScenery(q: QuestDef): number[] {
  const built = new Set<string>();
  return (q.scenery ?? []).flatMap((s, i) => {
    const { w, h } = mapSize(q);
    const bad = furnitureTiles(s).some(([x, y]) => x < 0 || y < 0 || x >= w || y >= h || isValidFloorTile(q, x, y) || built.has(key(x, y)));
    for (const [x, y] of furnitureTiles(s)) built.add(key(x, y));
    return bad ? [i] : [];
  });
}

/** Gives every such piece its rock, where it stands or at the nearest place with room. */
export function settleScenery(q: QuestDef): QuestDef {
  let next = q;
  for (const i of badScenery(q)) {
    const s = next.scenery![i];
    next = standScenery(next, i, s) ?? nearestStand(next, i, s) ?? next;
  }
  return next;
}
