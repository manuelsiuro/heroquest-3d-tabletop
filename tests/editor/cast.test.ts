import { describe, expect, it } from 'vitest';
import { HAUNT } from '../../src/content/bestiary/haunting';
import { FINDS } from '../../src/content/finds/finds';
import { isCreature, MONSTERS } from '../../src/content/monsters';
import { TRADER_IDS } from '../../src/content/traders';
import { isStoryFoe } from '../../src/engine/casting';
import { createGame, freshParty } from '../../src/engine/state';
import type { QuestDef } from '../../src/engine/types';
import { validateQuest } from '../../src/engine/validate';
import { asWritten, castAt, castOf, castReport } from '../../editor/core/cast';
import {
  FIND_LIST,
  filterFinds,
  filterMonsters,
  goodsLabel,
  habitatFits,
  HABITAT_LABELS,
  HABITAT_MIN_KINDS,
  MONSTER_LIST,
  traderDeals,
} from '../../editor/core/catalog';
import { exportAsciiOverview, exportQuestTs, serializeScenario } from '../../editor/core/codec';
import { parseScenario } from '../../src/scenario/parseScenario';
import { duplicate } from '../../editor/core/fragment';
import { autoCropMap, createBlankChapter, createBlankQuest, createBlankScenario, resizeMap, shiftMap } from '../../editor/core/grid';
import {
  entityAtTile,
  eraseAtTile,
  moveTrader,
  placeChest,
  placeMonster,
  placeTrader,
  toggleHabitat,
  updateChest,
  updateMonster,
  updateQuestSettings,
  updateTrader,
} from '../../editor/core/ops';
import { removeSelected } from '../../editor/core/selecting';
import { applyQuickFix, diagnoseChapter } from '../../editor/core/validate';
import { registerEditorQuest } from '../../editor/runtime/questRegistry';
import { partyForPreset, runBalanceSimulation } from '../../editor/runtime/simulator';

const NONE = { text: '', habitat: '', tier: 0, rank: '' } as const;

/** The blank quest with habitats, a story foe, ordinary foes, a bounty chest, a trader and a prize. */
function livelyQuest(): QuestDef {
  let q = createBlankQuest();
  q = updateQuestSettings(q, { habitats: ['warrens', 'orcholds'], depth: 1, prize: 'random' });
  q = placeMonster(q, 15, 8, 'trembling_ooze', { fixed: true }).quest;
  for (const [x, y] of [[13, 3], [15, 3], [14, 5]]) q = placeMonster(q, x, y, 'orc').quest;
  q = placeChest(q, 4, 5, { gold: 20, kind: 'ornate', bounty: true }).quest;
  q = placeTrader(q, 10, 9, 'apothecary').quest;
  return q;
}

describe('editor catalogues', () => {
  it('lists every kind and finds them by either name, without accents', () => {
    expect(MONSTER_LIST).toHaveLength(Object.keys(MONSTERS).length);
    const ogre = MONSTER_LIST.find((m) => m.id === 'trunkbearer_ogre')!;
    expect(filterMonsters({ ...NONE, text: ogre.label.toUpperCase() })).toContain(ogre);
    expect(filterMonsters({ ...NONE, text: ogre.labelFr })).toContain(ogre);
    const accented = MONSTER_LIST.find((m) => /[éèê]/.test(m.labelFr))!;
    expect(filterMonsters({ ...NONE, text: accented.labelFr.replace(/[éèê]/g, 'e') })).toContain(accented);
    expect(filterMonsters({ ...NONE, text: 'no such foe' })).toEqual([]);
  });

  it('filters by habitat, tier and rank', () => {
    const list = filterMonsters({ ...NONE, habitat: 'giants', tier: 3 });
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((m) => m.habitat === 'giants' && m.tier === 3)).toBe(true);
    expect(filterMonsters({ ...NONE, rank: 'base' })).toHaveLength(17);
    expect(filterMonsters({ ...NONE, rank: 'lord' }).every((m) => m.stats.signature)).toBe(true);
    expect(MONSTER_LIST.every((m) => m.threat > 0 && m.label && m.labelFr)).toBe(true);
  });

  it('lists every find with its category, names goods and traders', () => {
    expect(FIND_LIST).toHaveLength(Object.keys(FINDS).length);
    expect(filterFinds('', 'rune', 0).every((f) => FINDS[f.id].kind === 'rune')).toBe(true);
    expect(filterFinds('oathblade', '', 0).map((f) => f.id)).toEqual(['oathblade']);
    expect(goodsLabel({ item: 'draught' })).toBe('Healing Draught');
    expect(goodsLabel({ find: 'oathblade' })).toBe('Oathblade');
    for (const id of TRADER_IDS) expect(traderDeals(id)).toMatch(/^Deals in .+\.$/);
  });

  it('says which habitats suit the setting and the depth, best first', () => {
    const fits = habitatFits({ id: 'x', order: 0, depth: 0, biome: 'mine' });
    expect(fits).toHaveLength(Object.keys(HABITAT_LABELS).length);
    expect(fits[0].biome && fits[0].kinds >= HABITAT_MIN_KINDS).toBe(true);
    expect(fits.some((f) => !f.biome)).toBe(true);
    expect(habitatFits({ id: 'x', order: 0, biome: 'throne' }).every((f) => f.biome)).toBe(true);
  });
});

