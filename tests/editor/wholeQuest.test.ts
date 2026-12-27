import { describe, expect, it } from 'vitest';
import { validateQuest } from '../../src/engine/validate';
import { createBlankChapter, createBlankQuest, fillStarts, resizeMap } from '../../editor/core/grid';
import { countObjects } from '../../editor/core/objects';
import {
  addSidequest,
  addTrigger,
  moveCompanion,
  moveExit,
  moveStart,
  placeChest,
  placeMonster,
  placePiece,
  placeTrader,
  removeFurniture,
  setCompanionTile,
  updateDoor,
  updateSidequest,
} from '../../editor/core/ops';
import { applyQuickFix, diagnoseChapter } from '../../editor/core/validate';

describe('editor operations keep the quest whole', () => {
  it('moves the start, the exit and the companion on floor only, and the rescue with the companion', () => {
    let q = setCompanionTile(createBlankQuest(), 9, 2);
    q = addSidequest(q, 'rescue').quest;
    q = moveCompanion(q, 8, 7);
    expect(q.companion).toEqual({ x: 8, y: 7 });
    expect(q.sidequests![0]).toMatchObject({ x: 8, y: 7 });
    expect(moveCompanion(q, 0, 0)).toBe(q);
    expect(moveCompanion(q, 8, 7).companion).toEqual({ x: 8, y: 7 }); // the same tile again does not remove it
    expect(moveExit(q, 0, 0)).toBe(q);
    expect(moveExit(q, 14, 2).exit).toEqual([14, 2]);
    expect(moveStart(q, 1, 0, 0)).toBe(q);
    expect(moveStart(q, 1, 1, 2).start[1]).toEqual([1, 2]);
  });

  it('unlinks what worked a door that is now an ordinary one', () => {
    let q = updateDoor(createBlankQuest(), 1, { portcullis: true });
    q = placePiece(q, 6, 3, 'lever', { door: 'd2' }).quest;
    q = updateSidequest(addSidequest(q, 'braziers').quest, 0, { vault: 'd2', braziers: ['f0'] });
    const open = updateDoor(q, 1, { portcullis: undefined });
    expect('door' in open.pieces![0] || 'vault' in open.sidequests![0]).toBe(false);
    expect(updateDoor(q, 1, { toughness: 3 }).pieces![0].door).toBe('d2');
    expect('braziers' in removeFurniture(q, 0).sidequests![0]).toBe(false);
  });

  it('cuts nothing without saying so, and gives the heroes cut off a free tile near by', () => {
    let q = createBlankQuest();
    q = placePiece(q, 15, 8, 'barrel').quest;
    q = placeTrader(q, 14, 7, 'smith').quest;
    q = addTrigger(q, { spawn: [{ type: 'orc', x: 15, y: 3 }] }).quest;
    q = { ...q, props: [{ id: 'altar', type: 'ward_altar', x: 15, y: 9 }], keys: [{ key: 'iron', x: 13, y: 5 }] };
    const small = resizeMap(q, 12, 11);
    // a door, a monster, a chest, a brazier, the exit, and the five above
    expect(countObjects(q) - countObjects(small)).toBe(10);
    expect(small).toMatchObject({ traders: undefined, props: undefined, keys: undefined, pieces: undefined });

    // from the east side the start room goes: the heroes land on free tiles
    let busy = placeMonster(createBlankQuest(), 12, 2, 'orc').quest;
    busy = placeChest(busy, 13, 2).quest;
    const cut = resizeMap(busy, 9, 11, { anchor: 'se' });
    expect(cut.start).toHaveLength(4);
    expect(validateQuest(cut).filter((m) => m.includes('start'))).toEqual([]);
    expect(validateQuest(fillStarts({ ...createBlankQuest(), start: [[1, 3]] }))).toEqual([]);
  });

  it('moves a badly placed trader even when the quest has other faults', () => {
    const ch = createBlankChapter();
    ch.quest = placeTrader({ ...ch.quest, doors: ch.quest.doors.slice(0, 1) }, 0, 0, 'smith').quest; // the exit is cut off
    const others = validateQuest({ ...ch.quest, traders: undefined });
    expect(others.some((m) => m.includes('unreachable'))).toBe(true);
    const fixed = applyQuickFix(ch, 'move-traders');
    expect(validateQuest(fixed.quest)).toEqual(others);
    expect(diagnoseChapter(fixed).some((i) => i.fixId === 'move-traders')).toBe(false);
  });

  it('a fix with nothing to do leaves the chapter as it is', () => {
    const ch = createBlankChapter();
    for (const fix of ['move-traders', 'prune-unused-themes', 'fill-missing-starts', 'clear-chasm-conflicts'] as const) expect(applyQuickFix(ch, fix), fix).toBe(ch);
  });
});
