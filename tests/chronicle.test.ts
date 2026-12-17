// 0.6 chronicle lines (belt items, loot, smoke, critical hits, kill streaks, the new treasure cards),
// 0.7 ones (the Ash Tide, event cards, terrain, rooms, braziers, shrines), 0.8 ones (trinkets, elites,
// things to use in a room, monsters' own ways) and 0.9 ones (new places: the collapse, falling masonry,
// rising water) give known keys, and read without a missing key or placeholder in both languages.
import { describe, expect, it } from 'vitest';
import { ASHGATE } from '../src/content/quests/q0-ashgate';
import { createGame, freshParty } from '../src/engine/state';
import { BELT_ITEMS, GameEvent, TERRAINS } from '../src/engine/types';
import { BELT_NUMBERS } from '../src/content/items';
import { DREAD } from '../src/content/dread';
import { EVENT_CARDS, ROOM_WEIGHTS } from '../src/content/events';
import { monsterVisible, visibleOf } from '../src/engine/queries';
import { hasKey, setLang, t, type Lang } from '../src/i18n';
import { beltError, beltRule } from '../src/ui/contentText';
import { linesFor, lootGoldOf, newNarration } from '../src/ui/chronicle';
import { TextRef } from '../src/ui/text';
import { TIDE_EFFECTS, TIDE_FALLS, tideRises } from '../src/ui/tide';
import { TRINKET } from '../src/content/trinkets';
import { monsterName } from '../src/ui/text';
import { BELLFIELD } from '../src/content/quests/bellfield';
import { FALLINGHALL } from '../src/content/quests/fallinghall';
import { SUNKEN } from '../src/content/quests/sunken';
import { CINDERS } from '../src/content/quests/q3-cinders';
import { COLLAPSE } from '../src/content/collapse';
import { EVENTS } from '../src/content/events';
import { beginCollapse, devStep, raiseWater } from '../src/engine/devOps';
import { exitDistance, objectiveProgress, objectiveUrgent } from '../src/ui/hud/TopBar';
import type { GameState } from '../src/engine/types';

const s = createGame(ASHGATE, freshParty(), 1);
const goblin = s.monsters[0];

function render(r: TextRef, lang: Lang): string {
  const p: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(r.p ?? {})) p[k] = typeof v === 'object' ? render(v, lang) : v;
  return t(r.k, p, lang);
}

/** Every key a line uses, nested ones included. */
function keysOf(r: TextRef): string[] {
  return [r.k, ...Object.values(r.p ?? {}).flatMap((v) => (typeof v === 'object' ? keysOf(v) : []))];
}

function check(e: GameEvent, expected: string[]) {
  const lines = linesFor([e], s);
  expect(lines.map((l) => l.text.k)).toEqual(expected);
  for (const l of lines) {
    for (const k of keysOf(l.text)) if (!k.startsWith('{')) expect(`${k} ${hasKey(k)}`).toBe(`${k} true`);
    for (const lang of ['en', 'fr'] as const) {
      const text = render(l.text, lang);
      expect(text).not.toMatch(/\{\w+\}/);
      expect(text).not.toContain('nothing');
    }
  }
  return lines;
}

