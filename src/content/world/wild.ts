// An ambush on the road: a small open-air board made from its id (the land, the company's level, a
// seed). The seed says what it asks (`wildKind`): break through, hold out, kill the raiders' leader, free a
// carter or take back a toll chest. Its ground is wildGround.ts. Same id, same board.

import type { ChestDef, MonsterPlacement, MonsterType, QuestDef, SceneryDef, TrapDef, TriggerDef } from '../../engine/types';
import { hashStr, rng } from '../../lib/math';
import { hauntRooms } from '../bestiary/haunting';
import type { HabitatId } from '../bestiary/habitats';
import { questDepth } from '../depth';
import { HARDENED } from '../elites';
import { MONSTERS } from '../monsters';
import { type Wild, wildKind, type WildKind } from './ids';
import { type At, type Dice, layGround } from './wildGround';

/** Who lies in wait on a land: its habitats, and by depth (0 to 2) the ordinary kinds they stand in for, who comes later and who leads them. */
interface Raiders {
  homes: HabitatId[];
  ranks: MonsterType[][];
  later: MonsterType[][];
  leaders: MonsterType[];
  wanderer: MonsterType;
  /** Added to EDGE: the dead rise again and strike hard as they are. */
  edge?: number;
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
  break: [2.3, 2.8, 1.7, 2.5, 1.8, 2.8, 2, 2.1, 2.9],
  hold: [2.1, 2.2, 1.1, 1.5, 1.8, 2.3, 1.1, 0.7, 1],
  slay: [1.5, 1.9, 0.8, 1.8, 2, 3, 1.7, 1.4, 2.5],
  rescue: [2.2, 3.1, 1.9, 2.7, 2.2, 3, 2.6, 2.3, 2.8],
  toll: [2.7, 3.2, 1.8, 2.6, 2.3, 3, 2.8, 2, 3.1],
};

/** The leader's Body, attack and defence more than his kind's, by level: he answers how far the company has come. */
const LEADER = { body: [2, 2, 2, 3, 3, 3, 3, 4, 4], atk: [1, 1, 1, 1, 1, 1, 1, 1, 1] };

const TRIES = 60;

