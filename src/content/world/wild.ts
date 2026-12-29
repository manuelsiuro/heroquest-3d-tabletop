// An ambush on the road: a small open-air board made from its id (the land, the company's level, a
// seed). The seed says what it asks (`wildKind`): break through, hold out, kill the raiders' leader, free a
// carter or take back a toll chest. Its ground is wildGround.ts. Same id, same board.

import type { ChestDef, MonsterPlacement, MonsterType, QuestDef, SceneryDef, TrapDef, TriggerDef } from '../../engine/types';
import { roundByChance } from '../../lib/draw';
import { hashStr, rng } from '../../lib/math';
import { hauntRooms } from '../bestiary/haunting';
import type { CountryId, HabitatId } from '../bestiary/habitats';
import { questDepth } from '../depth';
import { HARDENED } from '../elites';
import { MONSTERS } from '../monsters';
import { type Wild, wildKind, type WildKind } from './ids';
import { type At, type Dice, type Ground, layGround } from './wildGround';

/** Who lies in wait on a land: its habitats, and by depth (0 to 2) the ordinary kinds they stand in for, who comes later and who leads them. */
interface Raiders {
  homes: Array<HabitatId | CountryId>;
  ranks: MonsterType[][];
  later: MonsterType[][];
  leaders: MonsterType[];
  wanderer: MonsterType;
  /** Added to EDGE: the dead rise again and strike hard as they are. */
  edge?: number;
  /** The same, only at levels 1 and 2, when a company has little to answer a pack with. */
  early?: number;
}

