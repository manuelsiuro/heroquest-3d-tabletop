import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../../src/content/quests';
import { WORLD_QUESTS } from '../../src/content/world/quests';
import { rng } from '../../src/lib/math';
import { getBundledScenarios } from '../../src/scenario/bundled';
import { castOf } from '../../editor/core/cast';
import { exportAsciiOverview, exportI18nSnippets, exportQuestTs, importCampaignQuest, importGeneratedDelve } from '../../editor/core/codec';
import { parseScenario, parseScenarioObject } from '../../src/scenario/parseScenario';
import { createBlankChapter, createBlankQuest } from '../../editor/core/grid';
import { addSidequest, addTrigger, placeChest, placeMonster, placePiece, placeTrader, updateDoor } from '../../editor/core/ops';
import { PLACE_TEMPLATES } from '../../editor/core/placeTemplates';
import type { ScenarioChapter } from '../../src/scenario/pack';
import { computeReachability, diagnoseChapter } from '../../editor/core/validate';

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const packOf = (ch: ScenarioChapter) => ({ version: 1, id: 'p', title: { en: 'P', fr: 'P' }, chapters: [ch] });

/** Everything the editor does with a chapter as soon as it is loaded. */
function use(ch: ScenarioChapter) {
  diagnoseChapter(ch);
  computeReachability(ch.quest);
  castOf(ch.quest, 1);
  exportAsciiOverview(ch.quest);
  const ts = exportQuestTs(ch);
  // the exported file holds the quest and nothing else
  expect(new Function(`return (${ts.slice(ts.indexOf('= {') + 2, ts.lastIndexOf(';'))})`)()).toBeTruthy();
  const { en, fr } = exportI18nSnippets(ch);
  for (const part of [en, fr]) expect(new Function(`return {${part}\n}`)()).toBeTruthy();
}

/** A quest with one of everything. */
function fullQuest() {
  let q = structuredClone(createBlankQuest());
  q = placeMonster(q, 15, 8, 'orc', { boss: true }).quest;
  q = { ...q, monsters: [...q.monsters, { type: 'goblin', x: 15, y: 3, name: 'boss.x', body: 3, atk: 2, def: 2, phase2At: 1, phase2Summon: ['orc'], fixed: true, band: 'east' }] };
  q = placeChest(q, 13, 9, { kind: 'strongbox' }).quest;
  q = placeTrader(q, 10, 9, 'smith').quest;
  q = placePiece(q, 7, 9, 'lever', { door: 'd1' }).quest;
  q = updateDoor(q, 0, { portcullis: true });
  q = addTrigger(q, { spawn: [{ type: 'orc', x: 8, y: 3 }], flood: { spread: 2, chill: 1 }, message: 'msg.a' }).quest;
  q = addSidequest(q, 'champion').quest;
  return {
    ...q,
    habitats: ['warrens' as const],
    depth: 1,
    prize: 'random' as const,
    companion: { x: 8, y: 7 },
    keys: [{ key: 'iron' as const, x: 9, y: 9 }],
    props: [{ id: 'altar', type: 'ward_altar' as const, x: 1, y: 5 }],
    terrain: [{ type: 'water' as const, x: 3, y: 4, w: 2 }],
    roomShapes: { A: 'rect' as const },
    folk: [{ id: 'reeve' as const, x: 2, y: 5, name: 'folk.reeve.own', when: { has: ['won:a'], not: ['b'] } }],
    talks: {
      reeve: [
        { id: 'hello', when: { not: ['c'] }, replies: [{ id: 'r', to: 'more', when: { has: ['c'] }, facts: ['d'], gold: 3, cost: 2, items: ['holy_water' as const] }] },
        { id: 'more', sub: true as const, replies: [{ id: 'bye', bye: true as const }] },
      ],
    },
    scenery: [{ kind: 'inn' as const, x: 0, y: 0, w: 2, h: 1, face: 'E' as const }],
  };
}

