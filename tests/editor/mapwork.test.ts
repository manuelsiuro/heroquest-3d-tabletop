import { describe, expect, it } from 'vitest';
import { generateFloor } from '../../src/content/delve/generate';
import { QUESTS } from '../../src/content/quests';
import type { QuestDef } from '../../src/engine/types';
import { validateQuest } from '../../src/engine/validate';
import { describeStep } from '../../editor/core/describe';
import { corridorWay, digWay, doorsToNeighbours, joinRooms, lineTiles, wallOff } from '../../editor/core/digging';
import { copyOf, parseFragment } from '../../editor/core/fragment';
import { duplicate, lay, misfit } from '../../editor/core/laying';
import { createBlankChapter, createBlankQuest, createBlankScenario, mapSize, relayMap, resizeSides } from '../../editor/core/grid';
import { createHistory, jumpHistory, pushHistory } from '../../editor/core/history';
import { measure, sightFrom } from '../../editor/core/measuring';
import { inTurn, lockIds, mirrored, objectOf, quarterTurn, shiftBy } from '../../editor/core/objects';
import { eraseAtTile, placeMonster, placePiece, toggleOrPlaceDoor, updatePiece } from '../../editor/core/ops';
import { outline } from '../../editor/core/outline';
import { presentIn, replaceType } from '../../editor/core/replace';
import { allAlike, moveObjects, objectsIn, objectsInRoom, removeObjects, renameObject, selectionOf, toggled, turnArea } from '../../editor/core/selecting';
import type { ScenarioChapter } from '../../src/scenario/pack';
import { storyPack } from '../fixtures/storyPack';

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const chapterOf = (quest: QuestDef): ScenarioChapter => ({ ...createBlankChapter(quest.id), quest });
const floors = (['long', 'vast', 'huge', 'shapes'] as const).map((size, i) => generateFloor({ size, floors: 3, floor: 1, seed: 11 + i }));

/** The blank quest with a lever for a portcullis, a side quest's braziers and a boss. */
function wired(): QuestDef {
  let q = createBlankQuest();
  q = toggleOrPlaceDoor(q, 4, 2, 'E', 'portcullis').quest;
  q = placePiece(q, 1, 5, 'lever', { door: 'd1' }).quest;
  q = placeMonster(q, 13, 5, 'orc', { boss: true }).quest;
  return { ...q, objective: { kind: 'slay', target: 'boss_orc' }, sidequests: [{ id: 'q1', kind: 'braziers', x: 14, y: 9, gold: 1, braziers: ['f0', 'f2'], vault: 'd3' }] };
}

describe('turning the whole map', () => {
  const quests = [...QUESTS, ...floors];
  it('keeps every campaign quest and generated floor valid, four quarters or two mirrors giving it back', () => {
    for (const q of quests) {
      const { w, h } = mapSize(q);
      const faults = validateQuest(q);
      const right = relayMap(q, quarterTurn(h), h, w);
      expect(validateQuest(right), q.id).toHaveLength(faults.length);
      const flipped = relayMap(q, mirrored(w), w, h);
      expect(validateQuest(flipped), q.id).toHaveLength(faults.length);
      let back = right;
      for (let i = 0; i < 3; i++) back = relayMap(back, quarterTurn(mapSize(back).h), mapSize(back).h, mapSize(back).w);
      const twice = relayMap(flipped, mirrored(w), w, h);
      for (const same of [back, twice]) {
        expect(same.map).toEqual(q.map.map((r) => r.padEnd(w, '#')));
        expect(same.doors).toEqual(q.doors);
        expect(same.furniture).toEqual(q.furniture.map((f) => plain({ ...f, w: f.w === 1 ? undefined : f.w, h: f.h === 1 ? undefined : f.h, rot: f.rot || undefined })));
        expect(same.pieces ?? []).toEqual(q.pieces ?? []);
        expect(same.monsters).toEqual(q.monsters);
      }
    }
  });

  it('turns villagers and houses too', () => {
    const q: QuestDef = { ...createBlankQuest(), folk: [{ id: 'reeve', x: 2, y: 5 }], scenery: [{ kind: 'inn', x: 6, y: 1, w: 3, h: 1, face: 'S' }] };
    const next = relayMap(q, quarterTurn(11), 11, 17);
    expect(next.folk).toEqual([{ id: 'reeve', x: 5, y: 2 }]);
    expect(next.scenery).toEqual([{ kind: 'inn', x: 9, y: 6, h: 3, face: 'W' }]);
  });

  it('grows and cuts each side by itself', () => {
    const q = createBlankQuest();
    const wide = resizeSides(q, { left: 2, top: 1, right: 0, bottom: 3 });
    expect(mapSize(wide)).toEqual({ w: 19, h: 15 });
    expect(wide.exit).toEqual([16, 3]);
    expect(validateQuest(wide)).toEqual([]);
    expect(plain(resizeSides(wide, { left: -2, top: -1, right: 0, bottom: -3 }))).toEqual(plain(q));
  });
});

