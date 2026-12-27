import { describe, expect, it } from 'vitest';
import { duplicate } from '../../editor/core/laying';
import { relink } from '../../editor/core/objects';
import { createBlankChapter, createBlankQuest } from '../../editor/core/grid';
import { canRedo, canUndo, createHistory, pushHistory, redoHistory, resetCoalesce, undoHistory } from '../../editor/core/history';
import {
  addSidequest,
  addTrigger,
  addTriggerSpawn,
  doorAtEdge,
  entitiesAtTile,
  entityAtTile,
  eraseAtTile,
  moveChest,
  moveMonster,
  movePiece,
  placeChest,
  placeFurniture,
  placeKey,
  placeMonster,
  placePiece,
  placeProp,
  placeTrap,
  removeDoor,
  removeFurniture,
  removeMonster,
  removeSidequest,
  removeTrigger,
  removeTriggerSpawn,
  rotateFurniture,
  setCompanionTile,
  setExitTile,
  setStartTile,
  toggleBridgeTile,
  toggleOrPlaceDoor,
  updateChest,
  updateDoor,
  updateKey,
  updateSidequest,
  updateTrigger,
} from '../../editor/core/ops';
import { clearTerrainOnTiles, compressTerrainRects, paintTerrainTile, terrainMapFromQuest } from '../../editor/core/terrain';

