// What a quest read from JSON must look like: every name one the game's tables know, every number whole
// and in range, every tile on the map. The editor and the game trust what passes; what a quest still
// lacks to be playable (an exit, a reachable chest) is validateQuest's to say.

import { HABITATS } from '../content/bestiary/habitats';
import { MOVES } from '../content/bosses';
import { MAX_DEPTH } from '../content/depth';
import { FINDS, type FindId } from '../content/finds/finds';
import { ITEMS } from '../content/items';
import { sceneryPiece } from '../content/scenery';
import { MONSTERS } from '../content/monsters';
import { TRADERS } from '../content/traders';
import { FOLK_IDS, type Condition } from '../content/world/folk';
import type { Reply, TalkNode } from '../content/world/talks';
import {
  BIOMES,
  CHEST_KINDS,
  ELITE_TRAITS,
  HERO_ORDER,
  KEY_COLORS,
  PIECE_TYPES,
  ROOM_SHAPES,
  SCENERY,
  SIDEQUEST_KINDS,
  TERRAINS,
  VALUABLES,
  type ChestDef,
  type DecorDef,
  type DoorDef,
  type FolkDef,
  type FurnitureDef,
  type KeyDef,
  type MonsterPlacement,
  type PieceDef,
  type PropDef,
  type QuestDef,
  type SceneryDef,
  type SidequestDef,
  type TraderDef,
  type TrapDef,
  type TriggerDef,
} from '../engine/types';
import { ALL_FURNITURE, ALL_PROPS, ALL_THEMES, ALL_TRAPS, MAP_MAX, SCENERY_MAX } from './pack';

export type Raw = Record<string, unknown>;

export const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A field no part of the game knows, and what holds it. */
interface Stray {
  owner: Raw;
  key: string;
  what: string;
}

/** What is wrong with a value, or null; `what` names it in the message. Fields nobody knows are no fault: they go to `strays`. */
type Check = (v: unknown, what: string, strays: Stray[]) => string | null;

/** A check for every field of a type: a new field that no check knows does not compile. */
type Shape<T> = Record<keyof T, Check>;

/** A value as the message shows it: short, whatever the file holds. */
const shown = (v: unknown) => {
  const s = String(typeof v === 'object' ? JSON.stringify(v) : v);
  return `"${s.length > 40 ? `${s.slice(0, 40)}…` : s}"`;
};

const optional = (check: Check): Check => (v, what, strays) => (v === undefined ? null : check(v, what, strays));
const whole = (min: number, max = 1e6): Check => (v, what) => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? null : `${what} must be a whole number, ${min} to ${max}`);
const flag: Check = (v, what) => (typeof v === 'boolean' ? null : `${what} must be true or false`);
const onlyTrue: Check = (v, what) => (v === true ? null : `${what} can only be true`);
/** An id or a text key: one line, for the exported files put some in a comment. */
const name: Check = (v, what) => (typeof v === 'string' && !/[\n\r\u2028\u2029]/.test(v) ? null : `${what} must be one line of text`);
const among = (list: readonly unknown[]): Check => (v, what) => (list.includes(v) ? null : `${what}: unknown ${shown(v)}`);
/** An id of a table (an own key: "constructor" is no monster). */
const keyOf = (table: object, but: (id: never) => boolean = () => true): Check => (v, what) =>
  typeof v === 'string' && Object.hasOwn(table, v) && but(v as never) ? null : `${what}: unknown ${shown(v)}`;