describe('editor operations on what a game draws', () => {
  it('places, changes, moves, duplicates, erases and deletes traders', () => {
    let q = createBlankQuest();
    const [x, y, x2, y2] = [6, 3, 7, 4];
    q = placeTrader(q, x, y, 'smith').quest;
    expect(placeTrader(q, x, y, 'scribe').quest.traders).toEqual([{ trader: 'scribe', x, y }]);
    expect(entityAtTile(q, x, y)).toEqual({ kind: 'trader', index: 0 });
    q = updateTrader(q, 0, { trader: 'peddler' });
    q = moveTrader(q, 0, x2, y2);
    expect(q.traders).toEqual([{ trader: 'peddler', x: x2, y: y2 }]);
    expect(moveTrader(q, 0, 0, 0)).toBe(q); // rock

    const dup = duplicate({ ...createBlankChapter(), quest: q }, { kind: 'trader', index: 0 });
    expect(dup.selection).toEqual({ kind: 'trader', index: 1 });
    expect(dup.chapter!.quest.traders).toHaveLength(2);
    expect([dup.chapter!.quest.traders![1].x, dup.chapter!.quest.traders![1].y]).not.toEqual([x2, y2]);

    expect(removeSelected(dup.chapter!.quest, dup.selection!).traders).toHaveLength(1);
    expect(eraseAtTile(q, x2, y2).traders).toBeUndefined();
  });

  it('shifts, crops and resizes traders with the map', () => {
    const q = placeTrader(createBlankQuest(), 6, 3, 'jeweller').quest;
    expect(shiftMap(q, 1, 1).traders).toEqual([{ trader: 'jeweller', x: 7, y: 4 }]);
    const big = resizeMap(q, q.map[0].length + 10, q.map.length + 10, { anchor: 'se' });
    expect(big.traders).toEqual([{ trader: 'jeweller', x: 16, y: 13 }]);
    const cropped = autoCropMap(big, 1);
    const t = cropped.traders![0];
    expect(cropped.map[t.y][t.x]).toBe(q.map[3][6]);
    expect(resizeMap(q, 8, 6, { anchor: 'se' }).traders).toBeUndefined();
  });

  it('keeps story flags, chest contents and quest settings tidy', () => {
    let q = placeMonster(createBlankQuest(), 2, 2, 'orc', { fixed: true }).quest;
    const i = q.monsters.findIndex((m) => m.fixed);
    expect(isStoryFoe(q.monsters[i])).toBe(true);
    q = updateMonster(q, i, { fixed: undefined });
    expect('fixed' in q.monsters[i]).toBe(false);
    expect(isStoryFoe({ type: 'orc', x: 0, y: 0, key: 'iron' })).toBe(true);

    let c = placeChest(createBlankQuest(), 2, 2, { bounty: true });
    c = { ...c, quest: updateChest(c.quest, c.index, { valuables: ['garnet'] }) };
    expect(c.quest.chests[c.index]).toMatchObject({ bounty: true, valuables: ['garnet'] }); // a plain chest may hold both
    const chosen = updateChest(c.quest, c.index, { finds: ['oathblade'] }).chests[c.index];
    expect(chosen.finds).toEqual(['oathblade']);
    expect('bounty' in chosen).toBe(false);
    expect('finds' in updateChest(c.quest, c.index, { finds: [] }).chests[c.index]).toBe(false);

    const set = toggleHabitat(createBlankQuest(), 'webs');
    expect(set.habitats).toEqual(['webs']);
    expect('habitats' in toggleHabitat(set, 'webs')).toBe(false);
    const cleared = updateQuestSettings({ ...set, depth: 2, prize: 'random' }, { depth: undefined, prize: undefined });
    expect('depth' in cleared || 'prize' in cleared).toBe(false);
  });
});

