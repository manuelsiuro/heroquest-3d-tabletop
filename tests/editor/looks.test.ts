// The editor's dungeon scenery: placing it, turning it with the map, its faults and their fixes.
import { describe, expect, it } from 'vitest';
import { createBlankQuest } from '../../editor/core/grid';
import { badDecor, badLooks, BELONGS, doorLooks, findLooks, furnitureLooks, PLACEABLE, placeLook, rotateDecor, trapLooks, updateDecor } from '../../editor/core/looks';
import { mirrored, quarterTurn, turnMap } from '../../editor/core/objects';
import { entitiesAtTile, eraseAtTile, moveEntity, toggleOrPlaceDoor, updateFurniture } from '../../editor/core/ops';
import { sampleTile } from '../../editor/core/eyedropper';
import { isOwnModel, SCENERY_MODELS } from '../../src/content/scenery';
import { readQuest } from '../../src/scenario/questSchema';
import type { QuestDef } from '../../src/engine/types';

const room = (): QuestDef => ({ ...createBlankQuest(), map: ['#######', '#AAAAA#', '#AAAAA#', '#AAAAA#', '#######'], themes: { A: 'crypt' }, doors: [], furniture: [], traps: [], monsters: [], chests: [], start: [[1, 3], [2, 3], [3, 3], [4, 3]], exit: [5, 3] });

describe('dungeon scenery in the editor', () => {
  it('puts solid pieces down as furniture of their kind and size, the rest as decor', () => {
    const tomb = placeLook(room(), 1, 1, 'knight_tomb', 1);
    expect(tomb.quest.furniture).toEqual([{ type: 'sarcophagus', x: 1, y: 1, h: 2, rot: 1, look: 'knight_tomb' }]);
    expect(placeLook(room(), 1, 1, 'crystal_giant', 0).quest.furniture[0].type).toBe('fixture');
    const { quest } = placeLook(tomb.quest, 3, 1, 'mounted_stag', 0);
    expect(quest.decor).toEqual([{ look: 'mounted_stag', x: 3, y: 1 }]);
    // one of its place on a tile, but a lantern may hang over it
    expect(placeLook(quest, 3, 1, 'burial_niche', 0).quest.decor).toHaveLength(1);
    const both = placeLook(quest, 3, 1, 'hanging_lantern', 0).quest;
    expect(both.decor).toHaveLength(2);
    expect(entitiesAtTile(both, 3, 1)).toHaveLength(2);
    expect(eraseAtTile(eraseAtTile(both, 3, 1), 3, 1).decor).toBeUndefined();
  });

  it('is read back from a file, and refuses what it does not know', () => {
    const { quest } = placeLook(placeLook(room(), 1, 1, 'knight_tomb', 0).quest, 3, 1, 'mounted_stag', 0);
    const read = readQuest(JSON.parse(JSON.stringify(quest)));
    expect(read).toMatchObject({ quest: { decor: quest.decor } });
    expect(readQuest({ ...JSON.parse(JSON.stringify(quest)), decor: [{ look: 'nonsense', x: 1, y: 1 }] })).toHaveProperty('error');
  });

  it('turns with the map, its back to the same wall', () => {
    const q = placeLook(room(), 2, 1, 'mounted_stag', 0).quest;
    expect(turnMap(q, quarterTurn(5), 5, 7).decor).toEqual([{ look: 'mounted_stag', x: 3, y: 2, rot: 1 }]);
    const east = updateDecor(q, 0, { x: 5, rot: 1 });
    expect(turnMap(east, mirrored(7), 7, 5).decor).toEqual([{ look: 'mounted_stag', x: 1, y: 1, rot: 3 }]);
    expect(rotateDecor(updateDecor(q, 0, { rot: 3 }), 0).decor![0].rot).toBeUndefined();
  });

  it('moves on the floor only, and is taken up by the eyedropper', () => {
    const q = placeLook(room(), 2, 1, 'mounted_stag', 0).quest;
    expect(moveEntity(q, { kind: 'decor', index: 0 }, 0, 0)).toBe(q);
    expect(moveEntity(q, { kind: 'decor', index: 0 }, 4, 1).decor![0].x).toBe(4);
    expect(sampleTile(q, 2, 1)).toMatchObject({ tool: 'decor', opts: { look: 'mounted_stag', lookRot: 0 } });
  });

  it('tells a wall piece without a wall, and a look made for another kind', () => {
    const q = placeLook(room(), 2, 2, 'mounted_stag', 0).quest;
    expect(badDecor(q)).toEqual([0]);
    expect(badDecor(updateDecor(q, 0, { y: 1 }))).toEqual([]);
    const tomb = placeLook(room(), 1, 1, 'knight_tomb', 0).quest;
    expect(badLooks(tomb)).toEqual([]);
    expect(badLooks(updateFurniture(tomb, 0, { w: 1 }))).toEqual([{ kind: 'furniture', index: 0 }]);
    const { quest } = toggleOrPlaceDoor(room(), 1, 1, 'N', 'wood', 'iron', 'door_crypt');
    expect(quest.doors[0].look).toBe('door_crypt');
    // the same again takes it away; another look only changes it
    expect(toggleOrPlaceDoor(quest, 1, 1, 'N', 'wood', 'iron', 'door_bone').quest.doors).toHaveLength(1);
    expect(toggleOrPlaceDoor(quest, 1, 1, 'N', 'wood', 'iron', 'door_crypt').quest.doors).toHaveLength(0);
    expect(badLooks({ ...quest, doors: [{ ...quest.doors[0], stuck: true }] })).toEqual([{ kind: 'door', index: 0 }]);
  });

  it('offers every piece somewhere, and finds it by name, place and room', () => {
    const offered = new Set([...PLACEABLE.map((m) => m.id)]);
    for (const d of [{}, { secret: true }, { stuck: true }, { rune: true }, { lock: 'iron' }]) doorLooks(d).forEach(([id]) => offered.add(id));
    for (const t of ['pit', 'spear', 'glyph'] as const) trapLooks(t).forEach(([id]) => offered.add(id));
    expect(SCENERY_MODELS.filter((m) => !isOwnModel(m) && !offered.has(m.id))).toEqual([]);
    expect(findLooks('knight tomb', '', '').map((m) => m.id)).toEqual(['knight_tomb']);
    for (const [where] of BELONGS) expect(findLooks('', '', where).length, where).toBeGreaterThan(0);
    expect(findLooks('', 'wall', 'library').every((m) => m.place === 'wall')).toBe(true);
    expect(furnitureLooks({ type: 'sarcophagus', x: 0, y: 0, w: 2 }).map(([id]) => id)).toContain('knight_tomb');
  });
});
