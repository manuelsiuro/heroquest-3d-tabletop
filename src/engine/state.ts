import { HEROES } from '../content/heroes';
import { MONSTERS } from '../content/monsters';
import { questById } from '../content/quests';
import { CARDS } from '../content/treasure';
import { boardOf, DIR_OF } from './board';
import { updateVision } from './reducer';
import { hash, shuffle } from './rng';
import { questTerrain, shuffledEvents, startRooms } from './tide';
import { GameState, HERO_ORDER, HeroState, PartyHero, QuestDef } from './types';

export function freshParty(): PartyHero[] {
  return HERO_ORDER.map((cls) => ({
    cls,
    gold: 0,
    equipment: {},
    draughts: cls === 'arcanist' ? 1 : 0,
    holyWater: 0,
    trapKits: 0,
    belt: {},
    schools: HEROES[cls].defaultSchools.slice(),
  }));
}

/** A new game of `quest` for `party`, fully determined by `seed`. */
export function createGame(quest: QuestDef, party: PartyHero[], seed: number): GameState {
  const b = boardOf(quest);
  const heroes: HeroState[] = HERO_ORDER.map((cls, i) => {
    const p = party.find((ph) => ph.cls === cls) ?? freshParty()[i];
    const def = HEROES[cls];
    const [x, y] = quest.start[i];
    return {
      ...structuredClone(p),
      belt: { ...p.belt },
      id: cls,
      x,
      y,
      body: def.body,
      maxBody: def.body,
      mind: def.mind,
      usedSpells: [],
      turn: { rolled: null, moveLeft: 0, moveBonus: 0, acted: false, done: false, cleave: 0, kills: 0 },
      kindled: false,
      ward: 0,
      veil: false,
      alive: true,
      escaped: false,
    };
  });

  const s: GameState = {
    v: 1,
    questId: quest.id,
    round: 1,
    phase: 'heroes',
    rng: hash(`${quest.id}:${seed}`),
    active: heroes[0].id,
    heroes,
    monsters: quest.monsters.map((mp, i) => {
      const def = MONSTERS[mp.type];
      const body = mp.body ?? def.body;
      return {
        id: mp.id ?? `m${i + 1}`,
        type: mp.type,
        name: mp.name,
        x: mp.x,
        y: mp.y,
        body,
        maxBody: body,
        atk: mp.atk ?? def.atk,
        def: mp.def ?? def.def,
        mind: def.mind,
        aware: false,
        frozen: false,
        alive: true,
        boss: Boolean(mp.boss),
        phase: 1,
        phase2At: mp.phase2At,
        phase2Summon: mp.phase2Summon,
      };
    }),
    doors: quest.doors.map((d, i) => ({
      id: `d${i + 1}`,
      x: d.x,
      y: d.y,
      d: DIR_OF[d.d],
      secret: Boolean(d.secret),
      found: false,
      open: false,
    })),
    traps: quest.traps.map((t, i) => ({ id: `t${i + 1}`, ...t, found: false, spent: false })),
    chests: quest.chests.map((c, i) => ({
      id: c.id ?? `c${i + 1}`,
      x: c.x,
      y: c.y,
      gold: c.gold,
      items: c.items ?? [],
      relic: c.relic,
      trap: c.trap ?? 0,
      opened: false,
    })),
    props: (quest.props ?? []).map((p) => ({ ...p, sealed: false })),
    companion: quest.companion
      ? { x: quest.companion.x, y: quest.companion.y, freed: false, leader: null, escaped: false }
      : null,
    explored: new Array(b.w * b.h).fill(0),
    searchedRooms: [],
    deck: [],
    dropped: [],
    fired: [],
    nextId: 1,
    loot: [],
    dry: 0,
    smoke: [],
    terrain: questTerrain(quest, b.w, b.h),
    dread: 0,
    kindled: [],
    events: [],
    vents: [],
    empowered: 0,
    entered: startRooms(quest, b.region, b.w),
  };
  s.deck = shuffle(s, CARDS.map((_, i) => i));
  s.events = shuffledEvents(s, quest);
  updateVision({ s, b, q: quest, ev: [] });
  return s;
}

/**
 * Fills what a game saved by an older version lacks (loot, smoke, the pity counter, kill counts,
 * the belt; from 0.7 terrain, the Ash Tide, the event deck and entered rooms). Changes and
 * returns the same object.
 */
export function upgradeState(s: GameState): GameState {
  s.loot ??= [];
  s.dry ??= 0;
  s.smoke ??= [];
  const q = questById(s.questId);
  const b = boardOf(q);
  s.terrain ??= questTerrain(q, b.w, b.h);
  s.dread ??= 0;
  s.kindled ??= [];
  s.events ??= shuffledEvents(s, q);
  s.vents ??= [];
  s.empowered ??= 0;
  if (!s.entered) {
    // every room the party has already seen counts as entered
    const rooms = new Set(startRooms(q, b.region, b.w));
    for (let i = 0; i < s.explored.length; i++) if (s.explored[i] && b.region[i] > 0) rooms.add(b.region[i]);
    s.entered = [...rooms].sort((a, c) => a - c);
  }
  for (const h of s.heroes) {
    h.belt ??= {};
    if (h.turn) h.turn.kills ??= 0;
  }
  return s;
}