describe('editor cast preview', () => {
  it('shows what the game of that seed draws, story foes unchanged', () => {
    const ch = createBlankChapter();
    const q = (ch.quest = livelyQuest());
    const reg = registerEditorQuest(ch);
    expect(validateQuest(q)).toEqual([]);
    const ooze = q.monsters.find((m) => m.fixed)!;
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const cast = castOf(q, seed)!;
      expect(castAt(cast, ooze)?.type).toBe('trembling_ooze');
      expect(cast.chests.at(-1)!.finds).toHaveLength(1);
      expect(cast.prize).not.toBeNull();
      expect(cast.traders[0].stock.length).toBeGreaterThan(0);
      const s = createGame(reg.quest, freshParty(), seed);
      expect(s.monsters.map((m) => m.type)).toEqual(cast.monsters.map((m) => m.type));
      expect(s.prize).toBe(cast.prize);
      seen.add(cast.monsters.map((m) => m.type).join());
    }
    reg.dispose();
    expect(seen.size).toBeGreaterThan(3);
    expect(castOf(asWritten(q), 3)!.monsters).toEqual(q.monsters);
    expect(castOf({ ...q, monsters: [{ type: 'orc', x: 999, y: 0 }] }, 1)).toBeNull();
  });

  it('reports what may turn up over fifty games, and warns of too many models', () => {
    const q = livelyQuest();
    const r = castReport(q)!;
    expect(r.games).toBe(50);
    expect(r.foes.find((f) => f.id === 'trembling_ooze')?.games).toBe(50);
    expect(r.foes.some((f) => isCreature(f.id) && f.games < 50)).toBe(true);
    expect(r.findsPerGame).toBeGreaterThanOrEqual(1);
    expect(r.prizes.reduce((n, p) => n + p.games, 0)).toBe(50);
    expect(r.stock.length).toBeGreaterThan(0);
    expect(r.models.max).toBeLessThanOrEqual(HAUNT.figures + 1); // the wanderer comes from the rooms' own kinds
    // a story crowd of ten different creatures is too much
    const kinds = filterMonsters({ ...NONE, rank: 'common' }).slice(0, HAUNT.figures + 1);
    const crowd = { ...q, monsters: kinds.map((m, i) => ({ type: m.id, x: q.monsters[0].x, y: q.monsters[0].y, id: `k${i}` })) };
    expect(castReport(crowd, 3)!.models.over).toEqual([1, 2, 3]);
  });

  it('plays the same cast in the simulator, with or without finds in the kits', async () => {
    const ch = createBlankChapter('sim_cast', 1);
    ch.quest = { ...livelyQuest(), id: 'sim_cast', order: 1 };
    const cast = castOf(ch.quest, 5)!;
    const run = await runBalanceSimulation(ch, { preset: 'chapter', runs: 1, startSeed: 5, finds: true });
    // monsters called in the fight may add to those of the cast
    expect(run.seeds[0].totalMonsters).toBeGreaterThanOrEqual(cast.monsters.length);

    const kit = partyForPreset('veteran', 0, 3);
    expect(kit.every((h) => Object.keys(h.finds.worn).length + h.finds.spare.length + h.finds.pack.length > 0)).toBe(true);
    expect(partyForPreset('veteran', 0, 3)).toEqual(kit);
    expect(partyForPreset('veteran', 0, 4)).not.toEqual(kit);
    expect(partyForPreset('veteran', 0, 3, false).every((h) => !Object.keys(h.finds.worn).length)).toBe(true);
    expect(partyForPreset('fresh', 9, 3)).toEqual(freshParty());
  });

  it('registers a quest under its own id, whatever the order of release', () => {
    const a = createBlankChapter('same_id', 0);
    const one = registerEditorQuest(a);
    const two = registerEditorQuest(a);
    one.dispose();
    expect(() => createGame(two.quest, freshParty(), 1)).not.toThrow();
    two.dispose();
  });
});

