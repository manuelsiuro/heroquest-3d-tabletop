import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../../src/content/quests';
import { WORLD_QUESTS } from '../../src/content/world/quests';
import { bandOf } from '../../src/engine/casting';
import { folkOf } from '../../src/engine/queries';
import { createGame, freshParty } from '../../src/engine/state';
import { BIOMES, OPEN_AIR, type QuestDef } from '../../src/engine/types';
import { validateQuest } from '../../src/engine/validate';
import { exportAsciiOverview, exportQuestTs, importCampaignQuest } from '../../editor/core/codec';
import { sampleTile } from '../../editor/core/eyedropper';
import { factsSaid } from '../../editor/core/facts';
import { copyOf, parseFragment } from '../../editor/core/fragment';
import { duplicate, lay, misfit } from '../../editor/core/laying';
import { countObjects, shiftBy } from '../../editor/core/objects';
import { autoCropMap, createBlankChapter, createBlankQuest, createBlankScenario, isRoomChar, resizeMap, shiftMap } from '../../editor/core/grid';
import { entitiesAtTile, eraseAtTile, moveCompanion, moveDoor, moveTriggerSpawn, placeMonster, updateTriggerSpawn } from '../../editor/core/ops';
import { badScenery, moveFolk, moveScenery, placeFolk, placeScenery, removeScenery, rotateScenery, setPeaceful, updateFolk, updateScenery } from '../../editor/core/places';
import { moveObjects, objectsIn, removeSelected, turnArea } from '../../editor/core/selecting';
import { PLACE_TEMPLATES } from '../../editor/core/placeTemplates';
import { ALL_BIOMES } from '../../editor/core/types';
import { type ScenarioChapter } from '../../src/scenario/pack';
import { applyQuickFix, computeReachability, diagnoseChapter } from '../../editor/core/validate';
import { registerEditorQuest } from '../../editor/runtime/questRegistry';

/** A meadow of 14 × 10 inside a border of rock. */
const meadow = (): QuestDef => ({
  ...createBlankQuest({ w: 14, h: 10 }),
  map: Array.from({ length: 10 }, (_, y) => (y === 0 || y === 9 ? '#'.repeat(14) : `#${'.'.repeat(12)}#`)),
  themes: {},
  biome: 'village',
  doors: [],
  furniture: [],
  monsters: [],
  chests: [],
  traps: [],
  start: [[1, 8], [2, 8], [3, 8], [4, 8]],
  exit: [1, 7],
  objective: { kind: 'escape' },
});
const chapterOf = (quest: QuestDef): ScenarioChapter => ({ ...createBlankChapter(), quest });
const packOf = (chapters: ScenarioChapter[]) => ({ ...createBlankScenario(), chapters });
const evaluated = (q: QuestDef): unknown => {
  const ts = exportQuestTs(chapterOf(q));
  return new Function(`return (${ts.slice(ts.indexOf('= {') + 2, ts.lastIndexOf(';'))})`)();
};