describe('several objects at once', () => {
  it('are picked in a rectangle, a room, by likeness, and one by one', () => {
    const q = createBlankQuest();
    expect(objectsIn(q, { x: 12, y: 1, w: 4, h: 9 }).map((r) => r.kind).sort()).toEqual(['chest', 'exit', 'furniture', 'monster']);
    expect(objectsInRoom(q, 'C').map((r) => r.kind)).toEqual(['furniture']);
    // both its sides must be inside
    expect(objectsIn(q, { x: 0, y: 0, w: 6, h: 5 }).filter((r) => r.kind === 'door')).toEqual([{ kind: 'door', index: 0 }]);
    expect(allAlike(q, { kind: 'furniture', index: 0 })).toEqual([{ kind: 'furniture', index: 0 }, { kind: 'furniture', index: 2 }]);
    const two = toggled(q, { kind: 'monster', index: 0 }, { kind: 'exit' });
    expect(two).toEqual({ kind: 'many', items: [{ kind: 'monster', index: 0 }, { kind: 'exit' }] });
    expect(toggled(q, two, { kind: 'exit' })).toEqual({ kind: 'monster', index: 0 });
    expect(selectionOf([])).toEqual({ kind: 'none' });
  });

  it('move together or not at all, and doors stay in their walls', () => {
    const q = createBlankQuest();
    const items = objectsIn(q, { x: 12, y: 1, w: 4, h: 9 });
    const res = moveObjects(q, [...items, { kind: 'door', index: 1 }], shiftBy(0, -1));
    expect(res.reason).toMatch(/rock/);
    const some = items.filter((r) => r.kind === 'monster' || r.kind === 'chest');
    const moved = moveObjects(q, [...some, { kind: 'door', index: 1 }], shiftBy(0, -1)).quest!;
    expect(moved.monsters[1]).toMatchObject({ x: 13, y: 6 });
    expect(moved.chests[0]).toMatchObject({ x: 14, y: 8 });
    expect(moved.doors).toEqual(q.doors);
    expect(moveObjects(q, [{ kind: 'door', index: 0 }], shiftBy(0, 1)).reason).toMatch(/no wall/);
  });

  it('turn about their middle', () => {
    const q = createBlankQuest();
    const group = [{ kind: 'furniture' as const, index: 1 }, { kind: 'monster' as const, index: 0 }];
    // the table (7,8) 2×1 and a goblin at (8,2) round a box of 2×7
    const moved = moveObjects({ ...q, monsters: [{ ...q.monsters[0], y: 7 }] }, group, inTurn(shiftBy(-7, -7), quarterTurn(2), shiftBy(7, 7)));
    expect(moved.quest!.furniture[1]).toEqual({ type: 'table', x: 7, y: 7, h: 2, rot: 1 });
    expect(moved.quest!.monsters[0]).toMatchObject({ x: 8, y: 8 });
  });

  it('are deleted with every link renumbered', () => {
    const q = wired();
    const next = removeObjects(q, [{ kind: 'furniture', index: 0 }, { kind: 'door', index: 1 }, { kind: 'start', index: 0 }]);
    expect(next.start).toHaveLength(4);
    expect(next.sidequests![0]).toMatchObject({ braziers: ['f1'], vault: 'd2' });
    expect(next.pieces![0].door).toBe('d1');
    const more = removeObjects(q, [{ kind: 'door', index: 0 }, { kind: 'door', index: 2 }]);
    expect(more.pieces![0].door).toBeUndefined();
    expect(more.sidequests![0].vault).toBeUndefined();
  });

  it('take side quest markers along with what they are about', () => {
    const q = { ...createBlankQuest(), sidequests: [{ id: 'q1', kind: 'relic' as const, x: 14, y: 9, gold: 1, relic: 'crown' }] };
    expect(moveObjects(q, [{ kind: 'chest', index: 0 }], shiftBy(-1, 0)).quest!.sidequests![0]).toMatchObject({ x: 13, y: 9 });
    expect(moveObjects(q, [{ kind: 'sidequest', index: 0 }], shiftBy(-1, 0)).quest!.chests[0].x).toBe(14);
  });

  it('are renamed with all that names them', () => {
    const c = chapterOf({ ...wired(), sidequests: [{ id: 'q1', kind: 'champion', x: 1, y: 1, gold: 1, target: 'boss_orc' }] });
    c.i18n.champions = { boss_orc: { en: 'A', fr: 'B' } };
    const { chapter } = renameObject(c, { kind: 'monster', index: 2 }, 'warlord');
    expect(chapter!.quest.objective).toEqual({ kind: 'slay', target: 'warlord' });
    expect(chapter!.quest.sidequests![0].target).toBe('warlord');
    expect(chapter!.i18n.champions).toEqual({ warlord: { en: 'A', fr: 'B' } });
    expect(renameObject(c, { kind: 'monster', index: 2 }, 'no way').reason).toMatch(/letters/);
    expect(renameObject(c, { kind: 'trap', index: 0 }, 'x').reason).toMatch(/no id/);
  });
});