describe('editor codec and checks for what a game draws', () => {
  const pack = () => {
    const p = createBlankScenario();
    p.chapters[0].quest = { ...livelyQuest(), prize: 'oathblade' };
    return p;
  };

  it('exports every new field and reads it back from JSON', () => {
    const p = pack();
    const back = parseScenario(serializeScenario(p));
    expect(back.error).toBeUndefined();
    expect(back.pack!.chapters[0].quest).toEqual(JSON.parse(JSON.stringify(p.chapters[0].quest)));

    const ts = exportQuestTs(p.chapters[0]);
    for (const part of ["habitats: ['warrens', 'orcholds']", 'depth: 1', "prize: 'oathblade'", "trader: 'apothecary'", 'fixed: true', 'bounty: true']) expect(ts).toContain(part);
    // the exported object is the quest
    const literal = ts.slice(ts.indexOf('= {') + 2, ts.lastIndexOf(';'));
    expect(new Function(`return (${literal})`)()).toEqual(JSON.parse(JSON.stringify(p.chapters[0].quest)));

    const ascii = exportAsciiOverview(p.chapters[0].quest);
    expect(ascii).toContain('habitats: warrens, orcholds');
    expect(ascii).toContain('story foes: ');
    expect(ascii).toContain('traders: apothecary@');
    expect(ascii).toContain('bounty@');
    expect(ascii).toContain('prize oathblade');
  });

  it('refuses untrusted JSON that names what the game does not know', () => {
    const broken: Array<[string, (q: Record<string, any>) => void]> = [
      ['monster 1: type: unknown "dragonlord"', (q) => (q.monsters[0].type = 'dragonlord')],
      ['monster 1: type: unknown "constructor"', (q) => (q.monsters[0].type = 'constructor')],
      ['fixed can only be true', (q) => (q.monsters[0].fixed = 'yes')],
      ['monster 1: x must be a whole number', (q) => (q.monsters[0].x = '3')],
      ['unknown "excalibur"', (q) => (q.chests.at(-1).finds = ['excalibur'])],
      ['valuables must be a list', (q) => (q.chests.at(-1).valuables = 'garnet')],
      ['unknown "plate"', (q) => (q.chests.at(-1).items = ['plate'])],
      ['kind: unknown "barrel"', (q) => (q.chests.at(-1).kind = 'barrel')],
      ['bounty can only be true', (q) => (q.chests.at(-1).bounty = 1)],
      ['trader: unknown "banker"', (q) => (q.traders[0].trader = 'banker')],
      ['traders must be a list', (q) => (q.traders = {})],
      ['unknown "moon"', (q) => (q.habitats = ['moon'])],
      ['depth must be a whole number, 0 to 2', (q) => (q.depth = 3)],
      ['prize: unknown', (q) => (q.prize = 'gold')],
      ['rune: unknown', (q) => (q.rune = 'oathblade')],
      ['wanderer: unknown', (q) => (q.wanderer = 'cow')],
      ['trigger 1: spawn must be a list', (q) => (q.triggers = [{ id: 'a', when: { kind: 'round', n: 3 } }])],
    ];
    for (const [message, breakIt] of broken) {
      const raw = JSON.parse(serializeScenario(pack()));
      breakIt(raw.chapters[0].quest);
      const res = parseScenario(JSON.stringify(raw));
      expect(res.pack, message).toBeUndefined();
      expect(res.error).toContain(message);
      expect(res.error).toMatch(/^Chapter 1: /);
    }
  });

  it('finds a badly placed trader and moves it where the heroes can reach it', () => {
    const ch = createBlankChapter();
    const [sx, sy] = ch.quest.start[0];
    ch.quest = placeTrader(ch.quest, 0, 0, 'smith').quest; // in the rock
    ch.quest = { ...ch.quest, traders: [...ch.quest.traders!, { trader: 'scribe', x: sx, y: sy }] }; // on a hero
    const issues = diagnoseChapter(ch).filter((i) => i.fixId === 'move-traders');
    expect(issues.length).toBeGreaterThanOrEqual(2);
    expect(issues[0].selection).toEqual({ kind: 'trader', index: 0 });
    const fixed = applyQuickFix(ch, 'move-traders');
    expect(validateQuest(fixed.quest)).toEqual([]);
    expect(fixed.quest.traders!.map((t) => t.trader)).toEqual(['smith', 'scribe']);
  });

  it('warns of habitats that draw nothing, and drops the unfit ones', () => {
    const ch = createBlankChapter();
    ch.quest = { ...livelyQuest(), depth: 0 };
    const weak = habitatFits(ch.quest).find((f) => f.kinds < HABITAT_MIN_KINDS)!.id;
    ch.quest.habitats = ['warrens', weak];
    expect(diagnoseChapter(ch).some((i) => i.fixId === 'drop-unfit-habitats')).toBe(true);
    expect(applyQuickFix(ch, 'drop-unfit-habitats').quest.habitats).toEqual(['warrens']);

    ch.quest.monsters = ch.quest.monsters.map((m) => ({ ...m, fixed: true }));
    expect(diagnoseChapter(ch).some((i) => i.message.includes('no room is drawn anew'))).toBe(true);
    ch.quest.id = 'delve-long-2-0-3';
    expect(diagnoseChapter(ch).some((i) => i.message.includes('Habitats draw nothing here'))).toBe(true);
  });
});