describe('chronicle 0.6', () => {
  it('narrates the belt items', () => {
    expect(check({ t: 'use', hero: 'sellsword', item: 'fire_flask', x: 3, y: 4 }, ['log.use.fire_flask'])[0].tone).toBe('combat');
    check({ t: 'use', hero: 'ranger', item: 'smoke_bomb', target: 'ranger' }, ['log.use.smoke_bomb']);
    expect(check({ t: 'use', hero: 'arcanist', item: 'ember_scroll', target: goblin.id }, ['log.use.ember_scroll'])[0].tone).toBe('magic');
    check({ t: 'smoke', x: 1, y: 1, r: 2 }, ['log.smoke']);
    check({ t: 'smokeFade', x: 1, y: 1 }, ['log.smokeFade']);
    // the flask's burns on foes read as combat, not as danger
    expect(check({ t: 'damage', to: { kind: 'monster', id: goblin.id }, amount: 1, cause: 'fire' }, ['log.damage'])[0].tone).toBe('combat');
  });

  it('narrates drops and gathering, and keeps the gold for the results', () => {
    check({ t: 'loot', id: 'l1', x: 2, y: 2, gold: 25, items: ['fire_flask'], from: goblin.id }, ['log.loot']);
    check({ t: 'loot', id: 'l2', x: 2, y: 2, gold: 25, items: [], from: '' }, ['log.lootFound']);
    const a = check({ t: 'gather', hero: 'sellsword', id: 'l1', gold: 25, items: ['smoke_bomb'] }, ['log.gather']);
    const b = check({ t: 'gather', hero: 'runesmith', id: 'l2', gold: 40, items: [], end: true }, ['log.gatherEnd']);
    expect(a[0].tone).toBe('treasure');
    expect(lootGoldOf([...a, ...b])).toBe(65);
  });

  it('marks critical hits and kill streaks', () => {
    const crit = check(
      {
        t: 'attack',
        from: { kind: 'hero', id: 'sellsword' },
        to: { kind: 'monster', id: goblin.id },
        ranged: false,
        atk: ['blade', 'blade'],
        def: [],
        hits: 2,
        blocks: 0,
        damage: 3,
        crit: true,
      },
      ['log.crit'],
    );
    expect(crit[0].tone).toBe('combat');
    expect(render(crit[0].text, 'en')).toMatch(/^Critical! .*strikes/);
    const kill = check({ t: 'death', who: { kind: 'monster', id: goblin.id }, by: 'sellsword', streak: 2 }, ['log.deathBy', 'log.streak']);
    expect(render(kill[1].text, 'fr')).toContain('2');
    check({ t: 'death', who: { kind: 'monster', id: goblin.id } }, ['log.death']);
  });

  it('says what a treasure card gave', () => {
    expect(render(check({ t: 'card', hero: 'runesmith', card: 'cache', gear: 'helm' }, ['log.cardGear'])[0].text, 'en')).toContain('Helm');
    expect(render(check({ t: 'card', hero: 'runesmith', card: 'cache', gold: 50 }, ['log.cardCacheGold'])[0].text, 'en')).toContain('50');
    check({ t: 'card', hero: 'ranger', card: 'ember_scroll', items: ['ember_scroll'] }, ['log.cardItem']);
    check({ t: 'card', hero: 'ranger', card: 'draught', items: ['draught'] }, ['log.card']);
    check({ t: 'card', hero: 'ranger', card: 'gem', gold: 60 }, ['log.card']);
  });

  it('quotes the belt items’ numbers from the data', () => {
    for (const lang of ['en', 'fr'] as const) {
      setLang(lang);
      for (const id of BELT_ITEMS) expect(beltRule(id)).not.toMatch(/\{\w+\}/);
      expect(beltRule('fire_flask')).toContain(`${BELT_NUMBERS.flaskRange}`);
      expect(beltRule('smoke_bomb')).toContain(`${BELT_NUMBERS.smokeRadius}`);
      expect(beltRule('ember_scroll')).toContain(`${BELT_NUMBERS.scrollDice}`);
    }
    setLang('en');
  });
});