describe('scenario JSON', () => {
  it('reads back every quest the editor can hold', () => {
    const quests = [
      ...[...CHAPTERS.keys()].map((id) => importCampaignQuest(id)!.quest),
      ...getBundledScenarios().flatMap((p) => p.chapters.map((c) => c.quest)),
      ...[...WORLD_QUESTS.keys()].map((id) => importCampaignQuest(id)!.quest),
      ...PLACE_TEMPLATES.map((p) => p.chapter.quest),
      ...(['long', 'vast', 'shapes'] as const).map((size) => importGeneratedDelve({ size, floors: 2, floor: 1, seed: 5 }).quest),
      fullQuest(),
      { ...createBlankQuest(), start: [], exit: undefined, doors: [], monsters: [], furniture: [] },
    ];
    for (const quest of quests) {
      const res = parseScenarioObject(json(packOf({ ...createBlankChapter(), quest })));
      expect(res.error, quest.id).toBeUndefined();
      expect(res.pack!.chapters[0].quest).toEqual(json(quest));
    }
  });

  it('refuses a quest that would crash the editor or the game, and says where', () => {
    const broken: Array<[string, (q: Record<string, any>) => void]> = [
      ['biome: unknown "moon"', (q) => (q.biome = 'moon')],
      ['themes A: unknown "constructor"', (q) => (q.themes.A = 'constructor')],
      ['objective: unknown "win"', (q) => (q.objective = { kind: 'win' })],
      ['objective: target must be', (q) => (q.objective = { kind: 'slay' })],
      ['furniture 1: type: unknown "sofa"', (q) => (q.furniture[0].type = 'sofa')],
      ['furniture 1: w must be a whole number', (q) => (q.furniture[0].w = 1e9)],
      ['trap 1: type: unknown', (q) => (q.traps[0].type = 'bomb')],
      ['prop 1: type: unknown', (q) => (q.props[0].type = 'bed')],
      ['piece 1: type: unknown', (q) => (q.pieces[0].type = 'cannon')],
      ['piece 1: tiles must be [x, y]', (q) => (q.pieces[0].tiles = [3])],
      ['door 1: d: unknown', (q) => (q.doors[0].d = 'up')],
      ['door 1: lock: unknown', (q) => (q.doors[0].lock = 'gold')],
      ['key 1: key: unknown', (q) => (q.keys[0].key = 'gold')],
      ['terrain 1: type: unknown', (q) => (q.terrain[0].type = 'lava')],
      ['side quest 1: kind: unknown', (q) => (q.sidequests[0].kind = 'nap')],
      ['trigger 1: when: unknown', (q) => (q.triggers[0].when = { kind: 'never' })],
      ['trigger 1: flood: spread must be', (q) => (q.triggers[0].flood = { spread: 'all' })],
      ['spawn 1: type: unknown', (q) => (q.triggers[0].spawn[0].type = 'cow')],
      ['roomShapes A: unknown', (q) => (q.roomShapes.A = 'star')],
      ['companion: x must be', (q) => (q.companion = { x: -1, y: 0 })],
      ['exit must be [x, y]', (q) => (q.exit = [1])],
      ['exit x must be a whole number', (q) => (q.exit = ['1]}; alert(1); [', 2])],
      ['start 1 x must be', (q) => (q.start[0] = [-1000, 2])],
      ['monster 1: x must be', (q) => (q.monsters[0].x = 99)],
      ['monster 1: body must be', (q) => (q.monsters[0].body = null)],
      ['chest 1: gold must be', (q) => (q.chests[0].gold = 1.5)],
      ['villager 1: id: unknown', (q) => (q.folk[0].id = 'king')],
      ['villager 1: when: has', (q) => (q.folk[0].when = { has: 'won:a' })],
      ['villager 1: y must be', (q) => (q.folk[0].y = 1.5)],
      ['scenery 1: kind: unknown', (q) => (q.scenery[0].kind = 'castle')],
      ['scenery 1: w must be', (q) => (q.scenery[0].w = 5000)],
      ['scenery 1: face: unknown', (q) => (q.scenery[0].face = 'up')],
      ['peaceful', (q) => (q.peaceful = 'yes')],
      ['band', (q) => (q.monsters[1].band = 7)],
      ['king', (q) => (q.talks.king = [])],
      ['talks', (q) => (q.talks.reeve = 'hello')],
      ['talks reeve: step 1: id must be', (q) => (q.talks.reeve[0].id = 3)],
      ['answer 1', (q) => (q.talks.reeve[0].replies[0].gold = 'all')],
      ['talks reeve: step 1: replies: answer 1: gold must be', (q) => (q.talks.reeve[0].replies[0].gold = 1.5)],
      ['talks reeve: step 1: replies: answer 1: items: unknown', (q) => (q.talks.reeve[0].replies[0].items = ['crown'])],
      ['id must be one line', (q) => (q.id = 'a\nalert(1)')],
      ['the map is empty', (q) => (q.map = [])],
      ['map must be a list of rows', (q) => (q.map = [1])],
      ['the map is larger than', (q) => (q.map = Array.from({ length: 300 }, () => '...'))],
      ['the map is larger than', (q) => (q.map[0] = '#'.repeat(5000))],
      ['map row 1 holds a character', (q) => (q.map[1] = `${q.map[1].slice(0, -2)}😀`)],
    ];
    for (const [message, breakIt] of broken) {
      const raw = json(packOf({ ...createBlankChapter(), quest: fullQuest() })) as any;
      breakIt(raw.chapters[0].quest);
      const res = parseScenarioObject(raw);
      expect(res.pack, message).toBeUndefined();
      expect(res.error).toContain(message);
      expect(parseScenario(JSON.stringify(raw.chapters[0].quest)).error).toContain(message);
    }
    for (const chapters of [[null], [{}], [{ quest: 3 }], [{ quest: {} }]]) expect(parseScenarioObject({ version: 1, chapters }).error).toMatch(/^Chapter 1/);
  });

  it('leaves out what it does not know, and says so', () => {
    const raw = json(packOf({ ...createBlankChapter(), quest: fullQuest() })) as any;
    const quest = raw.chapters[0].quest;
    expect(parseScenarioObject(raw).ignored ?? []).toEqual([]);
    quest.weather = 'rain';
    quest.world = { tier: 1 };
    quest.monsters[1].hat = true;
    quest.talks.reeve[0].replies[0].shout = 1;
    const res = parseScenarioObject(raw);
    expect(res.error).toBeUndefined();
    expect(res.pack!.chapters[0].quest).toEqual(json(fullQuest()));
    for (const name of ['weather', 'world', 'hat', 'shout']) expect(res.ignored!.join('; ')).toContain(name);
  });

  it('whatever is changed in a file, it is refused or the editor can use it', () => {
    const nasty = [null, -1, 0, 1, 1.5, 1e9, 'x', '', "'", '\n', '__proto__', 'constructor', [], {}, [null], [[0, 0]], true, false];
    const r = rng(7);
    const pick = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)];
    let used = 0;
    for (let n = 0; n < 4000; n++) {
      const raw = json({ quest: fullQuest(), i18n: { ...createBlankChapter().i18n, bosses: { "boss.'x": { en: "a'b", fr: '\\' } } } }) as any;
      let at = raw;
      for (;;) {
        const k = pick(Object.keys(at));
        if (at[k] && typeof at[k] === 'object' && Object.keys(at[k]).length && r() < 0.85) at = at[k];
        else {
          if (r() < 0.2) Array.isArray(at) ? at.splice(Number(k), 1) : delete at[k];
          else at[k] = pick(nasty);
          break;
        }
      }
      const res = parseScenarioObject({ version: 1, chapters: [raw] });
      if (!res.pack) {
        expect(res.error).toBeTruthy();
        continue;
      }
      used++;
      use(res.pack.chapters[0]);
    }
    expect(used).toBeGreaterThan(500);
  });
});