const RAIDERS: Record<Wild, Raiders> = {
  forest: {
    homes: ['warrens', 'orcholds', 'wilds'],
    ranks: [['orc', 'goblin', 'hound', 'cultist'], ['orc', 'orc_crusher', 'goblin_hexer', 'orc'], ['orc_crusher', 'revenant', 'cultist', 'orc_crusher']],
    later: [['mudcreek_goblin', 'dusk_jackal'], ['hatchet_orc', 'brindle_hound'], ['scarhide_orc', 'gravemane']],
    leaders: ['ridgebrow_hobgoblin', 'reedpipe_satyr', 'brasshorn_captain'],
    wanderer: 'dusk_jackal',
  },
  peaks: {
    homes: ['wilds', 'giants', 'warrens'],
    ranks: [['orc', 'goblin', 'orc', 'cultist'], ['orc', 'orc_crusher', 'cultist', 'orc'], ['orc_crusher', 'revenant', 'cultist', 'orc_crusher']],
    later: [['mudcreek_goblin', 'hatchet_orc'], ['hatchet_orc', 'bristleback_gnoll'], ['scarhide_orc', 'bristleback_gnoll']],
    leaders: ['trunkbearer_ogre', 'one_eyed_shepherd', 'skullmitre_patriarch'],
    wanderer: 'mudcreek_goblin',
  },
  streets: {
    homes: ['crypts', 'orcholds'],
    ranks: [['skeleton', 'orc', 'cultist', 'skeleton'], ['ghoul', 'skeleton', 'bone_archer', 'orc'], ['bone_knight', 'ghoul', 'bone_archer', 'revenant']],
    later: [['rattling_bones', 'shambling_serf'], ['barrowguard_wight', 'graveclaw_ghoul'], ['mistcloak_reaper', 'graveclaw_ghoul']],
    leaders: ['barrowguard_wight', 'mistcloak_reaper', 'batcrest_knight'],
    wanderer: 'rattling_bones',
    edge: -0.4,
  },
  // the drowned coast: what comes up with the tide, and those who live off wrecks
  shore: {
    homes: ['tideline', 'wreckers'],
    ranks: [['goblin', 'orc', 'skeleton', 'orc'], ['orc', 'ghoul', 'orc_crusher', 'orc'], ['orc_crusher', 'revenant', 'ghoul', 'orc_crusher']],
    later: [['shambling_serf', 'mudcreek_goblin'], ['hatchet_orc', 'foamhair_siren'], ['scarhide_orc', 'reefguard_merfolk']],
    leaders: ['reefguard_merfolk', 'driftwood_tidecaller', 'spinehook_impaler'],
    wanderer: 'shambling_serf',
  },
  skerries: {
    homes: ['tideline', 'wreckers', 'shoals'],
    ranks: [['skeleton', 'orc', 'goblin', 'orc'], ['ghoul', 'orc', 'orc_crusher', 'orc'], ['revenant', 'orc_crusher', 'ghoul', 'orc_crusher']],
    later: [['shambling_serf', 'soot_bat'], ['foamhair_siren', 'slatefeather_harpy'], ['reefguard_merfolk', 'slatefeather_harpy']],
    leaders: ['reefguard_merfolk', 'surfcast_javelineer', 'mossjaw_turtle'],
    wanderer: 'shambling_serf',
  },
  // the glass waste: hunters of the sand, and its buried dead
  dunes: {
    homes: ['sandsea', 'gravesands'],
    ranks: [['skeleton', 'orc', 'goblin', 'cultist'], ['orc', 'skeleton', 'orc_crusher', 'bone_archer'], ['orc_crusher', 'bone_knight', 'cultist', 'revenant']],
    later: [['dusk_jackal', 'rattling_bones'], ['linen_walker', 'bristleback_gnoll'], ['graveclaw_ghoul', 'coilguard']],
    leaders: ['hoofbow', 'cobrastaff_naga', 'scimitar_naga'],
    wanderer: 'dusk_jackal',
  },
  canyon: {
    homes: ['redrocks', 'sandsea'],
    ranks: [['orc', 'goblin', 'orc', 'cultist'], ['orc', 'orc_crusher', 'cultist', 'orc'], ['orc_crusher', 'revenant', 'cultist', 'orc_crusher']],
    later: [['dusk_jackal', 'ochre_kobold'], ['bristleback_gnoll', 'cottonjaw_viper'], ['bristleback_gnoll', 'gravemane']],
    leaders: ['cragback_monitor', 'cinderscale_salamander', 'brasshorn_captain'],
    wanderer: 'dusk_jackal',
    edge: -0.35,
  },
  // the frost marches: packs, orcs and giants on the snow, the cold's own dead under the ice
  tundra: {
    homes: ['snowfields', 'orcholds'],
    ranks: [['hound', 'orc', 'goblin', 'orc'], ['orc', 'orc_crusher', 'hound', 'orc'], ['orc_crusher', 'revenant', 'orc', 'orc_crusher']],
    later: [['brindle_hound', 'mudcreek_goblin'], ['ridgebrow_hobgoblin', 'brindle_hound'], ['brindle_hound', 'glacier_beast']],
    leaders: ['trunkbearer_ogre', 'one_eyed_shepherd', 'hoarfrost_drake'],
    wanderer: 'brindle_hound',
    // (hounds and wolves hunt as packs)
    edge: -0.5,
    early: -0.7,
  },
  glacier: {
    homes: ['icehalls', 'snowfields'],
    ranks: [['skeleton', 'orc', 'hound', 'orc'], ['skeleton', 'ghoul', 'orc_crusher', 'bone_archer'], ['bone_knight', 'revenant', 'orc_crusher', 'ghoul']],
    later: [['rattling_bones', 'hollowcore_eddy'], ['barrowguard_wight', 'glacier_beast'], ['ice_effigy', 'barrowguard_wight']],
    leaders: ['barrowguard_wight', 'hoarfrost_drake', 'icicleshoulder_fiend'],
    wanderer: 'rattling_bones',
    early: -0.7,
  },
  // the great wood: the old wood's people and spinners, and what the black water breeds
  greendeep: {
    homes: ['oldwood', 'wilds'],
    ranks: [['goblin', 'orc', 'hound', 'cultist'], ['orc', 'orc_crusher', 'goblin_hexer', 'orc'], ['orc_crusher', 'revenant', 'cultist', 'orc_crusher']],
    later: [['teal_pouncer', 'dapplehide_faun'], ['silkglobe_spinner', 'amberwing_nymph'], ['coarsehair_hunter', 'gloomwood_scout']],
    leaders: ['reedpipe_satyr', 'briar_stalker', 'acorn_druid'],
    wanderer: 'teal_pouncer',
  },
  mire: {
    homes: ['blackwater', 'swamp'],
    ranks: [['goblin', 'orc', 'skeleton', 'cultist'], ['ghoul', 'orc', 'goblin_hexer', 'orc_crusher'], ['revenant', 'ghoul', 'orc_crusher', 'cultist']],
    later: [['flicker_frog', 'mudcreek_goblin'], ['peatbound_dead', 'wartmound_toad'], ['sporeback_shambler', 'thornbrow_frog']],
    leaders: ['barbel_mudwalker', 'mire_drake', 'blackwater_alligator'],
    wanderer: 'flicker_frog',
  },
};