describe('villagers on the map', () => {
  it('stand on it once each, and are moved, copied and taken away', () => {
    let q = placeFolk(meadow(), 5, 5, 'reeve').quest;
    q = placeFolk(q, 6, 5, 'innkeeper').quest;
    q = placeFolk(q, 8, 3, 'reeve').quest;
    expect(q.folk!.map((f) => [f.id, f.x, f.y])).toEqual([['innkeeper', 6, 5], ['reeve', 8, 3]]);
    expect(updateFolk(q, 0, { id: 'reeve' })).toBe(q);
    expect(moveFolk(q, 0, 0, 0)).toBe(q);
    expect(moveFolk(q, 0, 7, 7).folk![0]).toMatchObject({ x: 7, y: 7 });
    const copy = duplicate(chapterOf(q), { kind: 'folk', index: 0 }).chapter!;
    expect(new Set(copy.quest.folk!.map((f) => f.id)).size).toBe(3);
    expect(entitiesAtTile(q, 8, 3)).toEqual([{ kind: 'folk', index: 1 }]);
    expect(eraseAtTile(q, 8, 3).folk).toHaveLength(1);
    expect(removeSelected(removeSelected(q, { kind: 'folk', index: 1 }), { kind: 'folk', index: 0 }).folk).toBeUndefined();
    expect(sampleTile(q, 8, 3)).toMatchObject({ tool: 'folk', opts: { folkId: 'reeve' } });
  });

  it('keep a condition only while it says something', () => {
    const q = placeFolk(meadow(), 5, 5, 'reeve').quest;
    expect(updateFolk(q, 0, { when: { has: ['won:x'], not: [] } }).folk![0].when).toEqual({ has: ['won:x'] });
    expect(updateFolk(q, 0, { when: { has: [] } }).folk![0]).not.toHaveProperty('when');
  });

  it('must be reached, stand once, and wait for nothing that is said on their own board', () => {
    const q = meadow();
    const errs = (folk: QuestDef['folk'], more: Partial<QuestDef> = {}) => validateQuest({ ...q, folk, ...more });
    expect(errs([{ id: 'reeve', x: 6, y: 5 }])).toEqual([]);
    expect(errs([{ id: 'reeve', x: 6, y: 5 }, { id: 'reeve', x: 7, y: 5 }])).toContain('villager reeve stands here twice');
    expect(errs([{ id: 'reeve', x: 0, y: 0 }]).join()).toContain('villager reeve');
    // a scenario's own facts are its own affair, but not those of the very same board
    expect(errs([{ id: 'reeve', x: 6, y: 5, when: { has: ['my:fact'] } }])).toEqual([]);
    const talks: QuestDef['talks'] = { innkeeper: [{ id: 'a', replies: [{ id: 'yes', facts: ['my:fact'], bye: true }] }] };
    expect(errs([{ id: 'innkeeper', x: 8, y: 5 }, { id: 'reeve', x: 6, y: 5, when: { has: ['my:fact'] } }], { talks })).toContain('villager reeve waits for my:fact, which is said on this very board');
    // the vale's quests are checked as before
    const place = [...WORLD_QUESTS.values()].find((o) => o.folk)!;
    expect(validateQuest({ ...place, folk: place.folk!.map((f, i) => (i ? f : { ...f, when: { has: ['my:fact'] } })) }).join()).toContain('which no quest gives');
  });

  it('come and go with the facts of the company, in a scenario as in the vale', () => {
    const quest: QuestDef = { ...meadow(), id: 'custom_facts', folk: [{ id: 'reeve', x: 6, y: 5, when: { has: ['won:first'] } }, { id: 'innkeeper', x: 8, y: 5, when: { not: ['won:first'] } }] };
    const reg = registerEditorQuest(chapterOf(quest));
    const here = (facts?: string[]) => folkOf(createGame(reg.quest, freshParty(), 1, { facts })).map((f) => f.id);
    expect(here(['won:first'])).toEqual(['reeve']);
    expect(here()).toEqual(['innkeeper']);
    reg.dispose();
    // a chapter keeps them only where its board answers to them (content/world/echoes.ts)
    for (const q of CHAPTERS.values()) {
      const s = createGame(q, freshParty(), 1, { facts: ['a'] });
      expect(s.facts).toEqual(s.echoes ? ['a'] : undefined);
    }
  });

  it('may wait for the chapters before, not for others', () => {
    const first = chapterOf({ ...meadow(), id: 'first', folk: [{ id: 'reeve', x: 6, y: 5 }], talks: { reeve: [{ id: 'a', replies: [{ id: 'yes', facts: ['sworn'], bye: true }] }] } });
    expect(factsSaid(first.quest)).toEqual(['sworn']);
    const second = chapterOf({ ...meadow(), id: 'second', folk: [{ id: 'reeve', x: 6, y: 5, when: { has: ['won:first', 'sworn'] } }] });
    const waits = (before: ScenarioChapter[]) => diagnoseChapter(second, packOf(before)).filter((i) => i.message.includes('waits for')).length;
    expect(waits([first, second])).toBe(0);
    expect(waits([second, first])).toBeGreaterThan(0);
  });
});