// 0.7 chronicle lines: the Ash Tide, dungeon event cards, terrain, rooms, braziers and shrines.
describe('chronicle 0.7', () => {
  it('tells the tide only when it matters', () => {
    expect(check({ t: 'dread', value: 4, delta: -3, level: 0, cause: 'kindle' }, ['log.tideFalls'])[0].tone).toBe('magic');
    check({ t: 'dread', value: 2, delta: -2, level: 0, cause: 'shrine' }, ['log.tideFalls']);
    check({ t: 'dread', value: 0, delta: -4, level: 0, cause: 'oil' }, ['log.tideFalls']);
    check({ t: 'dread', value: 3, delta: -3, level: 0, cause: 'seal' }, ['log.tideFalls']);
    // the round's slow rise, searches and traps, and small event moves stay quiet
    check({ t: 'dread', value: 5, delta: 1, level: 0, cause: 'round' }, []);
    check({ t: 'dread', value: 5, delta: 1, level: 0, cause: 'search' }, []);
    check({ t: 'dread', value: 5, delta: 1, level: 0, cause: 'trap' }, []);
    check({ t: 'dread', value: 5, delta: 1, level: 0, cause: 'event' }, []);
    expect(render(check({ t: 'dread', value: 7, delta: 2, level: 1, cause: 'event' }, ['log.tideRises'])[0].text, 'en')).toContain(`7/${DREAD.max}`);
  });

  it('says what a new tide level brings', () => {
    for (let level = 1; level <= DREAD.levels.length; level++) {
      const up = check({ t: 'dreadLevel', level, rising: true }, ['log.tideUp']);
      expect(up[0].tone).toBe('danger');
      expect(render(up[0].text, 'en')).toContain(t(`dread.level${level}`, {}, 'en'));
    }
    expect(render(check({ t: 'dreadLevel', level: 1, rising: true }, ['log.tideUp'])[0].text, 'en')).toContain(`${DREAD.walkBonus}`);
    expect(render(check({ t: 'dreadLevel', level: 2, rising: true }, ['log.tideUp'])[0].text, 'fr')).toContain(`${DREAD.tideEvery}`);
    expect(check({ t: 'dreadLevel', level: 0, rising: false }, ['log.tideDown'])[0].tone).toBe('magic');
  });

  it('names every event card', () => {
    for (const c of EVENT_CARDS) {
      const told = ['quiet', 'kings_voice', 'whispers', 'cold_water', 'undertow'].includes(c.id);
      check({ t: 'dungeon', card: c.id }, [told ? 'log.eventDesc' : 'log.event']);
    }
    expect(check({ t: 'dungeon', card: 'omen_of_light' }, ['log.event'])[0].tone).toBe('treasure');
    expect(check({ t: 'dungeon', card: 'collapse' }, ['log.event'])[0].tone).toBe('danger');
    expect(check({ t: 'dungeon', card: 'quiet' }, ['log.eventDesc'])[0].tone).toBe('info');
  });

  it('tells ground an event changes, not the rest', () => {
    for (const terrain of TERRAINS) {
      const nar = newNarration();
      const lines = linesFor([{ t: 'dungeon', card: 'tremor' }, { t: 'terrain', tiles: [1, 2, 3], terrain }], s, s.round, nar);
      expect(lines.map((l) => l.text.k)).toEqual(['log.event', `log.terrain.${terrain}`]);
      for (const l of lines) for (const lang of ['en', 'fr'] as const) expect(render(l.text, lang)).not.toMatch(/\{\w+\}/);
    }
    // a brazier's light, the developer tool, a turn after the card: no line
    check({ t: 'terrain', tiles: [4], terrain: null }, []);
    check({ t: 'terrain', tiles: [4], terrain: 'rubble' }, []);
    const nar = newNarration();
    const after = linesFor([{ t: 'dungeon', card: 'tremor' }, { t: 'select', hero: 'ranger' }, { t: 'terrain', tiles: [4], terrain: 'rubble' }], s, s.round, nar);
    expect(after.map((l) => l.text.k)).toEqual(['log.event']);
    // the context lasts across one-at-a-time calls, as the game screen makes them
    const one = newNarration();
    linesFor([{ t: 'dungeon', card: 'lights_out' }], s, s.round, one);
    expect(linesFor([{ t: 'terrain', tiles: [5, 6], terrain: 'dark' }], s, s.round, one).map((l) => l.text.k)).toEqual(['log.terrain.dark']);
  });

  it('narrates carts, vents, rooms, shrines, braziers and falls', () => {
    check({ t: 'cart', tiles: [1, 2, 3, 4] }, ['log.cart']);
    expect(render(check({ t: 'vents', tiles: [1, 2] }, ['log.vents'])[0].text, 'en')).toContain('2 tiles');
    check({ t: 'erupt', tiles: [1, 2] }, ['log.erupt']);
    for (const kind of ['ambush', 'omen', 'shrine', 'cache'] as const) check({ t: 'room', hero: 'sellsword', room: 1, kind }, [`room.${kind}`]);
    expect(render(check({ t: 'pray', hero: 'runesmith', id: 'p9', heal: 2 }, ['log.pray'])[0].text, 'en')).toContain('2');
    check({ t: 'pray', hero: 'runesmith', id: 'p9', heal: 0 }, ['log.prayNoHeal']);
    check({ t: 'kindle', hero: 'arcanist', id: 'f0' }, ['log.kindleBrazier']);
    check({ t: 'fall', id: goblin.id }, ['log.fall']);
    check({ t: 'use', hero: 'ranger', item: 'lantern_oil', target: 'ranger' }, ['log.use.lantern_oil']);
    expect(check({ t: 'damage', to: { kind: 'hero', id: 'ranger' }, amount: 1, cause: 'hazard' }, ['log.damage'])[0].tone).toBe('danger');
    expect(check({ t: 'damage', to: { kind: 'monster', id: goblin.id }, amount: 2, cause: 'hazard' }, ['log.damage'])[0].tone).toBe('combat');
    check({ t: 'heal', to: 'ranger', amount: 1, cause: 'event' }, ['log.heal']);
  });

  it('keeps an unseen arrival a mystery, once per step', () => {
    const hidden = s.monsters.find((m) => !monsterVisible(s, visibleOf(s), m))!;
    expect(hidden).toBeDefined();
    check({ t: 'spawn', id: hidden.id, type: hidden.type, cause: 'tide' }, ['log.spawnTide']);
    check({ t: 'spawn', id: hidden.id, type: hidden.type, cause: 'event' }, ['log.spawnHidden']);
    check({ t: 'spawn', id: hidden.id, type: hidden.type, cause: 'room' }, ['log.spawn']);
    const two = linesFor(
      [
        { t: 'spawn', id: hidden.id, type: hidden.type, cause: 'event' },
        { t: 'spawn', id: hidden.id, type: hidden.type, cause: 'event' },
      ],
      s
    );
    expect(two.map((l) => l.text.k)).toEqual(['log.spawnHidden']);
    // one the party sees is named
    const near = structuredClone(s);
    const h = near.heroes[0];
    const m = near.monsters[0];
    m.x = h.x + 1;
    m.y = h.y;
    if (monsterVisible(near, visibleOf(near), m)) {
      expect(linesFor([{ t: 'spawn', id: m.id, type: m.type, cause: 'event' }], near).map((l) => l.text.k)).toEqual(['log.spawn']);
    }
  });

  it('has every text the tide, events, terrain and rooms show', () => {
    const keys = [
      ...EVENT_CARDS.flatMap((c) => [`event.${c.id}`, `event.${c.id}.desc`]),
      ...TERRAINS.flatMap((k) => [`terrain.${k}`, `terrain.${k}.desc`]),
      ...ROOM_WEIGHTS.flatMap(([k]) => [`help.room.${k}`, `help.rooms.${k}`, ...(k === 'quiet' ? [] : [`room.${k}`])]),
      ...[0, 1, 2, 3].map((n) => `dread.level${n}`),
      ...TIDE_FALLS.map((f) => f.key),
      'act.kindle',
      'act.pray',
      'err.noTide',
    ];
    for (const k of keys) expect(`${k} ${hasKey(k)}`).toBe(`${k} true`);
    for (const lang of ['en', 'fr'] as const) {
      setLang(lang);
      expect(beltRule('lantern_oil')).toContain(`${-DREAD.oil}`);
      for (const e of TIDE_EFFECTS) expect(render(e.text, lang)).not.toMatch(/\{\w+\}/);
      expect(render(tideRises(), lang)).toContain(`${DREAD.roundFrom}`);
    }
    setLang('en');
    expect(beltError('lantern_oil', 'err.noTarget')).toBe('err.noTide');
    expect(beltError('ember_scroll', 'err.noTarget')).toBe('err.noTarget');
  });
});

