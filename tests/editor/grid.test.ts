import { describe, expect, it } from 'vitest';
import { validateQuest } from '../../src/engine/validate';
import {
  autoCropMap,
  createBlankChapter,
  createBlankQuest,
  createBlankScenario,
  floodFillTile,
  isRoomChar,
  mapSize,
  nextFreeRoomLetter,
  paintRect,
  paintTile,
  pruneUnusedThemes,
  renameRoomLetter,
  resizeMap,
  shiftMap,
  stampRoomShape,
  usedRoomLetters,
} from '../../editor/core/grid';

describe('editor/core/grid', () => {
  it('createBlankQuest produces a valid quest with zero engine errors', () => {
    const q = createBlankQuest();
    expect(validateQuest(q)).toEqual([]);
    expect(mapSize(q)).toEqual({ w: 17, h: 11 });
    expect(usedRoomLetters(q)).toEqual(['A', 'B', 'C']);
  });

  it('createBlankQuest supports custom dimensions and remains valid', () => {
    const q = createBlankQuest({ id: 'big_room', order: 2, w: 23, h: 13 });
    expect(q.id).toBe('big_room');
    expect(q.order).toBe(2);
    expect(mapSize(q)).toEqual({ w: 23, h: 13 });
    expect(validateQuest(q)).toEqual([]);
  });

  it('createBlankScenario wraps a valid blank chapter', () => {
    const pack = createBlankScenario();
    expect(pack.version).toBe(1);
    expect(pack.chapters).toHaveLength(1);
    expect(validateQuest(pack.chapters[0].quest)).toEqual([]);
    expect(createBlankChapter('ch2', 1).quest.order).toBe(1);
  });

  it('paintTile paints with brush size and assigns room theme', () => {
    const q0 = createBlankQuest();
    const q1 = paintTile(q0, 8, 5, 'D', 1, 'forge');
    expect(q1.map[5][8]).toBe('D');
    expect(q1.themes.D).toBe('forge');

    const q2 = paintTile(q0, 8, 5, 'E', 3, 'library');
    expect(q2.map[4][7]).toBe('E');
    expect(q2.map[6][9]).toBe('E');
    expect(q2.themes.E).toBe('library');
  });

  it('paintRect fills rectangular regions immutably', () => {
    const q0 = createBlankQuest();
    const q1 = paintRect(q0, 5, 7, 3, 9, 'Z', 'throne');
    expect(q1.map[7][3]).toBe('Z');
    expect(q1.map[9][5]).toBe('Z');
    expect(q1.themes.Z).toBe('throne');
    expect(q0.map[7][3]).not.toBe('Z');
  });

  it('stampRoomShape uses real roomShapes masks', () => {
    const q0 = createBlankQuest({ w: 21, h: 15 });
    const q1 = stampRoomShape(q0, 10, 7, 'circle', 7, 7, 0, 'D', 'shrine');
    expect(q1.map[7][10]).toBe('D');
    expect(q1.themes.D).toBe('shrine');
    // Corners of 7x7 circle mask should remain untouched
    expect(q1.map[4][7]).toBe(q0.map[4][7]);
  });

  it('floodFillTile fills contiguous matching region only', () => {
    const q0 = createBlankQuest();
    const q1 = floodFillTile(q0, 1, 1, 'F', 'forge');
    expect(q1.map[1][1]).toBe('F');
    expect(q1.map[5][4]).toBe('F');
    // Room B stays untouched
    expect(q1.map[1][13]).toBe('B');
    expect(q1.themes.F).toBe('forge');
  });

  it('nextFreeRoomLetter, renameRoomLetter, and pruneUnusedThemes work cleanly', () => {
    const q0 = createBlankQuest();
    expect(nextFreeRoomLetter(q0)).toBe('D');

    const renamed = renameRoomLetter(q0, 'C', 'X');
    expect(usedRoomLetters(renamed)).toEqual(['A', 'B', 'X']);
    expect(renamed.themes.X).toBe('cell');
    expect(renamed.themes.C).toBeUndefined();

    const withUnused = { ...renamed, themes: { ...renamed.themes, Z: 'forge' as const } };
    const pruned = pruneUnusedThemes(withUnused);
    expect(pruned.themes.Z).toBeUndefined();
    expect(pruned.themes.X).toBe('cell');
  });

  it('resizeMap supports nw, center, and se anchors and shifts entities accurately', () => {
    const q0 = createBlankQuest();
    const qCenter = resizeMap(q0, 21, 15, { anchor: 'center' });
    expect(mapSize(qCenter)).toEqual({ w: 21, h: 15 });
    expect(qCenter.start[0]).toEqual([q0.start[0][0] + 2, q0.start[0][1] + 2]);
    expect(validateQuest(qCenter)).toEqual([]);

    const qSe = resizeMap(q0, 19, 13, { anchor: 'se' });
    expect(qSe.exit).toEqual([q0.exit![0] + 2, q0.exit![1] + 2]);
    expect(validateQuest(qSe)).toEqual([]);
  });

  it('shiftMap shifts map, doors, monsters, chests, and remains valid', () => {
    const q0 = createBlankQuest();
    const q1 = shiftMap(q0, 1, 0);
    expect(q1.doors[0].x).toBe(q0.doors[0].x + 1);
    expect(q1.monsters[0].x).toBe(q0.monsters[0].x + 1);
    expect(validateQuest(q1)).toEqual([]);
  });

  it('generates unique scenario IDs, rejects unsafe room chars, and syncs roomShapes', () => {
    const p1 = createBlankScenario();
    const p2 = createBlankScenario();
    expect(p1.id).not.toBe(p2.id);

    expect(isRoomChar('A')).toBe(true);
    expect(isRoomChar("'")).toBe(false);
    expect(isRoomChar('\\')).toBe(false);
    expect(isRoomChar('"')).toBe(false);
    expect(isRoomChar('\n')).toBe(false);

    const q = { ...createBlankQuest(), roomShapes: { A: 'rect' as const, B: 'rect' as const, C: 'rect' as const } };
    const painted = paintTile(q, 7, 3, 'D', 1, 'forge');
    expect(painted.roomShapes?.D).toBe('rect');
  });

  it('autoCropMap trims excess rock borders and resizeMap clips border doors & rebases bridges', () => {
    const q0 = createBlankQuest();
    const big = resizeMap(q0, 25, 19, { anchor: 'center' });
    const cropped = autoCropMap(big, 1);
    expect(mapSize(cropped)).toEqual({ w: 17, h: 11 });
    expect(validateQuest(cropped)).toEqual([]);

    const withBridge = {
      ...q0,
      pieces: [{ type: 'bridge' as const, x: 0, y: 2, tiles: [[0, 2], [1, 2]] as Array<[number, number]> }],
      doors: [{ x: 0, y: 2, d: 'W' as const }, ...q0.doors],
    };
    const shifted = shiftMap(withBridge, -1, 0);
    // Out-of-bounds door half-edge is dropped; bridge rebases to surviving tile [0,2]
    expect(shifted.doors.every((d) => d.x >= 0)).toBe(true);
    expect(shifted.pieces?.[0].tiles).toEqual([[0, 2]]);
    expect(shifted.pieces?.[0].x).toBe(0);
  });
});