/** How many foes stand on the board, and how many come later (all their waves together), by level 1 to 9. A fraction is the chance of one more. */
const FOES: Record<WildKind, { met: number[]; later: number[] }> = {
  break: { met: [6, 6, 6, 6, 7, 7, 7, 8, 8], later: [2, 2, 2, 2, 2, 2, 2, 2, 2] },
  hold: { met: [6, 6, 6, 6, 6, 6, 6, 6, 6], later: [7, 7, 8, 8, 8, 8, 9, 9, 10] },
  slay: { met: [8, 8, 8, 8, 8, 8, 8, 9, 9], later: [0, 0, 0, 0, 0, 0, 0, 0, 0] },
  rescue: { met: [6, 6, 6, 6, 7, 7, 7, 8, 8], later: [2, 2, 2, 2, 2, 2, 2, 2, 2] },
  toll: { met: [6, 6, 6, 6, 7, 7, 7, 8, 8], later: [2, 2, 2, 2, 2, 2, 2, 2, 2] },
};

/** The rounds to hold out, by depth, and the rounds the waves of each kind come in. */
const HOLD = [7, 7, 8];
const WAVES: Record<WildKind, number[]> = { break: [4], hold: [2, 4, 6], slay: [], rescue: [5], toll: [5] };

/** Gold, and as much more a level: what the road pays when it is over (a freed carter best), the raiders' own heap, and the toll chest. Less a round than the campaign's quests give. */
const REWARD: Record<WildKind, [number, number]> = { break: [15, 3], hold: [15, 2], slay: [20, 4], rescue: [25, 7], toll: [10, 2] };
const HEAP: [number, number] = [20, 4];
const TOLL: [number, number] = [45, 9];
const pay = ([base, more]: [number, number], level: number) => base + more * level;

/** How much harder than the ordinary band it replaces a land's own may be, by depth; and the attack dice an ambush adds to its foes (over HARDENED), by level: they strike first and hard, so that it is over soon. */
const STRENGTH = [1.8, 2.2, 2.5];
/** No foe's attack is raised past this, by depth. */
const MAX_ATK = [6, 7, 7];
const EDGE: Record<WildKind, number[]> = {
  break: [2.6, 3.1, 2, 2.8, 2.1, 3.1, 2.3, 2.4, 3.2],
  hold: [2.4, 2.5, 1.4, 1.8, 2.1, 2.6, 1.4, 1, 1.3],
  slay: [1.8, 2.2, 1.1, 2.1, 2.3, 3.3, 2, 1.7, 2.8],
  rescue: [2.5, 3.4, 2.2, 3, 2.5, 3.3, 2.9, 2.6, 3.1],
  toll: [3, 3.5, 2.1, 2.9, 2.6, 3.3, 3.1, 2.3, 3.4],
};

/** The leader's Body, attack and defence more than his kind's, by level: he answers how far the company has come. */
const LEADER = { body: [2, 2, 2, 3, 3, 3, 3, 4, 4], atk: [1, 1, 1, 1, 1, 1, 1, 1, 1] };

const TRIES = 60;

/** A board under way: its ground, and the ways the kinds of ambush put something on it. */
class Scene {
  readonly monsters: MonsterPlacement[] = [];
  readonly chests: ChestDef[] = [];
  readonly traps: TrapDef[] = [];
  readonly scenery: SceneryDef[];
  readonly start: At[];
  readonly exit: At;
  companion: QuestDef['companion'];
  private readonly taken: Set<string>;

  constructor(
    readonly on: Ground,
    private readonly int: Dice,
    kind: WildKind,
    readonly level: number,
    readonly depth: number,
    private readonly ranks: MonsterType[],
    readonly leader: MonsterType,
  ) {
    // the company is a few steps along, with room behind it; holding out, it stands in the middle
    const [hx, hy] = on.heart;
    const [wx, wy] = on.road[3];
    this.start = kind === 'hold' ? [[hx, hy], [hx + 1, hy], [hx, hy + 1], [hx + 1, hy + 1]] : [[wx, wy], [wx - 1, wy], [wx - 1, wy + 1], [wx - 1, wy - 1]];
    this.exit = on.road.at(-1)!;
    this.scenery = [...on.scenery];
    this.taken = new Set([...this.start, this.exit, ...on.furniture.map((f): At => [f.x, f.y])].map(String));
  }