/** `one`: what each of them is called; `within`: named with its owner too, where many owners have such a list. */
const list = (check: Check, one?: string, within = false): Check => (v, what, strays) => {
  if (!Array.isArray(v)) return `${what} must be a list`;
  for (let i = 0; i < v.length; i++) {
    const err = check(v[i], one ? `${within ? `${what}: ` : ''}${one} ${i + 1}` : what, strays);
    if (err) return err;
  }
  return null;
};
const table = (check: Check, keys?: Check): Check => (v, what, strays) => {
  if (!isRaw(v)) return `${what} must be a table`;
  for (const [k, val] of Object.entries(v)) {
    const err = keys?.(k, what, strays) ?? check(val, `${what} ${k}`, strays);
    if (err) return err;
  }
  return null;
};
const fields = (shape: Record<string, Check>): Check => (v, what, strays) => {
  if (!isRaw(v)) return `${what} must be an object`;
  for (const [k, check] of Object.entries(shape)) {
    const err = check(v[k], what ? `${what}: ${k}` : k, strays);
    if (err) return err;
  }
  for (const key of Object.keys(v)) if (!Object.hasOwn(shape, key)) strays.push({ owner: v, key, what: what ? `${what}: ${key}` : key });
  return null;
};

const look: Check = (v, what) => (typeof v === 'string' && sceneryPiece(v) ? null : `${what}: unknown ${shown(v)}`);
const monsterKind = keyOf(MONSTERS);
const consumables = optional(list(keyOf(ITEMS, (id: keyof typeof ITEMS) => ITEMS[id].slot === 'consumable')));
const rune = keyOf(FINDS, (id: FindId) => FINDS[id].kind === 'rune');

const OBJECTIVES: Record<string, Check> = {
  escape: fields({ kind: name }),
  rescue: fields({ kind: name }),
  seal: fields({ kind: name }),
  slay: fields({ kind: name, target: name }),
  slayEscape: fields({ kind: name, target: name }),
  hold: fields({ kind: name, rounds: whole(1) }),
  retrieve: fields({ kind: name, relic: name }),
};
const TRIGGER_TIMES: Record<string, Check> = {
  round: fields({ kind: name, n: whole(0) }),
  sealed: fields({ kind: name, count: whole(0) }),
  every: fields({ kind: name, n: whole(1), from: optional(whole(0)) }),
};

const CONDITION: Shape<Condition> = { has: optional(list(name)), not: optional(list(name)) };
const condition = optional(fields(CONDITION));
const REPLY: Shape<Reply> = {
  id: name,
  hero: optional(among(HERO_ORDER)),
  when: condition,
  facts: optional(list(name)),
  gold: optional(whole(1)),
  cost: optional(whole(1)),
  items: consumables,
  to: optional(name),
  bye: optional(onlyTrue),
};
/** One step of a conversation. That its answers lead somewhere is for the editor to say, as with a quest. */
const NODE: Shape<TalkNode> = { id: name, when: condition, sub: optional(onlyTrue), replies: list(fields(REPLY), 'answer', true) };
/** One of the shapes above, told by its `kind`. */
const byKind = (kinds: Record<string, Check>): Check => (v, what, strays) =>
  !isRaw(v) ? `${what} must be an object` : (keyOf(kinds)(v.kind, what, strays) ?? kinds[v.kind as string](v, what, strays));

/** A chapter's condition, or none: the facts it asks for, and those it must not find. */
export const conditionError = (v: unknown, what: string): string | null => condition(v, what, []);
/** A quest's own conversations: by villager, each of their lines under an id of its own. */
const talks: Check = (v, what, strays) => {
  const bad = table(list(fields(NODE), 'step', true), among(FOLK_IDS))(v, what, strays);
  if (bad) return bad;
  for (const [folk, nodes] of Object.entries(v as Record<string, TalkNode[]>)) {
    const ids = nodes.map((n) => n.id);
    const twice = ids.find((id, i) => ids.indexOf(id) !== i);
    if (twice !== undefined) return `${what} ${folk}: two lines are named ${shown(twice)}`;
  }
  return null;
};