// 0.8 chronicle lines: trinkets, elites, things to use in a room, monsters with their own ways.
describe('chronicle 0.8', () => {
  it('narrates trinket offers and choices', () => {
    const boss = check({ t: 'offer', hero: 'ranger', options: ['bloodstone', 'owl_lens', 'iron_knot'], source: 'boss' }, ['log.offer.boss']);
    expect(boss[0].tone).toBe('treasure');
    expect(render(boss[0].text, 'en')).toContain('3');
    check({ t: 'offer', hero: 'ranger', options: ['bloodstone', 'owl_lens', 'iron_knot'], source: 'reliquary' }, ['log.offer.reliquary']);
    expect(render(check({ t: 'pick', hero: 'ranger', trinket: 'owl_lens' }, ['log.pick'])[0].text, 'fr')).toContain('Lentille de chouette');
    expect(check({ t: 'pick', hero: 'ranger', trinket: null }, ['log.pickNone'])[0].tone).toBe('info');
    expect(render(check({ t: 'sigil', hero: 'sellsword' }, ['log.sigil'])[0].text, 'en')).toContain(`${TRINKET.sigilBody} Body`);
    check({ t: 'heal', to: 'sellsword', amount: 1, cause: 'trinket' }, ['log.healTrinket']);
  });

  it('tells traps the owl lens spots on a walk apart from a search', () => {
    const walk = linesFor(
      [
        { t: 'step', who: { kind: 'hero', id: 'ranger' }, x: 2, y: 2 },
        { t: 'found', traps: 2, secrets: 0, hero: 'ranger' },
      ],
      s,
    );
    expect(walk.map((l) => l.text.k)).toEqual(['log.owl']);
    expect(render(walk[0].text, 'fr')).toContain('2 pièges cachés');
    check({ t: 'found', traps: 1, secrets: 0, hero: 'ranger' }, ['log.found']);
  });

  it('narrates barrels, chandeliers, portcullises, statues and bridges', () => {
    check({ t: 'explode', id: 's1', x: 1, y: 1 }, ['log.explode']);
    check({ t: 'chandelier', id: 's1', x: 1, y: 1 }, ['log.chandelier']);
    // the lever's portcullis tells it
    check({ t: 'lever', id: 's1', on: true }, []);
    check({ t: 'gate', id: 'd1', open: true }, ['log.gate.open']);
    check({ t: 'gate', id: 'd1', open: false }, ['log.gate.shut']);
    check({ t: 'shove', id: 's1', x: 1, y: 1 }, ['log.shove']);
    expect(check({ t: 'shove', id: 's1', x: 1, y: 1, filled: true }, ['log.shoveFill'])[0].tone).toBe('treasure');
    check({ t: 'cut', id: 's1', tiles: [1, 2] }, ['log.cut']);
  });

  it('narrates bones, lurkers, rituals and draining elites', () => {
    check({ t: 'bones', id: goblin.id, x: 1, y: 1 }, ['log.bones']);
    expect(check({ t: 'rise', id: goblin.id, x: 1, y: 1 }, ['log.rise'])[0].tone).toBe('danger');
    expect(check({ t: 'crush', id: goblin.id, hero: 'runesmith' }, ['log.crush'])[0].tone).toBe('victory');
    check({ t: 'lurk', id: goblin.id, hero: 'arcanist' }, ['log.lurk']);
    check({ t: 'ritual', id: goblin.id, stage: 'begin' }, ['log.ritual.begin']);
    check({ t: 'ritual', id: goblin.id, stage: 'done' }, ['log.ritual.done']);
    expect(check({ t: 'ritual', id: goblin.id, stage: 'broken' }, ['log.ritual.broken'])[0].tone).toBe('combat');
    check({ t: 'drain', id: goblin.id, amount: 1 }, ['log.drain']);
  });

  it('names an elite by its trait, in agreement in French', () => {
    expect(render(monsterName({ type: 'orc', elite: 'burning' }), 'en')).toBe('Burning Orc Brute');
    expect(render(monsterName({ type: 'orc', elite: 'burning' }), 'fr')).toBe('Brute orque ardente');
    expect(render(monsterName({ type: 'goblin', elite: 'armoured' }), 'fr')).toBe('Gobelin rôdeur cuirassé');
    expect(render(monsterName({ type: 'sentinel', elite: 'armoured' }), 'fr')).toBe('Sentinelle de pierre cuirassée');
    expect(render(monsterName({ type: 'ghoul' }), 'en')).toBe('Ghoul');
    // an elite that comes into sight is announced as one; its name carries the trait in every line
    const elite = structuredClone(s);
    const m = elite.monsters[0];
    m.elite = 'swift';
    const h = elite.heroes[0];
    m.x = h.x + 1;
    m.y = h.y;
    if (monsterVisible(elite, visibleOf(elite), m)) {
      const line = linesFor([{ t: 'spawn', id: m.id, type: m.type, cause: 'room', elite: 'swift' }], elite);
      expect(line.map((l) => l.text.k)).toEqual(['log.spawnElite']);
      expect(render(line[0].text, 'en')).toContain('Swift');
    }
    expect(render(linesFor([{ t: 'frozen', id: m.id }], elite)[0].text, 'en')).toContain('Swift');
  });
});

