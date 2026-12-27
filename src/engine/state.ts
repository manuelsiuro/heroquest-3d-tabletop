import { BLESSING, type BlessingId } from '../content/blessings';
import { DIFFICULTY_DEFS, difficultyOf, hasMutator, MUTATOR_DEFS } from '../content/difficulty';
import { eliteChance } from '../content/elites';
import { deckFor } from '../content/events';
import { HEROES } from '../content/heroes';
import { startFinds } from './finds/carry';
import { MONSTERS } from '../content/monsters';
import { CARDS } from '../content/treasure';
import { DOORS } from '../content/doors';
import { noFinds } from '../content/finds/sum';
import { castQuest } from './casting';
import { Board, boardFor, DIR_OF, EDGE_OPEN } from './board';
import { startGrowth } from './growth';
import { hash, int, next, shuffle } from './rng';
import { initSidequests } from './sidequest';
import { applyElite } from './spawn';
import { ChestDef, ChestState, DelveMutator, Difficulty, DX, DY, DoorState, ELITE_TRAITS, GameState, HERO_ORDER, HeroState, MonsterPlacement, PartyHero, PieceState, QuestDef } from './types';
import { questTerrain, updateVision } from './world';

export function freshParty(): PartyHero[] {
  return HERO_ORDER.map((cls) => ({
    cls,
    gold: 0,
    equipment: {},
    draughts: HEROES[cls].startDraughts ?? 0,
    holyWater: 0,
    trapKits: 0,
    belt: {},
    finds: noFinds(),
    valuables: [],
    schools: HEROES[cls].defaultSchools.slice(),
  }));
}