describe('scenery', () => {
  it('stands on rock of its own, and takes the free ground it is put on', () => {
    const put = placeScenery(meadow(), 5, 2, 'cottage', { w: 3, h: 2, face: 'E' })!;
    const q = put.quest;
    expect(q.scenery).toEqual([{ kind: 'cottage', x: 5, y: 2, w: 3, h: 2, face: 'E' }]);
    expect([q.map[2].slice(5, 8), q.map[3].slice(5, 8)]).toEqual(['###', '###']);
    expect(badScenery(q)).toEqual([]);
    expect(placeScenery(q, 4, 3, 'menhir', { w: 2 })).toBeNull(); // over the cottage
    expect(placeScenery(q, 1, 7, 'menhir')).toBeNull(); // the exit
    expect(placeScenery(q, 12, 8, 'inn', { w: 5, h: 4 })).toBeNull(); // off the map
    // on one that stands: that one is changed, where it is
    expect(placeScenery(q, 6, 3, 'tent')!.quest.scenery).toEqual([{ kind: 'tent', x: 5, y: 2 }]);
    // moved: the meadow closes behind it
    const moved = moveScenery(q, 0, 8, 5);
    expect(moved.map[2]).toBe('#............#');
    expect(moved.scenery![0]).toMatchObject({ x: 8, y: 5 });
    expect(removeScenery(moved, 0)).toMatchObject({ map: meadow().map, scenery: undefined });
  });

  it('turns with its plot, four times to where it was', () => {
    const q = placeScenery(meadow(), 5, 3, 'inn', { w: 3, h: 2 })!.quest;
    const once = rotateScenery(q, 0);
    expect(once.scenery![0]).toEqual({ kind: 'inn', x: 5, y: 3, w: 2, h: 3, face: 'W' });
    expect(rotateScenery(rotateScenery(rotateScenery(once, 0), 0), 0).scenery).toEqual(q.scenery);
    expect(updateScenery(q, 0, { w: 99 })).toBe(q);
  });

  it('is found, erased and copied, and mended when floor is painted under it', () => {
    const q = placeScenery(meadow(), 5, 2, 'cottage', { w: 2, h: 2 })!.quest;
    expect(entitiesAtTile(q, 6, 3)).toEqual([{ kind: 'scenery', index: 0 }]);
    expect(sampleTile(q, 6, 3)).toMatchObject({ tool: 'scenery', opts: { sceneryKind: 'cottage', sceneryW: 2, sceneryH: 2 } });
    expect(eraseAtTile(q, 6, 3).scenery).toBeUndefined();
    expect(duplicate(chapterOf(q), { kind: 'scenery', index: 0 }).chapter!.quest.scenery).toHaveLength(2);
    const broken = { ...q, map: q.map.map((r, y) => (y === 2 ? meadow().map[2] : r)) };
    const issue = diagnoseChapter(chapterOf(broken)).find((i) => i.fixId === 'settle-scenery');
    expect(issue?.severity).toBe('error');
    expect(validateQuest(broken).length).toBeGreaterThan(0);
    expect(validateQuest(applyQuickFix(chapterOf(broken), 'settle-scenery').quest)).toEqual([]);
  });
});

describe('the map', () => {
  const full = (): QuestDef => {
    const q = placeScenery(placeFolk(meadow(), 9, 5, 'reeve').quest, 5, 2, 'cottage', { w: 2, h: 2 })!.quest;
    return { ...q, map: q.map.map((r, y) => (y === 8 ? `#${','.repeat(12)}#` : r)) };
  };

  it('carries its people and houses when it is shifted, widened or cropped', () => {
    const q = full();
    expect(countObjects(q)).toBe(countObjects({ ...q, folk: undefined, scenery: undefined }) + 2);
    for (const next of [shiftMap(q, 1, 0), resizeMap(q, 20, 14), autoCropMap(resizeMap(q, 20, 14))]) {
      expect(next.folk).toHaveLength(1);
      expect(next.scenery).toHaveLength(1);
      expect(badScenery(next)).toEqual([]);
      expect(next.map[next.folk![0].y][next.folk![0].x]).toBe('.');
    }
    expect(shiftMap(q, 1, 0).folk![0]).toMatchObject({ x: 10, y: 5 });
  });

  it('knows a path for ground: walked on, not a room', () => {
    const q = full();
    expect(isRoomChar(',')).toBe(false);
    expect(validateQuest(q)).toEqual([]);
    const reach = computeReachability(q)!;
    expect(reach.strictReach[8 * reach.w + 11]).toBeTruthy();
    expect(bandOf(q, { type: 'orc', x: 4, y: 8 })).toBe('.');
    expect(bandOf(q, { type: 'orc', x: 4, y: 8, band: 'road' })).toBe('road');
  });

  it('is drawn in the overview with its people and houses', () => {
    const text = exportAsciiOverview(full());
    expect(text).toContain('V');
    expect(text).toMatch(/reeve/i);
    expect(text).toMatch(/cottage/i);
  });
});