describe('a piece of the map', () => {
  it('moves with its rooms, doors and objects, links to the outside kept', () => {
    const q = { ...wired(), map: wired().map.map((r) => r.padEnd(40, '#')) };
    // room B with its door's inner side
    const res = turnArea(q, { x: 12, y: 1, w: 4, h: 9 }, shiftBy(10, 0));
    expect(res.reason).toBeUndefined();
    expect(res.quest!.map[1].slice(12, 26)).toBe('##########BBBB');
    expect(res.quest!.monsters[1].x).toBe(23);
    expect(res.quest!.exit).toEqual([24, 2]);
    // the door to it lost its wall, the lever keeps its own, the vault is one lower
    expect(res.quest!.doors).toHaveLength(2);
    expect(res.quest!.pieces![0].door).toBe('d1');
    expect(res.quest!.sidequests![0]).toMatchObject({ vault: 'd2', x: 24 });
    expect(res.quest!.furniture[1]).toMatchObject({ type: 'table', x: 7 });
  });

  it('says why it cannot land, and what stands across its edge', () => {
    const q = createBlankQuest();
    expect(turnArea(q, { x: 12, y: 1, w: 4, h: 9 }, shiftBy(-8, 0)).reason).toMatch(/cover room/);
    expect(turnArea(q, { x: 12, y: 1, w: 4, h: 9 }, shiftBy(8, 0)).reason).toMatch(/off the map/);
    expect(turnArea(q, { x: 6, y: 6, w: 2, h: 4 }, shiftBy(0, 1)).reason).toMatch(/Table stands across/);
  });

  it('gives half a room a letter of its own', () => {
    const q = { ...createBlankQuest(), map: createBlankQuest().map.map((r) => r.padEnd(40, '#')) };
    const next = turnArea(q, { x: 12, y: 5, w: 4, h: 5 }, shiftBy(10, 0)).quest!;
    expect(next.map[5].slice(22, 26)).toBe('DDDD');
    expect(next.themes).toMatchObject({ B: 'crypt', D: 'crypt' });
  });

  it('is copied into another chapter with fresh letters, ids, keys and texts', () => {
    const from = chapterOf({ ...createBlankQuest(), monsters: [{ type: 'orc', x: 13, y: 5, id: 'lord', name: 'boss.lord', boss: true }, { type: 'goblin', x: 14, y: 6, key: 'iron' }], doors: [{ x: 11, y: 2, d: 'E', lock: 'iron' }], chests: [{ x: 14, y: 9, gold: 1, relic: 'crown' }] });
    from.i18n.bosses = { 'boss.lord': { en: 'Lord', fr: 'Seigneur' }, 'boss.other': { en: 'x', fr: 'x' } };
    from.i18n.relics = { crown: { en: 'Crown', fr: 'Couronne' } };
    const f = copyOf(from, { kind: 'room', letter: 'B' })!;
    expect(Object.keys(f.texts.bosses!)).toEqual(['boss.lord']);
    expect(parseFragment(plain(f)).fragment).toEqual(plain(f));
    const to = chapterOf({ ...from.quest, map: from.quest.map.map((r) => r.padEnd(40, '#')) });
    to.i18n.bosses = { 'boss.lord': { en: 'Another', fr: 'Autre' } };
    const res = lay(to, f, 22, 1, { over: false, join: false });
    const { quest, i18n } = res.chapter!;
    expect(quest.map[1].slice(22, 26)).toBe('DDDD');
    expect(quest.monsters.slice(2)).toEqual([{ type: 'orc', x: 23, y: 5, id: 'lord_2', name: 'boss.lord_2', boss: true }, { type: 'goblin', x: 24, y: 6 }].map((m, i) => (i ? { ...m, key: 'brass' } : m)));
    expect(i18n.bosses).toEqual({ 'boss.lord': { en: 'Another', fr: 'Autre' }, 'boss.lord_2': { en: 'Lord', fr: 'Seigneur' } });
    expect(quest.chests[1].relic).toBe('crown_2');
    expect(i18n.relics.crown_2.fr).toBe('Couronne');
    // its door led to a corridor that is not there: it stays behind, and is said
    expect(res.notes!.join()).toMatch(/1 door led nowhere/);
  });

  it('is refused where it cannot fit, or takes the place of what is there', () => {
    const c = createBlankChapter('t');
    const f = copyOf(c, { kind: 'room', letter: 'C' })!;
    expect(misfit(c.quest, f, 12, 4, false)).toMatch(/cover room B/);
    expect(misfit(c.quest, f, -1, 9, false)).toMatch(/off the map/);
    expect(misfit(c.quest, f, 1, 1, true)).toMatch(/Hero 1 stands/);
    const over = lay(c, f, 11, 5, { over: true, join: false }).chapter!.quest;
    expect(over.map[5].slice(11, 16)).toBe('DDDDD');
    expect(over.monsters).toHaveLength(1);
    expect(over.furniture.at(-1)).toMatchObject({ type: 'table', x: 12, y: 7 });
  });

  it('runs out of key colours and says so', () => {
    const q = createBlankQuest();
    const lock = (doors: QuestDef['doors'], ...locks: Array<'iron' | 'brass' | 'bone'>) => doors.map((d, i) => ({ ...d, lock: locks[i] }));
    const f = copyOf(chapterOf({ ...q, doors: lock(q.doors.slice(0, 1), 'iron') }), { kind: 'area', x: 0, y: 0, w: 6, h: 6 })!;
    const to = chapterOf({ ...q, map: q.map.map((r) => r.padEnd(40, '#')), doors: lock(q.doors, 'iron', 'brass', 'bone') });
    expect(lay(to, f, 20, 1, { over: false, join: false }).reason).toMatch(/key colour/);
  });

  it('brings a villager’s words only with the villager', () => {
    const { chapters } = storyPack();
    const f = copyOf(chapters[0], { kind: 'folk', index: 0 })!;
    const words = (c: ScenarioChapter) => Object.keys(c.i18n.talks ?? {}).filter((k) => k.startsWith('talk.')).length;
    const free = lay(createBlankChapter('empty'), f, 3, 4, { over: false, join: false }).chapter!;
    expect(words(free)).toBe(words(chapters[0]));
    expect(free.quest.talks!.shepherd).toHaveLength(4);
    // somebody else comes where the ferryman stands already
    const taken = { ...createBlankChapter('taken'), quest: { ...createBlankQuest(), folk: [{ id: 'shepherd' as const, x: 4, y: 3 }] } };
    const other = lay(taken, f, 3, 4, { over: false, join: false }).chapter!;
    expect(other.quest.folk!.map((v) => v.id)).toHaveLength(2);
    expect(words(other)).toBe(0);
  });

  it('is duplicated beside itself: objects on free floor, a room in free rock', () => {
    const c = createBlankChapter('t');
    const two = duplicate(c, { kind: 'many', items: [{ kind: 'monster', index: 1 }, { kind: 'chest', index: 0 }] });
    expect(two.chapter!.quest.monsters).toHaveLength(3);
    expect(two.selection).toMatchObject({ kind: 'many' });
    expect(objectOf(two.chapter!.quest, { kind: 'monster', index: 2 })).toMatchObject({ type: 'skeleton' });
    expect(duplicate(c, { kind: 'room', letter: 'B' }).reason).toMatch(/no free place/);
  });

  it('takes a boss’s lair along with its tiles, and what the boss says beside its name', () => {
    const wide = createBlankQuest().map.map((r) => r.padEnd(40, '#'));
    const boss = { type: 'orc' as const, x: 13, y: 5, id: 'lord', name: 'boss.lord', boss: true, phase2At: 2, lair: [14, 8] as [number, number] };
    const c = chapterOf({ ...createBlankQuest(), map: wide, monsters: [boss] });
    const said = (s: string) => ({ en: s, fr: s });
    c.i18n.bosses = { 'boss.lord': said('Lord'), 'boss.lord.phase': said('It rises.'), 'boss.lord.lair': said('It dives.') };
    const at = (q: QuestDef, i = 0) => q.monsters[i].lair;
    expect(at(relayMap(c.quest, shiftBy(2, 1), 44, 14))).toEqual([16, 9]);
    expect(at(relayMap(c.quest, mirrored(40), 40, 11))).toEqual([25, 8]);
    // a crop that leaves it out leaves none
    expect(relayMap(c.quest, shiftBy(0, 0), 40, 8).monsters[0]).not.toHaveProperty('lair');
    // the boss alone goes without it, its room does not
    expect(at(moveObjects(c.quest, [{ kind: 'monster', index: 0 }], shiftBy(0, 1)).quest!)).toEqual([14, 8]);
    expect(at(turnArea(c.quest, { x: 12, y: 1, w: 4, h: 9 }, shiftBy(10, 0)).quest!)).toEqual([24, 8]);
    const f = copyOf(c, { kind: 'room', letter: 'B' })!;
    const to = chapterOf({ ...c.quest });
    to.i18n.bosses = { 'boss.lord': said('Another'), 'boss.lord.lair': said('Splash.') };
    const laid = lay(to, f, 22, 1, { over: false, join: false }).chapter!;
    expect(laid.quest.monsters[1]).toMatchObject({ name: 'boss.lord_2', lair: [24, 8] });
    expect(laid.i18n.bosses).toEqual({ ...to.i18n.bosses, 'boss.lord_2': said('Lord'), 'boss.lord_2.phase': said('It rises.'), 'boss.lord_2.lair': said('It dives.') });
    // copied without its tiles, it has no lair elsewhere
    expect(copyOf(c, { kind: 'monster', index: 0 })!.quest.monsters[0]).not.toHaveProperty('lair');
  });

  it('adds a villager’s title to the talks of the chapter, and takes none away', () => {
    const from = chapterOf({ ...createBlankQuest(), folk: [{ id: 'shepherd', x: 4, y: 3, name: 'folk.ferry.name' }] });
    from.i18n.talks = { 'folk.ferry.name.title': { en: 'of the ferry', fr: 'du bac' } };
    const to = createBlankChapter('t');
    to.i18n.talks = { 'talk.miller.hello': { en: 'Hello.', fr: 'Bonjour.' } };
    const laid = lay(to, copyOf(from, { kind: 'folk', index: 0 })!, 3, 4, { over: false, join: false }).chapter!;
    expect(Object.keys(laid.i18n.talks!).sort()).toEqual(['folk.ferry.name.title', 'talk.miller.hello']);
  });

  it('refuses a hostile piece', () => {
    expect(parseFragment(null).error).toMatch(/map/);
    expect(parseFragment({ quest: { map: ['A'], biome: 'moon', start: [] } }).error).toMatch(/biome/);
    const f = plain(copyOf(createBlankChapter('t'), { kind: 'room', letter: 'A' })!);
    expect(parseFragment({ ...f, texts: { bosses: { a: 4, b: { en: 'x', fr: 'y', z: 1 } }, junk: 1 } }).fragment!.texts).toEqual({ bosses: { b: { en: 'x', fr: 'y' } } });
  });
});