/** A new game of `quest` for `party`, fully determined by `seed`. */
export function createGame(quest: QuestDef, party: PartyHero[], seed: number, opts?: { difficulty?: Difficulty; mutators?: DelveMutator[]; blessing?: BlessingId; facts?: readonly string[]; hour?: number }): GameState {
  const diff = difficultyOf(opts?.difficulty);
  const diffDef = DIFFICULTY_DEFS[diff];
  const muts = opts?.mutators?.length ? [...new Set(opts.mutators)] : undefined;
  const b = boardFor(quest, opts?.facts);
  const heroes: HeroState[] = HERO_ORDER.map((cls, i) => {
    const p = party.find((ph) => ph.cls === cls) ?? freshParty()[i];
    const def = HEROES[cls];
    const [x, y] = quest.start[i];
    const wounds = p.wounds ?? 0;
    const maxBody = Math.max(2, def.body + diffDef.heroBodyBonus - wounds + (opts?.blessing === 'vigour' ? BLESSING.body : 0));
    return {
      ...structuredClone(p),
      id: cls,
      x,
      y,
      body: maxBody,
      maxBody,
      mind: def.mind,
      draughts: diffDef.freeDraught && p.draughts === 0 ? 1 : p.draughts,
      usedSpells: [],
      usedSkill: false,
      turn: { rolled: null, moveLeft: 0, moveBonus: 0, acted: false, done: false, cleave: 0, kills: 0 },
      kindled: false,
      ward: 0,
      veil: false,
      alive: true,
      escaped: false,
      sigilUsed: false,
    };
  });
  // a delve floor: the run's experience, levels and gains (any other quest: none)
  startGrowth(heroes, quest.id);
  startFinds(heroes);
  const cast = castQuest(quest, party, seed);

  const s: GameState = {
    v: 2,
    questId: quest.id,
    round: 1,
    phase: 'heroes',
    rng: hash(`${quest.id}:${seed}`),
    active: heroes[0].id,
    heroes,
    monsters: cast.monsters.map((mp, i) => {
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
        aware: Boolean(mp.awake),
        frozen: false,
        alive: true,
        boss: Boolean(mp.boss),
        phase: 1,
        phase2At: mp.phase2At,
        phase2Summon: mp.phase2Summon?.slice(),
        ...(lurks(quest, b, mp) ? { lurking: true } : {}),
        ...(mp.key ? { key: mp.key } : {}),
      };
    }),
    doors: quest.doors.map(doorState),
    traps: quest.traps.map((t, i) => ({ id: `t${i + 1}`, ...t, found: false, spent: false })),
    chests: cast.chests.map((c, i) => ({
      id: c.id ?? `c${i + 1}`,
      x: c.x,
      y: c.y,
      gold: c.gold,
      items: (c.items ?? []).slice(),
      relic: c.relic,
      trap: c.trap ?? 0,
      opened: false,
      ...(c.key ? { key: c.key } : {}),
      ...chestExtras(c),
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
    dread: quest.tutorial || quest.peaceful ? 0 : diffDef.startDread + (opts?.blessing === 'omen' ? BLESSING.dread : 0),
    kindled: [],
    events: [],
    vents: [],
    masonry: [],
    empowered: 0,
    entered: startRooms(quest, b.region, b.w),
    offer: null,
    pieces: questPieces(quest, b),
    bones: [],
    collapse: null,
    cracks: [],
    wanderer: cast.wanderer,
    habitats: cast.habitats,
    prize: cast.prize,
    traders: cast.traders,
    // keys lying on the floor, for locked doors
    ...(quest.doors.some((d) => d.lock !== undefined) ? { keys: (quest.keys ?? []).map((k) => ({ ...k })) } : {}),
    ...(diff !== 'standard' ? { difficulty: diff } : {}),
    ...(muts ? { mutators: muts } : {}),
    ...(opts?.blessing ? { blessing: opts.blessing } : {}),
    // what is said on the board is remembered: in the vale, and in a scenario with people of its own
    ...(quest.world || quest.folk || quest.talks ? { facts: [...(opts?.facts ?? [])] } : {}),
    ...(quest.world ? { hour: opts?.hour ?? 1 } : {}),
  };
  s.deck = treasureDeck(s);
  s.events = shuffledEvents(s, quest);
  // some of the quest's monsters are elites (never in the tutorial, never a boss)
  const elitePatrols = hasMutator(muts, 'elite_patrols');
  if (!quest.tutorial && !quest.peaceful) {
    let chance = eliteChance(quest.order) * diffDef.eliteMult;
    if (elitePatrols) chance = Math.min(0.75, Math.max(MUTATOR_DEFS.elite_patrols.minEliteChance ?? 0.35, chance * 2));
    if (chance > 0) {
      for (const m of s.monsters) if (!m.boss && next(s) < chance) applyElite(m, ELITE_TRAITS[int(s, ELITE_TRAITS.length)]);
    }
    if (elitePatrols) {
      const minElites = MUTATOR_DEFS.elite_patrols.minElites ?? 2;
      let count = s.monsters.filter((m) => !m.boss && m.elite).length;
      if (count < minElites) {
        const pool = shuffle(
          s,
          s.monsters.filter((m) => !m.boss && !m.elite)
        );
        for (const m of pool) {
          if (count >= minElites) break;
          applyElite(m, ELITE_TRAITS[int(s, ELITE_TRAITS.length)]);
          count++;
        }
      }
    }
  }
  // a delve floor's side quests (engine/sidequest.ts)
  initSidequests(s, quest);
  updateVision({ s, b, q: quest, ev: [] });
  return s;
}

/** The treasure deck, shuffled (indices into CARDS). */
export const treasureDeck = (s: GameState): number[] => shuffle(s, CARDS.map((_, i) => i));

/** The quest's dungeon event pile, shuffled (empty in the tutorial and in a village). */
export function shuffledEvents(s: GameState, q: QuestDef): number[] {
  return q.tutorial || q.peaceful ? [] : shuffle(s, deckFor(q.biome));
}

/** Rooms the party starts in. */
function startRooms(q: QuestDef, region: Int16Array, w: number): number[] {
  return [...new Set(q.start.map(([x, y]) => region[y * w + x]).filter((r) => r > 0))];
}

const doorState = (d: QuestDef['doors'][number], i: number): DoorState => ({
  id: `d${i + 1}`,
  x: d.x,
  y: d.y,
  d: DIR_OF[d.d],
  secret: Boolean(d.secret),
  found: false,
  open: false,
  portcullis: Boolean(d.portcullis),
  // what only some doors have
  ...(d.lock !== undefined ? { lock: d.lock, toughness: d.toughness ?? DOORS.lockToughness } : {}),
  ...(d.stuck ? { stuck: true, toughness: d.toughness ?? DOORS.stuckToughness } : {}),
  ...(d.rune ? { rune: true } : {}),
  ...(d.illusory ? { illusory: true } : {}),
});

/** The quest's pieces as they start (ids `s1`, `s2`, ... in the quest's order). */
function questPieces(q: QuestDef, b: Board): PieceState[] {
  return (q.pieces ?? []).map((p, i) => {
    const out: PieceState = { id: `s${i + 1}`, type: p.type, x: p.x, y: p.y };
    if (p.type === 'bridge') out.tiles = (p.tiles ?? [[p.x, p.y]]).map(([x, y]) => y * b.w + x);
    if (p.type === 'lever' || p.type === 'runestone' || p.type === 'sconce') {
      out.door = p.door;
      out.on = false;
    }
    if (p.hidden) out.hidden = true;
    return out;
  });
}

/** A lurker (a ghoul) placed next to a sarcophagus lurks in it. */
function lurks(q: QuestDef, b: Board, mp: MonsterPlacement): boolean {
  // an ambusher waits anywhere, a ghoul only by a sarcophagus
  if (MONSTERS[mp.type].traits?.ambush && !mp.boss) return true;
  if (!MONSTERS[mp.type].lurks || mp.boss) return false;
  for (let d = 0; d < 4; d++) {
    const x = mp.x + DX[d];
    const y = mp.y + DY[d];
    if (x < 0 || y < 0 || x >= b.w || y >= b.h || b.edge[(mp.y * b.w + mp.x) * 4 + d] !== EDGE_OPEN) continue;
    const f = b.furnitureAt[y * b.w + x];
    if (f >= 0 && q.furniture[f].type === 'sarcophagus') return true;
  }
  return false;
}

/** What only some chests have. */
function chestExtras(c: ChestDef): Partial<ChestState> {
  return {
    ...(c.kind ? { kind: c.kind } : {}),
    ...(c.valuables?.length ? { valuables: c.valuables.slice() } : {}),
    ...(c.locked ? { locked: true } : {}),
    ...(c.gear ? { gear: true } : {}),
    ...(c.trinket ? { trinket: true } : {}),
    ...(c.finds?.length ? { finds: c.finds.slice() } : {}),
  };
}