function draft(id: string, land: Wild, level: number, kind: WildKind, attempt: number): QuestDef {
  const r = rng(hashStr(`${id}:${attempt}`));
  const int: Dice = (a, b) => a + Math.floor(r() * (b - a + 1));
  const some = (n: number) => Math.floor(n) + (r() < n % 1 ? 1 : 0);
  const { homes, wanderer, edge = 0, ...by } = RAIDERS[land];
  const depth = questDepth({ id, order: level });
  const dice = EDGE[kind][level - 1] + edge;
  const [ranks, later, leader] = [by.ranks[depth], by.later[depth], by.leaders[depth]];
  const { g, road, heart, ground, pieces, furniture } = layGround(land, int);
  const [W, H] = [g[0].length, g.length];

  // the company is a few steps along, with room behind it; holding out, it stands in the middle
  const [hx, hy] = heart;
  const [wx, wy] = road[3];
  const start: At[] = kind === 'hold' ? [[hx, hy], [hx + 1, hy], [hx, hy + 1], [hx + 1, hy + 1]] : [[wx, wy], [wx - 1, wy], [wx - 1, wy + 1], [wx - 1, wy - 1]];
  const exit = road.at(-1)!;

  const taken = new Set([...start, exit, ...furniture.map((f): At => [f.x, f.y])].map(String));
  const far = ([x, y]: At, from: At, d: number) => Math.max(Math.abs(x - from[0]), Math.abs(y - from[1])) >= d;
  /** A free tile within `d` of a place, a few steps from the company at least; `solid`: for something that stands there (never on the road or on changed ground). */
  const near = ([x, y]: At, d: number, solid = false): At | null => {
    for (let k = 0; k < 40; k++) {
      const at: At = [x + int(-d, d), y + int(-d, d)];
      const tile = g[at[1]]?.[at[0]];
      if (!tile || tile === '#' || (solid && tile === ',') || taken.has(String(at)) || !far(at, start[0], 4)) continue;
      const lies = ground.get(String(at));
      if (lies === 'chasm' || (solid && lies) || pieces.some((p) => p.tiles?.some((t) => String(t) === String(at)))) continue;
      taken.add(String(at));
      return at;
    }
    return null;
  };
  /** The road's tile this share of the way along. */
  const along = (share: number): At => road[Math.round((road.length - 1) * share)];

  const monsters: MonsterPlacement[] = [];
  const band = (name: string, n: number, place: At, d: number, awake?: true) => {
    for (let k = 0; k < n; k++) {
      // where a place is cramped, they stand further out
      const at = near(place, d) ?? near(place, d + 2) ?? near(place, d + 5);
      if (at) monsters.push({ type: ranks[monsters.length % ranks.length], x: at[0], y: at[1], band: name, ...(awake ? { awake } : {}) });
    }
  };
  const chests: ChestDef[] = [];
  const traps: TrapDef[] = [];
  const scenery: SceneryDef[] = [];
  /** Something of the raiders' beside a place: it takes the rock next to open ground. */
  const beside = (kindOf: SceneryDef['kind'], [x, y]: At) => {
    for (const [dx, dy] of [[0, -2], [0, 2], [1, -2], [1, 2], [-1, -3], [-1, 3], [2, -3], [2, 3]]) {
      const at: At = [x + dx, y + dy];
      if (g[at[1]]?.[at[0]] !== '#' || at[0] < 1 || at[1] < 1 || at[0] > W - 2 || at[1] > H - 2 || scenery.some((o) => o.x === at[0] && o.y === at[1])) continue;
      scenery.push({ kind: kindOf, x: at[0], y: at[1] });
      return;
    }
  };
  /** Crates thrown across the road, with a gap to pass. */
  const barricade = ([x, y]: At) => {
    for (const dy of [-2, -1, 1, 2]) {
      const at: At = [x, y + dy];
      if (g[at[1]]?.[x] !== '.' || ground.has(String(at)) || taken.has(String(at))) continue;
      taken.add(String(at));
      furniture.push({ type: 'crate_stack', x, y: at[1] });
    }
  };
  const met = some(FOES[kind].met[level - 1]);
  const share = (n: number) => Math.round(met * n);

  let objective: QuestDef['objective'] = { kind: 'escape' };
  let companion: QuestDef['companion'];
  switch (kind) {
    case 'break':
      barricade(along(0.7));
      band('a', share(0.5), along(0.38), 3, true);
      band('b', met - share(0.5), along(0.82), 3, true);
      break;
    case 'hold':
      objective = { kind, rounds: HOLD[depth] };
      band('a', share(0.5), along(0.18), 3, true);
      band('b', met - share(0.5), along(0.85), 3, true);
      break;
    case 'slay': {
      objective = { kind, target: 'leader' };
      const place = along(0.78);
      const at = near(place, 1);
      const { body, atk } = MONSTERS[leader];
      if (at) monsters.push({ id: 'leader', type: leader, x: at[0], y: at[1], body: body + LEADER.body[level - 1], atk: atk + LEADER.atk[level - 1] });
      band('a', share(0.5), along(0.38), 3, true);
      band('b', met - share(0.5), place, 3);
      const fire = near(place, 3, true);
      if (fire) furniture.push({ type: 'brazier', x: fire[0], y: fire[1] });
      beside('tent', place);
      break;
    }
    case 'rescue': {
      objective = { kind };
      const place = along(0.55);
      const at = near(place, 3, true);
      if (at) companion = { x: at[0], y: at[1] };
      beside('cart', place);
      band('a', share(0.45), along(0.36), 3, true);
      band('b', met - share(0.45), at ?? place, 3, true);
      break;
    }
    case 'toll': {
      objective = { kind: 'retrieve', relic: 'toll_chest' };
      const at = near(along(0.55), 3, true);
      if (at) chests.push({ id: 'toll', x: at[0], y: at[1], gold: pay(TOLL, level), relic: 'toll_chest', bounty: true });
      band('a', share(0.45), along(0.36), 3, true);
      band('b', met - share(0.45), at ?? along(0.55), 3, true);
      break;
    }
  }
  // what they took from others, where the company is not paid for something else
  const heap = kind === 'break' || kind === 'slay' ? near(along(0.5), 3, true) : null;
  if (heap) chests.push({ x: heap[0], y: heap[1], gold: pay(HEAP, level), kind: 'pile' });
  if (kind !== 'hold') {
    const pit = near(along(0.35), 2);
    if (pit && !ground.has(String(pit))) traps.push({ x: pit[0], y: pit[1], type: 'pit' });
  }

  // who they are this time: a band is a band of the land's own creatures (nobody is drawn anew each game, as on a written quest: no road is walked twice)
  const rank = (m: MonsterPlacement) => m.band ?? '.';
  hauntRooms(monsters, { r, depth, homes, share: 1, named: 0, room: STRENGTH[depth], later, roomOf: rank });
  for (const m of monsters) if (m.band) m.atk = Math.min(MAX_ATK[depth], MONSTERS[m.type].atk + some(dice));

  // those who come later: by the road the company came by, or from both ends of it
  const total = some(FOES[kind].later[level - 1]);
  const waves = WAVES[kind];
  const triggers = waves.map((n, w): TriggerDef => {
    const size = Math.floor((total + w) / waves.length);
    return {
      id: `wave${w + 1}`,
      when: { kind: 'round', n },
      spawn: Array.from({ length: size }, (_, k) => {
        const [x, y] = (k + w) % 2 && kind === 'hold' ? exit : road[0];
        const type = later[(k + w) % later.length];
        return { type, x, y, body: MONSTERS[type].body + some(HARDENED.body[level]), atk: Math.min(MAX_ATK[depth], MONSTERS[type].atk + some(HARDENED.atk[level] + dice)) };
      }),
      message: `msg.wild.${kind === 'hold' ? 'wave' : 'behind'}`,
    };
  });

  return {
    id,
    order: level,
    world: true,
    map: g.map((row) => row.join('')),
    themes: {},
    biome: land,
    start,
    ...(kind === 'hold' || kind === 'slay' ? {} : { exit }),
    doors: [],
    monsters,
    chests,
    furniture,
    traps,
    terrain: [...ground].map(([at, type]) => ({ type, x: Number(at.split(',')[0]), y: Number(at.split(',')[1]) })),
    pieces,
    scenery,
    ...(companion ? { companion } : {}),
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