function mapError(map: unknown): string | null {
  if (!Array.isArray(map) || !map.every((row) => typeof row === 'string')) return 'map must be a list of rows of text';
  const h = map.length;
  const w = Math.max(0, ...map.slice(0, MAP_MAX).map((row) => row.length));
  if (!h || !w) return 'the map is empty';
  if (h > MAP_MAX || w > MAP_MAX) return `the map is larger than ${MAP_MAX}×${MAP_MAX}`;
  // a tile is one character: half a pair or a control character would shift the row or break an export
  const y = map.findIndex((row) => /[\u0000-\u001f\u007f\u2028\u2029\ud800-\udfff]/.test(row));
  return y < 0 ? null : `map row ${y} holds a character that is no tile`;
}

/**
 * Reads a raw quest: the first thing in it that would break the editor or the game, or the quest, and
 * the fields left out of it because the game knows none of that name.
 */
export function readQuest(raw: Raw): { quest: Raw; ignored: string[] } | { error: string } {
  const quest = structuredClone(raw);
  const strays: Stray[] = [];
  const error = questError(quest, strays);
  if (error) return { error };
  for (const { owner, key } of strays) delete owner[key];
  return { quest, ignored: strays.map((s) => s.what) };
}

function questError(q: Raw, strays: Stray[]): string | null {
  const bad = mapError(q.map);
  if (bad) return bad;
  const map = q.map as string[];
  const right = Math.max(...map.map((row) => row.length)) - 1;
  const at = { x: whole(0, right), y: whole(0, map.length - 1) };
  const tile: Check = (v, what) => (!Array.isArray(v) || v.length !== 2 ? `${what} must be [x, y]` : (at.x(v[0], `${what} x`, strays) ?? at.y(v[1], `${what} y`, strays)));
  const size = { w: optional(whole(1, MAP_MAX)), h: optional(whole(1, MAP_MAX)) };
  const spawn = fields({ ...at, type: monsterKind, body: optional(whole(1)), atk: optional(whole(0)) } satisfies Shape<TriggerDef['spawn'][number]>);

  // `world` is left out on purpose: only the game's own places are part of a land
  const shape: Shape<Omit<QuestDef, 'world'>> = {
    map: () => null,
    id: name,
    order: optional(whole(0)),
    themes: optional(table(among(ALL_THEMES))),
    biome: among(BIOMES),
    start: list(tile, 'start'),
    exit: optional(tile),
    doors: list(fields({
      ...at,
      d: among(['N', 'E', 'S', 'W']),
      secret: optional(flag),
      portcullis: optional(flag),
      lock: optional(among(KEY_COLORS)),
      stuck: optional(flag),
      toughness: optional(whole(1)),
      rune: optional(flag),
      illusory: optional(flag),
      hint: optional(among(['draught', 'cracks'])),
      open: optional(onlyTrue),
      known: optional(onlyTrue),
      look: optional(look),
    } satisfies Shape<DoorDef>), 'door'),
    monsters: list(fields({
      ...at,
      type: monsterKind,
      id: optional(name),
      name: optional(name),
      boss: optional(flag),
      body: optional(whole(1)),
      atk: optional(whole(0, 99)),
      def: optional(whole(0, 99)),
      phase2At: optional(whole(0)),
      phase2Summon: optional(list(monsterKind)),
      lair: optional(tile),
      move: optional(keyOf(MOVES)),
      move2: optional(keyOf(MOVES)),
      key: optional(among(KEY_COLORS)),
      fixed: optional(onlyTrue),
      awake: optional(onlyTrue),
      band: optional(name),
    } satisfies Shape<MonsterPlacement>), 'monster'),
    chests: list(fields({
      ...at,
      id: optional(name),
      gold: whole(0),
      items: consumables,
      relic: optional(name),
      trap: optional(whole(0)),
      key: optional(among(KEY_COLORS)),
      kind: optional(among(CHEST_KINDS)),
      valuables: optional(list(among(VALUABLES))),
      locked: optional(flag),
      gear: optional(flag),
      trinket: optional(flag),
      finds: optional(list(keyOf(FINDS))),
      bounty: optional(onlyTrue),
    } satisfies Shape<ChestDef>), 'chest'),
    furniture: list(fields({ ...at, ...size, type: among(ALL_FURNITURE), rot: optional(whole(0, 3)), look: optional(look) } satisfies Shape<FurnitureDef>), 'furniture'),
    traps: list(fields({ ...at, type: among(ALL_TRAPS), look: optional(look) } satisfies Shape<TrapDef>), 'trap'),
    props: optional(list(fields({ ...at, id: name, type: among(ALL_PROPS) } satisfies Shape<PropDef>), 'prop')),
    terrain: optional(list(fields({ ...at, ...size, type: among(TERRAINS) }), 'terrain')),
    companion: optional(fields({ ...at, figure: optional(among([...FOLK_IDS, 'captive', 'lad'] as const)) } satisfies Shape<NonNullable<QuestDef['companion']>>)),
    objective: optional(byKind(OBJECTIVES)),
    wanderer: optional(monsterKind),
    triggers: optional(list(fields({
      id: name,
      when: byKind(TRIGGER_TIMES),
      spawn: list(spawn, 'spawn'),
      flood: optional(fields({ spread: whole(0), chill: optional(whole(0)) })),
      message: optional(name),
    } satisfies Shape<TriggerDef>), 'trigger')),
    pieces: optional(list(fields({ ...at, type: among(PIECE_TYPES), tiles: optional(list(tile)), door: optional(name), hidden: optional(flag) } satisfies Shape<PieceDef>), 'piece')),
    keys: optional(list(fields({ ...at, key: among(KEY_COLORS) } satisfies Shape<KeyDef>), 'key')),
    tutorial: optional(flag),
    reward: optional(whole(0)),
    roomShapes: optional(table(among(ROOM_SHAPES))),
    sidequests: optional(list(fields({
      ...at,
      id: name,
      kind: among(SIDEQUEST_KINDS),
      captive: optional(name),
      relic: optional(name),
      target: optional(name),
      trait: optional(among(ELITE_TRAITS)),
      braziers: optional(list(name)),
      vault: optional(name),
      gold: whole(0),
      items: consumables,
    } satisfies Shape<SidequestDef>), 'side quest')),
    habitats: optional(list(keyOf(HABITATS))),
    depth: optional(whole(0, MAX_DEPTH)),
    prize: optional((v, what) => (v === 'random' ? null : among(Object.keys(FINDS))(v, what, strays))),
    rune: optional(rune),
    traders: optional(list(fields({ ...at, trader: keyOf(TRADERS) } satisfies Shape<TraderDef>), 'trader')),
    peaceful: optional(onlyTrue),
    folk: optional(list(fields({ ...at, id: among(FOLK_IDS), name: optional(name), when: condition } satisfies Shape<FolkDef>), 'villager')),
    talks: optional(talks),
    scenery: optional(list(fields({
      ...at,
      kind: among(SCENERY),
      w: optional(whole(1, SCENERY_MAX)),
      h: optional(whole(1, SCENERY_MAX)),
      face: optional(among(['N', 'E', 'S', 'W'])),
    } satisfies Shape<SceneryDef>), 'scenery')),
    decor: optional(list(fields({ ...at, look, rot: optional(whole(0, 3)) } satisfies Shape<DecorDef>), 'decor')),
  };
  return fields(shape)(q, '', strays) ?? coverError(q);
}

/** What is laid over far more tiles than any map has: a small file could hold the browser up for good. */
function coverError(q: Raw): string | null {
  for (const what of ['furniture', 'terrain', 'scenery']) {
    const laid = (q[what] ?? []) as Array<{ w?: number; h?: number }>;
    if (laid.reduce((n, o) => n + (o.w ?? 1) * (o.h ?? 1), 0) > MAP_MAX * MAP_MAX) return `${what} covers more tiles than the largest map has`;
  }
  return null;
}