describe('editor/core/ops', () => {
  it('door placement deduplicates edges and removeDoor reindexes piece & sidequest refs', () => {
    let q = createBlankQuest();
    const res = toggleOrPlaceDoor(q, 5, 2, 'W', 'portcullis');
    q = res.quest;
    expect(res.index).toBe(0); // same edge as d1 (4,2,E)
    expect(q.doors[0].portcullis).toBe(true);
    expect(doorAtEdge(q, 4, 2, 'E')).toBe(0);

    // Link a lever to d3
    q = placePiece(q, 6, 3, 'lever', { door: 'd3' }).quest;
    expect(q.pieces![0].door).toBe('d3');

    // Removing d1 shifts d3 -> d2
    q = removeDoor(q, 0);
    expect(q.pieces![0].door).toBe('d2');

    // Update door flags cleans falsy props
    q = updateDoor(q, 0, { secret: true, stuck: false });
    expect(q.doors[0].secret).toBe(true);
    expect('stuck' in q.doors[0]).toBe(false);
  });

  it('supports CRUD for monsters, chests, furniture, traps, props, pieces, bridges, keys, and markers', () => {
    let q = createBlankQuest();

    const mRes = placeMonster(q, 7, 4, 'orc', { boss: true });
    q = mRes.quest;
    expect(q.monsters[mRes.index].boss).toBe(true);
    expect(q.monsters[mRes.index].id).toBeTruthy();
    q = moveMonster(q, mRes.index, 7, 5);
    expect(q.monsters[mRes.index].y).toBe(5);
    q = removeMonster(q, mRes.index);

    const cRes = placeChest(q, 6, 4, { gold: 120, kind: 'strongbox' });
    q = cRes.quest;
    expect(q.chests[cRes.index].locked).toBe(true);
    q = updateChest(q, cRes.index, { kind: 'ornate' });
    expect(q.chests[cRes.index].locked).toBeUndefined();

    const fRes = placeFurniture(q, 6, 7, 'bookcase', { w: 2, h: 1 });
    q = fRes.quest;
    q = rotateFurniture(q, fRes.index);
    expect(q.furniture[fRes.index].w).toBeUndefined();
    expect(q.furniture[fRes.index].h).toBe(2);
    expect(q.furniture[fRes.index].rot).toBe(1);
    q = removeFurniture(q, fRes.index);

    const tRes = placeTrap(q, 6, 3, 'glyph');
    q = tRes.quest;
    expect(q.traps[tRes.index].type).toBe('glyph');

    const pRes = placeProp(q, 6, 5, 'ward_altar');
    q = pRes.quest;
    expect(q.props![pRes.index].type).toBe('ward_altar');

    const bRes = placePiece(q, 9, 4, 'bridge');
    q = bRes.quest;
    q = toggleBridgeTile(q, bRes.index, 10, 4);
    expect(q.pieces![bRes.index].tiles).toEqual([[9, 4], [10, 4]]);
    q = toggleBridgeTile(q, bRes.index, 9, 4);
    expect(q.pieces![bRes.index].tiles).toEqual([[10, 4]]);

    q = placeKey(q, 9, 5, 'brass').quest;
    expect(q.keys![0]).toEqual({ key: 'brass', x: 9, y: 5 });

    q = setStartTile(q, 0, 1, 2);
    expect(q.start[0]).toEqual([1, 2]);
    q = setCompanionTile(q, 9, 2);
    expect(q.companion).toEqual({ x: 9, y: 2 });
    q = setExitTile(q, 14, 2); // toggles off when clicking same tile
    expect(q.exit).toBeUndefined();
  });

  it('supports triggers and sidequests CRUD', () => {
    let q = createBlankQuest();
    const tr = addTrigger(q, { id: 'ambush' });
    q = tr.quest;
    q = addTriggerSpawn(q, 'ambush', 'hound', 7, 2);
    expect(q.triggers![0].spawn).toHaveLength(1);
    q = updateTrigger(q, 0, { when: { kind: 'every', n: 3, from: 4 } });
    expect(q.triggers![0].when).toEqual({ kind: 'every', n: 3, from: 4 });
    q = removeTriggerSpawn(q, 0, 0);
    expect(q.triggers![0].spawn).toHaveLength(0);
    q = removeTrigger(q, 0);
    expect(q.triggers).toBeUndefined();

    const sq = addSidequest(q, 'rescue');
    q = sq.quest;
    q = updateSidequest(q, 0, { captive: 'corwen', gold: 80 });
    expect(q.sidequests![0].captive).toBe('corwen');
    q = removeSidequest(q, 0);
    expect(q.sidequests).toBeUndefined();
  });

  it('entityAtTile and eraseAtTile detect and remove topmost entities', () => {
    let q = createBlankQuest();
    expect(entityAtTile(q, 8, 2)).toEqual({ kind: 'monster', index: 0 });
    q = eraseAtTile(q, 8, 2);
    expect(q.monsters.find((m) => m.x === 8 && m.y === 2)).toBeUndefined();
  });

  it('terrain paint and rectangle compaction round-trip accurately', () => {
    let q = createBlankQuest();
    q = paintTerrainTile(q, 6, 3, 'water', 2);
    const map = terrainMapFromQuest(q);
    expect(map.size).toBeGreaterThanOrEqual(4);
    const rects = compressTerrainRects(map, q.map[0].length, q.map.length);
    expect(rects.length).toBeLessThanOrEqual(map.size);
    q = clearTerrainOnTiles(q, [[6, 3], [7, 3], [6, 4], [7, 4]]);
    expect(terrainMapFromQuest(q).size).toBe(0);
  });

  it('history undo/redo supports brush-stroke coalescing', () => {
    let h = createHistory(0);
    expect(canUndo(h)).toBe(false);
    h = pushHistory(h, 1, { coalesceKey: 'stroke' });
    h = pushHistory(h, 2, { coalesceKey: 'stroke' });
    h = pushHistory(h, 3, { coalesceKey: 'stroke' });
    expect(h.past).toEqual([0]);
    expect(h.present).toBe(3);

    h = resetCoalesce(h);
    h = pushHistory(h, 4);
    expect(h.past).toEqual([0, 3]);

    h = undoHistory(h);
    expect(h.present).toBe(3);
    expect(canRedo(h)).toBe(true);
    h = redoHistory(h);
    expect(h.present).toBe(4);
  });

  it('supports duplicating, movePiece, bridge chasm clear, rack auto-gear, updateKey, and sidequest sync', () => {
    let q = createBlankQuest();
    q = paintTerrainTile(q, 9, 4, 'chasm', 1);
    const bRes = placePiece(q, 9, 4, 'bridge');
    q = bRes.quest;
    expect(terrainMapFromQuest(q).get('9,4')).toBeUndefined();
    q = movePiece(q, bRes.index, 8, 4);
    expect(q.pieces![bRes.index].x).toBe(8);

    const kRes = placeKey(q, 7, 2, 'iron');
    q = updateKey(kRes.quest, kRes.index, { key: 'brass' });
    expect(q.keys![kRes.index].key).toBe('brass');

    const cRes = placeChest(q, 6, 4, { gold: 20 });
    q = updateChest(cRes.quest, cRes.index, { kind: 'rack' });
    expect(q.chests[cRes.index].gear).toBe(true);

    const sqRes = addSidequest(q, 'relic');
    q = updateSidequest(sqRes.quest, sqRes.index, { x: 6, y: 4 });
    q = moveChest(q, cRes.index, 7, 4);
    expect(q.sidequests![sqRes.index].x).toBe(7);

    const dup = duplicate({ ...createBlankChapter(), quest: q }, { kind: 'monster', index: 0 });
    expect(dup.chapter!.quest.monsters.length).toBe(q.monsters.length + 1);
    expect(entitiesAtTile(q, q.monsters[0].x, q.monsters[0].y).length).toBeGreaterThanOrEqual(1);
  });

  it('renumbers the braziers a side quest names, and keeps a name it does not know for the checks to show', () => {
    const q = { ...createBlankQuest(), sidequests: [{ id: 's', kind: 'braziers' as const, x: 1, y: 1, gold: 10, braziers: ['f0', 'f2', 'odd'] }] };
    const next = relink(q, (i) => i, (i) => (i === 0 ? undefined : i - 1));
    expect(next.sidequests![0].braziers).toEqual(['f1', 'odd']);
  });
});