/** Every line for these events, with no missing key or placeholder in either language. */
function lines(events: GameEvent[], st: GameState) {
  const out = linesFor(events, st, st.round, newNarration());
  for (const l of out) {
    for (const k of keysOf(l.text)) if (!k.startsWith('{')) expect(`${k} ${hasKey(k)}`).toBe(`${k} true`);
    for (const lang of ['en', 'fr'] as const) expect(render(l.text, lang)).not.toMatch(/\{\w+\}/);
  }
  return out;
}

// 0.9 chronicle lines and objectives: the collapse of a slay-and-escape quest, falling masonry,
// rising water, the relics of the new places.
describe('chronicle 0.9', () => {
  const hall = createGame(FALLINGHALL, freshParty(), 1);
  const falling = devStep(hall, beginCollapse()).state;

  it('narrates the collapse, its cracks and the heroes caught in it', () => {
    const begin = check({ t: 'collapse' }, ['log.collapse']);
    expect(begin[0].tone).toBe('danger');
    expect(render(begin[0].text, 'en')).toBe('The hall begins to fall! Get out!');
    // one line per band, whatever its size
    expect(render(check({ t: 'cracks', tiles: [1, 2, 3, 4, 5, 6] }, ['log.cracks'])[0].text, 'en')).toContain('next round');
    expect(render(check({ t: 'tumble', hero: 'ranger', x: 2, y: 2 }, ['log.tumble'])[0].text, 'en')).toMatch(/stumbles as the floor falls away/);
    // the cracked floor falling (no event card in play) is told only in a collapse
    expect(lines([{ t: 'terrain', tiles: [1, 2, 3], terrain: 'chasm' }], falling).map((l) => l.text.k)).toEqual(['log.terrain.chasm']);
    expect(lines([{ t: 'terrain', tiles: [1, 2, 3], terrain: 'chasm' }], hall).map((l) => l.text.k)).toEqual([]);
  });

  it('tells a hero getting out of a falling hall, a graveyard and a drowned quarter apart', () => {
    const who = { kind: 'hero', id: 'ranger' } as const;
    expect(check({ t: 'escape', who }, ['log.escape'])[0].tone).toBe('victory');
    expect(lines([{ t: 'escape', who }], falling).map((l) => l.text.k)).toEqual(['log.escapeCollapse']);
    expect(lines([{ t: 'escape', who }], hall).map((l) => l.text.k)).toEqual(['log.escape']);
    expect(lines([{ t: 'escape', who }], createGame(BELLFIELD, freshParty(), 1)).map((l) => l.text.k)).toEqual(['log.escape.graveyard']);
    expect(lines([{ t: 'escape', who }], createGame(SUNKEN, freshParty(), 1)).map((l) => l.text.k)).toEqual(['log.escape.sunken']);
  });

  it('narrates falling masonry, the undertow and ghouls out of graves', () => {
    expect(render(check({ t: 'masonry', tiles: [1, 2, 3] }, ['log.masonry'])[0].text, 'en')).toContain('3 tiles');
    expect(render(check({ t: 'masonry', tiles: [1] }, ['log.masonry'])[0].text, 'fr')).toContain('1 case');
    check({ t: 'masonryFall', tiles: [1, 2, 3] }, ['log.masonryFall']);
    // the undertow's effect has no line of its own: its card tells it
    expect(render(check({ t: 'dungeon', card: 'undertow' }, ['log.eventDesc'])[0].text, 'en')).toContain(`${EVENTS.undertow} squares less`);
    const yard = createGame(BELLFIELD, freshParty(), 1);
    expect(lines([{ t: 'lurk', id: yard.monsters[0].id, hero: 'arcanist' }], yard).map((l) => l.text.k)).toEqual(['log.lurk.grave']);
  });

  it('tells the new cards’ ground, and water that rises with a trigger by its message alone', () => {
    for (const [card, terrain] of [
      ['grave_mist', 'dark'],
      ['rockfall', 'rubble'],
      ['quake', 'rubble'],
      ['swell', 'water'],
    ] as const) {
      const out = lines([{ t: 'dungeon', card }, { t: 'terrain', tiles: [1, 2], terrain }], s);
      expect(out.map((l) => l.text.k)).toEqual(['log.event', `log.terrain.${terrain}`]);
    }
    const drowned = createGame(SUNKEN, freshParty(), 1);
    const rise = devStep(drowned, raiseWater(5, 1));
    expect(rise.events.some((e) => e.t === 'terrain' && e.terrain === 'water')).toBe(true);
    const told = lines([{ t: 'phase', phase: 'heroes', round: 4 }, { t: 'message', key: 'msg.sunken.rising' }, ...rise.events], rise.state);
    expect(told.map((l) => l.text.k).filter((k) => k.startsWith('log.terrain'))).toEqual([]);
    expect(told[0].text.k).toBe('msg.sunken.rising');
  });
});