describe('locks', () => {
  it('spare what is locked from the eraser', () => {
    const q = createBlankQuest();
    expect(eraseAtTile(q, 13, 7).monsters).toHaveLength(1);
    expect(eraseAtTile(q, 13, 7, (k) => k === 'monster')).toEqual(q);
    const wet: QuestDef = { ...q, terrain: [{ type: 'water', x: 7, y: 4, w: 1, h: 1 }] };
    expect(eraseAtTile(wet, 7, 4).terrain ?? []).toEqual([]);
    expect(eraseAtTile(wet, 7, 4, (k) => k === 'terrain')).toBe(wet);
  });
  it('are read back from the browser with care', () => {
    expect([...lockIds(['monster', 'tiles', 'nonsense', 4, '__proto__'])]).toEqual(['monster', 'tiles']);
    expect(lockIds('monster').size).toBe(0);
  });
});

describe('digging', () => {
  it('leads a corridor from room to room with a door at each end', () => {
    const q = { ...createBlankQuest(), doors: [] };
    const { path } = corridorWay(q, [2, 5], [7, 8]);
    const next = digWay(q, path!);
    expect(next.doors).toHaveLength(2);
    expect(corridorWay(q, [1, 1], [3, 3]).reason).toMatch(/room A/);
    const thrice = { ...q, map: ['AABBCC'], themes: {} };
    expect(corridorWay(thrice, [0, 0], [5, 0]).reason).toMatch(/other rooms/);
    expect(digWay(thrice, corridorWay(thrice, [0, 0], [2, 0]).path!).doors).toEqual([{ x: 1, y: 0, d: 'E' }]);
  });

  it('draws unbroken lines', () => {
    for (const [x, y] of [[7, 3], [-2, 9], [0, 0], [-5, -5], [4, 0]]) {
      const line = lineTiles(0, 0, x, y);
      expect(line).toHaveLength(Math.abs(x) + Math.abs(y) + 1);
      expect(line.at(-1)).toEqual([x, y]);
      line.slice(1).forEach(([a, b], i) => expect(Math.abs(a - line[i][0]) + Math.abs(b - line[i][1])).toBe(1));
    }
  });

  it('walls off a part of a room, gives it a door, and throws rooms together', () => {
    const q = createBlankQuest();
    const cut = wallOff(q, { x: 12, y: 6, w: 4, h: 4 }) as { quest: QuestDef; letter: string };
    expect(cut.letter).toBe('D');
    expect(cut.quest.themes.D).toBe('crypt');
    const joined = doorsToNeighbours(cut.quest, 'D');
    expect(joined.doors).toHaveLength(4);
    expect(validateQuest(joined)).toEqual([]);
    const one = joinRooms(joined, 'D', 'B');
    expect(one.doors).toEqual(q.doors);
    expect(one.map).toEqual(q.map);
  });
});

