import { BLESSING, type BlessingId } from '../content/blessings';
import { DIFFICULTY_DEFS, type DifficultyDef, difficultyOf, hasMutator, MUTATOR_DEFS } from '../content/difficulty';
import { eliteChance } from '../content/elites';
import { deckFor } from '../content/events';
import { HEROES } from '../content/heroes';
import { answerAt, answerOf, isLesson, oathMutators, swore, type Again } from '../content/reckoning';
import { startFinds } from './finds/carry';
import { MONSTERS } from '../content/monsters';
import { CARDS } from '../content/treasure';
import { TROPHY } from '../content/trophies';
import { DOORS } from '../content/doors';
import { noFinds } from '../content/finds/sum';
import { isChapter, regionOfQuest } from '../content/world/regions';
import { castQuest } from './casting';
import { Board, boardFor, DIR_OF, EDGE_OPEN, pieceTiles } from './board';
import type { QuestBonds } from './bonds';
import { echoed, echoIds, unmet } from './echoes';
import { raised, raiseWall, startGrowth } from './growth';
import { doorIndex } from './reach';
import { hash, int, next, shuffle } from './rng';
import { initSidequests } from './sidequest';
import { applyElite } from './spawn';
import { type Biome, ChestDef, ChestState, DelveMutator, Difficulty, DX, DY, DoorState, ELITE_TRAITS, GameState, HERO_ORDER, HeroState, HeroTurn, MonsterPlacement, MonsterState, OPEN_AIR, PartyHero, PieceState, QuestDef } from './types';
import { questTerrain, updateVision } from './world';

export function freshParty(): PartyHero[] {
  return HERO_ORDER.map((cls) => ({
    cls,
    gold: 0,
    equipment: {},
    draughts: HEROES[cls].startDraughts ?? 0,
    holyWater: 0,
    trapKits: 0,
    belt: HEROES[cls].startVials ? { mana_vial: HEROES[cls].startVials } : {},
    finds: noFinds(),
    valuables: [],
    schools: HEROES[cls].defaultSchools.slice(),
  }));
}

/** A hero's turn as a round starts. */
export const freshTurn = (): HeroTurn => ({ rolled: null, moveLeft: 0, moveBonus: 0, acted: false, done: false, cleave: 0, kills: 0 });

/** A new game of a quest for `party`, fully determined by `seed` and, in the campaign's own chapters, by what the company did before (`facts`). `hunt`: the most trophies it may give (engine/orders.ts). */
export function createGame(written: QuestDef, party: PartyHero[], seed: number, opts?: { difficulty?: Difficulty; mutators?: DelveMutator[]; blessing?: BlessingId; facts?: readonly string[]; hour?: number; bonds?: QuestBonds; hunt?: number } & Again): GameState {
  const diff = difficultyOf(opts?.difficulty);
  const diffDef = DIFFICULTY_DEFS[diff];
  const muts = [...new Set([...(opts?.mutators ?? []), ...oathMutators(opts?.oaths)])];
  // (never on an author's changed copy of a chapter)
  const echoes = isChapter(written) ? echoIds(written.id, opts?.facts ?? []) : [];
  const quest = echoed(written, echoes);
  const again: Pick<GameState, 'cycle' | 'oaths'> = { ...(opts?.cycle ? { cycle: opts.cycle } : {}), ...(opts?.oaths?.length ? { oaths: opts.oaths.slice() } : {}) };
  const quiet = isLesson(quest, again) || Boolean(quest.peaceful);
  // (under the Oath of the Bare Head no blessing helps; an omen is no blessing)
  const blessing = swore(again, 'bare') && opts?.blessing !== 'omen' ? undefined : opts?.blessing;
  const b = boardFor(quest, opts?.facts);
  const heroes = HERO_ORDER.map((cls, i) => heroState(party.find((p) => p.cls === cls) ?? freshParty()[i], quest.start[i], diffDef, blessing));
  // a delve floor: the run's experience, levels and gains (any other quest: none)
  startGrowth(heroes, quest.id);
  startFinds(heroes);
  raiseWall(heroes);
  const cast = castQuest(quest, party, seed, { ...again, lessons: opts?.lessons, difficulty: diff });

  const s: GameState = {
    v: 2,
    questId: quest.id,
    round: 1,
    phase: 'heroes',
    rng: hash(`${quest.id}:${seed}`),
    active: heroes[0].id,
    heroes,
    monsters: cast.monsters.map((mp, i) => monsterState(mp, i, lurks(quest, b, mp))),
    doors: quest.doors.map(doorState),
    traps: quest.traps.map((t, i) => ({ id: `t${i + 1}`, ...t, found: false, spent: false })),
    chests: cast.chests.map(chestState),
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
    dread: quiet ? 0 : diffDef.startDread + (blessing === 'omen' ? BLESSING.dread : 0),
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
    ...(muts.length ? { mutators: muts } : {}),
    ...(blessing ? { blessing } : {}),
    ...again,
    // what the company knows: somebody may speak of it, and the board show it
    ...(echoes.length || quest.world || quest.folk?.length || quest.talks ? { facts: unmet(opts?.facts ?? []) } : {}),
    ...(echoes.length ? { echoes } : {}),
    // (a chapter of the open air has the day's light too)
    ...(quest.world || (isChapter(written) && (OPEN_AIR as readonly Biome[]).includes(quest.biome)) ? { hour: opts?.hour ?? 1 } : {}),
    ...(opts?.bonds && !quest.peaceful ? { bonds: structuredClone(opts.bonds) } : {}),
    ...(opts?.hunt ? { hunt: { left: opts.hunt, common: Math.min(TROPHY.common, opts.hunt), got: {} } } : {}),
  };
  s.deck = treasureDeck(s);
  s.events = shuffledEvents(s, quest);
  // (never in the tutorial)
  const answer = answerOf(again);
  if (!quiet) crownElites(s, (answer ? answerAt(answer.elites, quest.order) : eliteChance(quest.order)) * diffDef.eliteMult);
  // a delve floor's side quests (engine/sidequest.ts)
  initSidequests(s, quest);
  updateVision({ s, b, q: quest, ev: [] });
  return s;
}