describe('objective line 0.9', () => {
  it('names the warden to slay, then counts who is still inside once the hall falls', () => {
    setLang('en');
    const hall = createGame(FALLINGHALL, freshParty(), 1);
    expect(objectiveProgress(hall)).toBe('Slay the Stone Seneschal');
    expect(objectiveUrgent(hall)).toBe(false);
    const seen = structuredClone(hall);
    const boss = seen.monsters.find((m) => m.id === 'seneschal')!;
    boss.aware = true;
    expect(objectiveProgress(seen)).toBe(`The Stone Seneschal · Body ${boss.body}/${boss.maxBody}`);
    setLang('fr');
    expect(objectiveProgress(hall)).toBe('Abats le Sénéchal de pierre');
    setLang('en');

    const falling = devStep(hall, beginCollapse()).state;
    expect(falling.collapse).not.toBeNull();
    expect(objectiveProgress(falling)).toBe('Escape! 4 still inside');
    expect(objectiveUrgent(falling)).toBe(true);
    falling.heroes[0].escaped = true;
    expect(objectiveProgress(falling)).toBe('Escape! 3 still inside');
    setLang('fr');
    expect(objectiveProgress(falling)).toBe('Fuis\u202f! Encore 3 à l’intérieur');
    setLang('en');
    // how far the exit is: a number of squares while heroes are inside
    expect(exitDistance(falling)).toBeGreaterThan(COLLAPSE.safe);
  });

  it('names the relic carried', () => {
    const carried = (quest: typeof SUNKEN, relic: string) => {
      const st = createGame(quest, freshParty(), 1);
      expect(objectiveProgress(st)).toBeNull();
      st.heroes[0].relic = relic;
      return st;
    };
    const ledger = carried(SUNKEN, 'drowned_ledger');
    const clapper = carried(BELLFIELD, 'silver_clapper');
    const crown = carried(CINDERS, 'ember_crown');
    const name = t(`hero.${ledger.heroes[0].id}.name`, {}, 'en');
    setLang('en');
    expect(objectiveProgress(ledger)).toBe(`${name} carries the Drowned Ledger`);
    expect(objectiveProgress(clapper)).toBe(`${name} carries the Silver Clapper`);
    expect(objectiveProgress(crown)).toBe(`${name} carries the Ember Crown`);
    setLang('fr');
    expect(objectiveProgress(ledger)).toBe(`Registre noyé aux mains de ${name}`);
    expect(objectiveProgress(clapper)).toBe(`Battant d’argent aux mains de ${name}`);
    expect(objectiveProgress(crown)).toBe(`${name} porte la Couronne de Braise`);
    setLang('en');
    for (const st of [ledger, clapper, crown]) expect(objectiveUrgent(st)).toBe(false);
  });

  it('has every text the new places show', () => {
    const keys = [
      'hud.collapse',
      'hud.collapse.exit',
      'tip.cracked',
      'tip.cracked.desc',
      'tip.masonry',
      'tip.masonry.desc',
      'help.places.title',
      'help.places.body',
      ...['graveyard', 'cavern', 'sunken', 'ruin'].flatMap((k) => [`help.place.${k}`, `help.place.${k}.body`]),
    ];
    for (const k of keys) expect(`${k} ${hasKey(k)}`).toBe(`${k} true`);
    expect(t('hud.collapse.exit', { n: 1 }, 'en')).toBe('Exit: 1 square');
    expect(t('help.place.ruin.body', { band: COLLAPSE.band, safe: COLLAPSE.safe, n: COLLAPSE.tumbleDamage }, 'fr')).toContain(`${COLLAPSE.band} cases`);
  });
});