describe('replacing, measuring, listing', () => {
  it('changes all of a type, everywhere or in a selection', () => {
    let q = createBlankQuest();
    q = { ...q, triggers: [{ id: 'w', when: { kind: 'round', n: 3 }, spawn: [{ type: 'goblin', x: 1, y: 1 }] }] };
    expect(presentIn(q, 'monster', null).find((c) => c.id === 'goblin')!.count).toBe(2);
    const all = replaceType(q, 'monster', 'goblin', 'orc', null);
    expect([all.monsters[0].type, all.triggers![0].spawn[0].type]).toEqual(['orc', 'orc']);
    const part = replaceType(q, 'furniture', 'brazier', 'candelabrum', { kind: 'room', letter: 'A' });
    expect(part.furniture.map((f) => f.type)).toEqual(['candelabrum', 'table', 'brazier']);
    expect(replaceType(q, 'theme', 'crypt', 'shrine', null).themes.B).toBe('shrine');
    expect(replaceType(q, 'monster', 'goblin', 'nobody', null)).toBe(q);
  });

  it('counts steps as the game walks them, and says which door is in the way', () => {
    const q = createBlankQuest();
    expect(measure(q, [2, 2], [14, 2])).toMatchObject({ straight: 12, steps: 12, through: [] });
    const locked = { ...q, doors: q.doors.map((d, i) => (i === 1 ? { ...d, lock: 'iron' as const } : d)) };
    expect(measure(locked, [2, 2], [14, 2])).toMatchObject({ steps: 12, through: ['a locked door'] });
    expect(measure(q, [2, 2], [0, 0]).path).toBeNull();
  });

  it('sees to the closed doors, and past them when they are open', () => {
    const q = createBlankQuest();
    const at = (s: { seen: Uint8Array; w: number }, x: number, y: number) => s.seen[y * s.w + x];
    const shut = sightFrom(q, [2, 2], false)!;
    expect([at(shut, 4, 5), at(shut, 6, 2)]).toEqual([2, 0]);
    expect(at(sightFrom(q, [2, 2], true)!, 6, 2)).toBe(2);
    expect(sightFrom(q, [0, 0], true)).toBeNull();
  });

  it('lists everything with its problems, and searches', () => {
    const q = createBlankQuest();
    const groups = outline(q, [{ id: 'e', severity: 'error', source: 'engine', message: 'bad', selection: { kind: 'monster', index: 1 } }]);
    expect(groups.find((g) => g.kind === 'monster')!.rows[1]).toMatchObject({ name: 'Skeleton', at: [13, 7], problem: { severity: 'error' } });
    expect(outline(q, [], 'skel').flatMap((g) => g.rows)).toHaveLength(1);
    const met = { ...q, folk: [{ id: 'reeve' as const, x: 1, y: 1 }] };
    expect(outline(met, [], 'maud', () => 'Maud Sallow').flatMap((g) => g.rows)).toMatchObject([{ name: 'Maud Sallow' }]);
    expect(outline(q, [], 'crypt')).toMatchObject([{ kind: 'room' }]);
  });
});