  /** The road's tile this share of the way along. */
  along(share: number): At {
    const { road } = this.on;
    return road[Math.round((road.length - 1) * share)];
  }

  /** A free tile within `d` of a place, a few steps from the company at least; `solid`: for something that stands there (never on the road or on changed ground). */
  near([x, y]: At, d: number, solid = false): At | null {
    const { g, ground, pieces } = this.on;
    const [sx, sy] = this.start[0];
    for (let k = 0; k < 40; k++) {
      const at: At = [x + this.int(-d, d), y + this.int(-d, d)];
      const tile = g[at[1]]?.[at[0]];
      if (!tile || tile === '#' || (solid && tile === ',') || this.taken.has(String(at)) || Math.max(Math.abs(at[0] - sx), Math.abs(at[1] - sy)) < 4) continue;
      const lies = ground.get(String(at));
      if (lies === 'chasm' || (solid && lies) || pieces.some((p) => p.tiles?.some((t) => String(t) === String(at)))) continue;
      this.taken.add(String(at));
      return at;
    }
    return null;
  }

  /** A band of `n` within `d` of a place; where it is cramped, they stand further out. */
  band(name: string, n: number, place: At, d: number, awake?: true) {
    const { monsters, ranks } = this;
    for (let k = 0; k < n; k++) {
      const at = this.near(place, d) ?? this.near(place, d + 2) ?? this.near(place, d + 5);
      if (at) monsters.push({ type: ranks[monsters.length % ranks.length], x: at[0], y: at[1], band: name, ...(awake ? { awake } : {}) });
    }
  }

  /** Something of the raiders' beside a place: it takes the rock next to open ground. */
  beside(kind: SceneryDef['kind'], [x, y]: At) {
    const { g } = this.on;
    for (const [dx, dy] of [[0, -2], [0, 2], [1, -2], [1, 2], [-1, -3], [-1, 3], [2, -3], [2, 3]]) {
      const [ax, ay] = [x + dx, y + dy];
      if (g[ay]?.[ax] !== '#' || this.scenery.some((o) => ax >= o.x && ay >= o.y && ax < o.x + (o.w ?? 1) && ay < o.y + (o.h ?? 1)) || ax < 1 || ay < 1 || ax > g[0].length - 2 || ay > g.length - 2) continue;
      this.scenery.push({ kind, x: ax, y: ay });
      return;
    }
  }

  /** Crates thrown across the road, with a gap to pass. */
  barricade([x, y]: At) {
    const { g, ground, furniture } = this.on;
    for (const ay of [y - 2, y - 1, y + 1, y + 2]) {
      const at = String([x, ay]);
      if (g[ay]?.[x] !== '.' || ground.has(at) || this.taken.has(at)) continue;
      this.taken.add(at);
      furniture.push({ type: 'crate_stack', x, y: ay });
    }
  }
}

/** Sets the scene of each kind, with `met` foes on the board; gives what is asked of the company. */
const STAGE: Record<WildKind, (s: Scene, met: number) => QuestDef['objective']> = {
  break: (s, met) => {
    const half = Math.round(met * 0.5);
    s.barricade(s.along(0.7));
    s.band('a', half, s.along(0.38), 3, true);
    s.band('b', met - half, s.along(0.82), 3, true);
    return { kind: 'escape' };
  },
  hold: (s, met) => {
    const half = Math.round(met * 0.5);
    s.band('a', half, s.along(0.18), 3, true);
    s.band('b', met - half, s.along(0.85), 3, true);
    return { kind: 'hold', rounds: HOLD[s.depth] };
  },
  slay: (s, met) => {
    const half = Math.round(met * 0.5);
    const place = s.along(0.78);
    const at = s.near(place, 1);
    const { body, atk } = MONSTERS[s.leader];
    if (at) s.monsters.push({ id: 'leader', type: s.leader, x: at[0], y: at[1], body: body + LEADER.body[s.level - 1], atk: atk + LEADER.atk[s.level - 1] });
    s.band('a', half, s.along(0.38), 3, true);
    s.band('b', met - half, place, 3);
    const fire = s.near(place, 3, true);
    if (fire) s.on.furniture.push({ type: 'brazier', x: fire[0], y: fire[1] });
    s.beside('tent', place);
    return { kind: 'slay', target: 'leader' };
  },
  rescue: (s, met) => {
    const place = s.along(0.55);
    const at = s.near(place, 3, true);
    if (at) s.companion = { x: at[0], y: at[1] };
    s.beside('cart', place);
    guarded(s, met, at ?? place);
    return { kind: 'rescue' };
  },
  toll: (s, met) => {
    const place = s.along(0.55);
    const at = s.near(place, 3, true);
    if (at) s.chests.push({ id: 'toll', x: at[0], y: at[1], gold: pay(TOLL, s.level), relic: 'toll_chest', bounty: true });
    guarded(s, met, at ?? place);
    return { kind: 'retrieve', relic: 'toll_chest' };
  },
};