function heroState(p: PartyHero, [x, y]: [number, number], diff: DifficultyDef, blessing?: BlessingId): HeroState {
  const def = HEROES[p.cls];
  const maxBody = Math.max(2, def.body + raised(p, 'body') + diff.heroBodyBonus - (p.wounds ?? 0) + (blessing === 'vigour' ? BLESSING.body : 0));
  return {
    ...structuredClone(p),
    id: p.cls,
    x,
    y,
    body: maxBody,
    maxBody,
    mind: def.mind + raised({ rises: p.rises }, 'mind'),
    draughts: diff.freeDraught && p.draughts === 0 ? 1 : p.draughts,
    // (filled once what the hero wears counts: startFinds)
    mana: 0,
    usedSkill: false,
    turn: freshTurn(),
    kindled: false,
    ward: 0,
    veil: false,
    alive: true,
    escaped: false,
    sigilUsed: false,
  };
}

function monsterState(mp: MonsterPlacement, i: number, lurking: boolean): MonsterState {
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
    ...(mp.move ? { move: mp.move } : {}),
    ...(mp.move2 ? { move2: mp.move2 } : {}),
    ...(lurking ? { lurking: true } : {}),
    ...(mp.key ? { key: mp.key } : {}),
  };
}

/** Makes elites of some of the quest's monsters, never of a boss; the Elite Patrols double the chance, and see to it that there are a few. */
function crownElites(s: GameState, usual: number) {
  const patrols = hasMutator(s.mutators, 'elite_patrols');
  const { minEliteChance, minElites } = MUTATOR_DEFS.elite_patrols;
  const chance = patrols ? Math.min(0.75, Math.max(minEliteChance, usual * 2)) : usual;
  const crown = (m: MonsterState) => applyElite(m, ELITE_TRAITS[int(s, ELITE_TRAITS.length)]);
  if (chance > 0) for (const m of s.monsters) if (!m.boss && next(s) < chance) crown(m);
  if (!patrols) return;
  const few = minElites - s.monsters.filter((m) => !m.boss && m.elite).length;
  if (few > 0) shuffle(s, s.monsters.filter((m) => !m.boss && !m.elite)).slice(0, few).forEach(crown);
}

/** The treasure deck, shuffled (indices into CARDS). */
export const treasureDeck = (s: GameState): number[] => shuffle(s, CARDS.map((_, i) => i));

/** The quest's dungeon event pile, shuffled (empty in the tutorial and in a village). */
export function shuffledEvents(s: GameState, q: QuestDef): number[] {
  return isLesson(q, s) || q.peaceful ? [] : shuffle(s, deckFor(q.biome, regionOfQuest(q.id)?.id));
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
  found: Boolean(d.known),
  open: Boolean(d.open),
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
    if (p.type === 'bridge') out.tiles = pieceTiles(p).map(([x, y]) => y * b.w + x);
    if (p.type === 'lever' || p.type === 'runestone' || p.type === 'sconce') {
      out.door = p.door;
      out.on = Boolean(q.doors[doorIndex(p.door)]?.open);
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

function chestState(c: ChestDef, i: number): ChestState {
  return {
    id: c.id ?? `c${i + 1}`,
    x: c.x,
    y: c.y,
    gold: c.gold,
    items: (c.items ?? []).slice(),
    relic: c.relic,
    trap: c.trap ?? 0,
    opened: false,
    // what only some chests have
    ...(c.key ? { key: c.key } : {}),
    ...(c.kind ? { kind: c.kind } : {}),
    ...(c.valuables?.length ? { valuables: c.valuables.slice() } : {}),
    ...(c.locked ? { locked: true } : {}),
    ...(c.gear ? { gear: true } : {}),
    ...(c.trinket ? { trinket: true } : {}),
    ...(c.finds?.length ? { finds: c.finds.slice() } : {}),
  };
}