describe('the names of the steps', () => {
  const pack = createBlankScenario();
  const q = pack.chapters[0].quest;
  const step = (change: (q: QuestDef) => QuestDef) => describeStep(pack, { ...pack, chapters: [{ ...pack.chapters[0], quest: change(q) }] });
  it('say what an edit did', () => {
    expect(step((n) => placeMonster(n, 2, 5, 'orc').quest)).toBe('Added Orc Brute');
    expect(step((n) => removeObjects(n, [{ kind: 'monster', index: 0 }]))).toBe('Removed Goblin Skulker');
    expect(step((n) => moveObjects(n, [{ kind: 'monster', index: 1 }], shiftBy(0, 1)).quest!)).toBe('Moved Skeleton');
    expect(step((n) => ({ ...n, map: n.map.map((r, i) => (i === 1 ? r.replace('##', '..') : r)) }))).toBe('Painted 2 tiles');
    expect(step((n) => ({ ...n, themes: { ...n.themes, A: 'crypt' } }))).toBe('Changed a room');
    expect(step((n) => ({ ...n, reward: 3 }))).toBe('Changed the quest’s settings');
    expect(step((n) => updatePiece(placePiece(n, 1, 5, 'barrel').quest, 0, {}))).toBe('Added Powder Barrel');
    const wide = { ...pack, chapters: [{ ...pack.chapters[0], quest: { ...q, map: q.map.map((r) => r.padEnd(40, '#')) } }] };
    const shifted = turnArea(wide.chapters[0].quest, { x: 12, y: 1, w: 4, h: 9 }, shiftBy(10, 0)).quest!;
    expect(describeStep(wide, { ...wide, chapters: [{ ...wide.chapters[0], quest: shifted }] })).toMatch(/tiles|part of the map/);
    expect(step((n) => relayMap(n, quarterTurn(11), 11, 17))).toBe('Map 11×17');
    expect(describeStep(pack, { ...pack, chapters: [...pack.chapters, createBlankChapter('b')] })).toBe('Added a chapter');
  });
  it('can be jumped over', () => {
    let h = createHistory(0);
    for (let i = 1; i < 6; i++) h = pushHistory(h, i);
    expect(jumpHistory(h, -3).present).toBe(2);
    expect(jumpHistory(jumpHistory(h, -9), 2).present).toBe(2);
  });
});