/** A band on the way, and a bigger one round what the company came for. */
function guarded(s: Scene, met: number, place: At) {
  const ahead = Math.round(met * 0.45);
  s.band('a', ahead, s.along(0.36), 3, true);
  s.band('b', met - ahead, place, 3, true);
}

function draft(id: string, land: Wild, level: number, kind: WildKind, attempt: number): QuestDef {
  const r = rng(hashStr(`${id}:${attempt}`));
  const int: Dice = (a, b) => a + Math.floor(r() * (b - a + 1));
  const { homes, wanderer, edge = 0, early = 0, ranks, later, leaders } = RAIDERS[land];
  const depth = questDepth({ id, order: level });
  const dice = EDGE[kind][level - 1] + edge + (level < 3 ? early : 0);
  const on = layGround(land, int);
  const s = new Scene(on, int, kind, level, depth, ranks[depth], leaders[depth]);
  const { monsters, chests, traps, exit } = s;
  const objective = STAGE[kind](s, roundByChance(r, FOES[kind].met[level - 1]));

  // what they took from others, where the company is not paid for something else
  const heap = kind === 'break' || kind === 'slay' ? s.near(s.along(0.5), 3, true) : null;
  if (heap) chests.push({ x: heap[0], y: heap[1], gold: pay(HEAP, level), kind: 'pile' });
  if (kind !== 'hold') {
    const pit = s.near(s.along(0.35), 2);
    if (pit && !on.ground.has(String(pit))) traps.push({ x: pit[0], y: pit[1], type: 'pit' });
  }

  // who they are this time: a band is a band of the land's own creatures (nobody is drawn anew each game, as on a written quest: no road is walked twice)
  hauntRooms(monsters, { r, depth, homes, share: 1, named: 0, room: STRENGTH[depth], later: later[depth], roomOf: (m) => m.band ?? '.' });
  for (const m of monsters) if (m.band) m.atk = Math.min(MAX_ATK[depth], MONSTERS[m.type].atk + roundByChance(r, dice));

  // those who come later: by the road the company came by, or from both ends of it
  const total = roundByChance(r, FOES[kind].later[level - 1]);
  const triggers = WAVES[kind].map((n, w, waves): TriggerDef => ({
    id: `wave${w + 1}`,
    when: { kind: 'round', n },
    spawn: Array.from({ length: Math.floor((total + w) / waves.length) }, (_, k) => {
      const [x, y] = (k + w) % 2 && kind === 'hold' ? exit : on.road[0];
      const type = later[depth][(k + w) % later[depth].length];
      return { type, x, y, body: MONSTERS[type].body + roundByChance(r, HARDENED.body[level]), atk: Math.min(MAX_ATK[depth], MONSTERS[type].atk + roundByChance(r, HARDENED.atk[level] + dice)) };
    }),
    message: `msg.wild.${kind === 'hold' ? 'wave' : 'behind'}`,
  }));

  return {
    id,
    order: level,
    world: true,
    map: on.g.map((row) => row.join('')),
    themes: {},
    biome: land,
    start: s.start,
    ...(kind === 'hold' || kind === 'slay' ? {} : { exit }),
    doors: [],
    monsters,
    chests,
    furniture: on.furniture,
    traps,
    terrain: [...on.ground].map(([at, type]) => ({ type, x: Number(at.split(',')[0]), y: Number(at.split(',')[1]) })),
    pieces: on.pieces,
    scenery: s.scenery,
    ...(s.companion ? { companion: s.companion } : {}),
    objective,
    wanderer,
    triggers,
    reward: pay(REWARD[kind], level),
  };
}

/** Makes the board, trying again until `faults` finds none. */
export function wildBoard(id: string, land: Wild, level: number, seed: number, faults: (q: QuestDef) => string[]): QuestDef {
  const kind = wildKind(seed);
  let q = draft(id, land, level, kind, 0);
  for (let k = 1; k < TRIES && faults(q).length; k++) q = draft(id, land, level, kind, k);
  return q;
}