describe('peaceful places', () => {
  it('are left by the way out, with nobody to fight', () => {
    const q = setPeaceful({ ...placeMonster(meadow(), 6, 5, 'orc').quest, objective: { kind: 'slay', target: 'orc' } }, true);
    expect(q.objective).toEqual({ kind: 'escape' });
    const ch = chapterOf(q);
    expect(diagnoseChapter(ch).some((i) => i.fixId === 'peaceful-rules' && i.severity === 'error')).toBe(true);
    const fixed = applyQuickFix(ch, 'peaceful-rules').quest;
    expect(fixed.monsters).toEqual([]);
    expect(validateQuest(fixed)).toEqual([]);
    expect(setPeaceful(fixed, false)).not.toHaveProperty('peaceful');
  });
});

describe('spawns and doors', () => {
  it('are changed in place', () => {
    const q: QuestDef = { ...meadow(), triggers: [{ id: 't', when: { kind: 'round', n: 2 }, spawn: [{ type: 'orc', x: 5, y: 5 }] }] };
    const spawn = (o: QuestDef) => o.triggers![0].spawn[0];
    expect(spawn(updateTriggerSpawn(q, 0, 0, { type: 'goblin', body: 4, atk: 0 }))).toEqual({ type: 'goblin', x: 5, y: 5, body: 4, atk: 0 });
    expect(spawn(updateTriggerSpawn(updateTriggerSpawn(q, 0, 0, { body: 4 }), 0, 0, { body: undefined }))).toEqual({ type: 'orc', x: 5, y: 5 });
    expect(spawn(moveTriggerSpawn(q, 0, 0, 7, 6))).toMatchObject({ x: 7, y: 6 });
    const doors: QuestDef = { ...createBlankQuest(), doors: [{ x: 3, y: 3, d: 'E' }, { x: 6, y: 3, d: 'E' }] };
    expect(moveDoor(doors, 0, 7, 3, 'W')).toBe(doors); // the second one's edge, seen from the other side
    expect(moveDoor(doors, 0, 3, 3, 'S').doors[0].d).toBe('S');
  });
});

describe('settings, templates and files', () => {
  it('offers every setting the engine has', () => {
    expect([...ALL_BIOMES]).toEqual([...BIOMES]);
    expect(new Set(PLACE_TEMPLATES.map((p) => p.chapter.quest.biome))).toEqual(new Set(OPEN_AIR));
  });

  it('starts each open-air place without a fault', () => {
    for (const { label, chapter } of PLACE_TEMPLATES) {
      expect(validateQuest(chapter.quest), label).toEqual([]);
      expect(diagnoseChapter(chapter), label).toEqual([]);
    }
  });

  it('keeps the villager a companion is when they are moved', () => {
    const { quest } = importCampaignQuest('weepingwood')!;
    const { x, y, figure } = quest.companion!;
    expect(figure).toBe('rootsinger');
    expect(moveCompanion(quest, x, y)).toEqual(quest);
  });

  it('opens the places of every land as scenarios of their own, in both languages', () => {
    for (const id of WORLD_QUESTS.keys()) {
      const ch = importCampaignQuest(id)!;
      expect(ch.quest).not.toHaveProperty('world');
      expect(WORLD_QUESTS.has(ch.quest.id)).toBe(false);
      expect(validateQuest(ch.quest), id).toEqual([]);
      for (const text of [ch.i18n.title, ch.i18n.brief, ch.i18n.goal]) for (const lang of ['en', 'fr'] as const) expect(text[lang], id).toMatch(/ |[A-Z]/);
    }
  });

  it('exports a quest to TypeScript without losing any of it', () => {
    const all = [...CHAPTERS.values(), ...WORLD_QUESTS.values(), ...PLACE_TEMPLATES.map((p) => p.chapter.quest)];
    for (const q of all) expect(evaluated(q), q.id).toEqual(JSON.parse(JSON.stringify(q)));
  });
});

describe('the open air in the hand', () => {
  /** A cottage in the meadow, somebody before its door. */
  const yard = () => placeFolk(placeScenery(meadow(), 5, 2, 'cottage', { w: 3, h: 2 })!.quest, 6, 5, 'reeve').quest;
  const both = [{ kind: 'scenery', index: 0 }, { kind: 'folk', index: 0 }] as const;

  it('houses and people move together: the ground closes behind and opens before them', () => {
    const q = yard();
    const next = moveObjects(q, both, shiftBy(1, 2)).quest!;
    expect(next.scenery![0]).toMatchObject({ x: 6, y: 4 });
    expect(next.folk![0]).toMatchObject({ x: 7, y: 7 });
    expect(next.map[2]).toBe(`#${'.'.repeat(12)}#`);
    expect(next.map[4]).toBe('#.....###....#');
    expect(moveObjects(next, both, shiftBy(-1, -2)).quest).toEqual(q);
    // the villager alone in the way, or a start
    expect(moveObjects(q, [both[0]], shiftBy(0, 3)).reason).toMatch(/Cottage has no room at \(6, 5\)/);
    expect(moveObjects(q, both, shiftBy(-3, 6)).reason).toBeDefined();
    expect(moveObjects(q, both, shiftBy(20, 0)).reason).toBeDefined();
  });

  it('a house taken away gives its ground back, one by one or many at once', () => {
    const bare = removeSelected(yard(), { kind: 'many', items: [...both] });
    expect(bare.map).toEqual(meadow().map);
    expect([bare.scenery, bare.folk]).toEqual([undefined, undefined]);
  });

  it('an area moves with its house, and not onto what stands outside', () => {
    const wide = { ...yard(), map: yard().map.map((r) => r + '#'.repeat(14)) };
    const next = turnArea(wide, { x: 4, y: 1, w: 5, h: 5 }, shiftBy(12, 1)).quest!;
    expect(next.scenery![0]).toMatchObject({ x: 17, y: 3 });
    expect(badScenery(next)).toEqual([]);
    expect(next.folk![0]).toMatchObject({ x: 18, y: 6 });
  });

  it('a piece with a house is laid on a meadow, its villager under another face where the first is known', () => {
    const c = chapterOf(yard());
    const f = copyOf(c, { kind: 'many', items: [...both] })!;
    expect(misfit(c.quest, f, 5, 3, false)).toMatch(/stands at/);
    const res = lay(c, f, 9, 4, { over: false, join: false });
    const { quest } = res.chapter!;
    expect(quest.scenery![1]).toMatchObject({ kind: 'cottage', x: 9, y: 4 });
    expect(quest.map[4].slice(9, 12)).toBe('###');
    expect(new Set(quest.folk!.map((v) => v.id)).size).toBe(2);
    expect(validateQuest(quest)).toEqual([]);
    expect(misfit({ ...c.quest, scenery: undefined, folk: undefined }, f, 1, 7, false)).toMatch(/Exit Stair stands/);
  });

  it('villagers bring what they say and their name to another chapter, through a file too', () => {
    const village = PLACE_TEMPLATES[0].chapter;
    const i = village.quest.folk!.findIndex((v) => v.id === 'reeve');
    const named: ScenarioChapter = {
      ...village,
      quest: { ...village.quest, folk: village.quest.folk!.map((v, k) => (k === i ? { ...v, name: 'who.reeve' } : v)) },
      i18n: { ...village.i18n, talks: { ...village.i18n.talks, 'who.reeve': { en: 'Old Tom', fr: 'Vieux Tom' }, 'who.reeve.title': { en: 'reeve', fr: 'prévôt' } } },
    };
    const cut = copyOf(named, { kind: 'folk', index: i })!;
    const f = parseFragment(JSON.parse(JSON.stringify(cut))).fragment!;
    expect(Object.keys(f.quest.talks!)).toEqual(['reeve']);
    const to = chapterOf(meadow());
    const got = lay(to, f, 6, 4, { over: false, join: false }).chapter!;
    expect(got.quest.talks!.reeve).toEqual(named.quest.talks!.reeve);
    for (const n of got.quest.talks!.reeve!) expect(got.i18n.talks![`talk.reeve.${n.id}`]).toEqual(named.i18n.talks![`talk.reeve.${n.id}`]);
    expect(got.i18n.talks!['who.reeve'].en).toBe('Old Tom');
    // words the chapter has already stay, and the newcomer's name goes under a key of its own
    const other = { ...to, i18n: { ...to.i18n, talks: { 'who.reeve': { en: 'Ann', fr: 'Anne' } } } };
    const two = lay(other, f, 6, 4, { over: false, join: false }).chapter!;
    expect(two.quest.folk![0].name).toBe('who.reeve_2');
    expect([two.i18n.talks!['who.reeve'].en, two.i18n.talks!['who.reeve_2'].en, two.i18n.talks!['who.reeve_2.title'].fr]).toEqual(['Ann', 'Old Tom', 'prévôt']);
  });

  it('lists houses and people for the marquee', () => {
    expect(objectsIn(yard(), { x: 4, y: 1, w: 5, h: 6 }).map((r) => r.kind).sort()).toEqual(['folk', 'scenery']);
    expect(objectsIn(yard(), { x: 4, y: 1, w: 3, h: 6 }).map((r) => r.kind)).toEqual(['folk']);
  });
});
