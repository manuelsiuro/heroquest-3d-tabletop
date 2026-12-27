// What a quest read from JSON must look like: every name one the game's tables know, every number whole
// and in range, every tile on the map. The editor and the game trust what passes; what a quest still
// lacks to be playable (an exit, a reachable chest) is validateQuest's to say.

import { HABITATS } from '../../src/content/bestiary/habitats';
import { MAX_DEPTH } from '../../src/content/depth';
import { FINDS, type FindId } from '../../src/content/finds/finds';
import { ITEMS } from '../../src/content/items';
import { MONSTERS } from '../../src/content/monsters';
import { TRADERS } from '../../src/content/traders';
import { FOLK_IDS } from '../../src/content/world/folk';
import { BIOMES, CHEST_KINDS, ELITE_TRAITS, KEY_COLORS, PIECE_TYPES, ROOM_SHAPES, SIDEQUEST_KINDS, TERRAINS, VALUABLES } from '../../src/engine/types';
import { ALL_FURNITURE, ALL_PROPS, ALL_THEMES, ALL_TRAPS, MAP_MAX } from './types';

export type Raw = Record<string, unknown>;

export const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/** What is wrong with a value, or null; `what` names it in the message. */
type Check = (v: unknown, what: string) => string | null;

/** A value as the message shows it: short, whatever the file holds. */
const shown = (v: unknown) => {
  const s = String(typeof v === 'object' ? JSON.stringify(v) : v);
  return `"${s.length > 40 ? `${s.slice(0, 40)}…` : s}"`;
};

const optional = (check: Check): Check => (v, what) => (v === undefined ? null : check(v, what));
const whole = (min: number, max = 1e6): Check => (v, what) => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? null : `${what} must be a whole number, ${min} to ${max}`);
const flag: Check = (v, what) => (typeof v === 'boolean' ? null : `${what} must be true or false`);
const onlyTrue: Check = (v, what) => (v === true ? null : `${what} can only be true`);
/** An id or a text key: one line, for the exported files put some in a comment. */
const name: Check = (v, what) => (typeof v === 'string' && !/[\n\r\u2028\u2029]/.test(v) ? null : `${what} must be one line of text`);
const among = (list: readonly unknown[]): Check => (v, what) => (list.includes(v) ? null : `${what}: unknown ${shown(v)}`);
/** An id of a table (an own key: "constructor" is no monster). */
const keyOf = (table: object, but: (id: never) => boolean = () => true): Check => (v, what) =>
  typeof v === 'string' && Object.hasOwn(table, v) && but(v as never) ? null : `${what}: unknown ${shown(v)}`;

const list = (check: Check, one?: string): Check => (v, what) => {
  if (!Array.isArray(v)) return `${what} must be a list`;
  for (let i = 0; i < v.length; i++) {
    const err = check(v[i], one ? `${one} ${i + 1}` : what);
    if (err) return err;
  }
  return null;
};
const table = (check: Check): Check => (v, what) => {
  if (!isRaw(v)) return `${what} must be a table`;
  for (const [k, val] of Object.entries(v)) {
    const err = check(val, `${what} ${k}`);
    if (err) return err;
  }
  return null;
};
const fields = (shape: Record<string, Check>): Check => (v, what) => {
  if (!isRaw(v)) return `${what} must be an object`;
  for (const [k, check] of Object.entries(shape)) {
    const err = check(v[k], what ? `${what}: ${k}` : k);
    if (err) return err;
  }
  return null;
};

const monsterKind = keyOf(MONSTERS);
const consumables = optional(list(keyOf(ITEMS, (id: keyof typeof ITEMS) => ITEMS[id].slot === 'consumable')));
const rune = keyOf(FINDS, (id: FindId) => FINDS[id].kind === 'rune');

const OBJECTIVES: Record<string, Check> = {
  escape: () => null,
  rescue: () => null,
  seal: () => null,
  slay: fields({ target: name }),
  slayEscape: fields({ target: name }),
  hold: fields({ rounds: whole(1) }),
  retrieve: fields({ relic: name }),
};
const TRIGGER_TIMES: Record<string, Check> = {
  round: fields({ n: whole(0) }),
  sealed: fields({ count: whole(0) }),
  every: fields({ n: whole(1), from: optional(whole(0)) }),
};
/** One of the shapes above, told by its `kind`. */
const byKind = (kinds: Record<string, Check>): Check => (v, what) =>
  !isRaw(v) ? `${what} must be an object` : (keyOf(kinds)(v.kind, what) ?? kinds[v.kind as string](v, what));

const condition = optional(fields({ has: optional(list(name)), not: optional(list(name)) }));
/** A chapter's condition, or none: the facts it asks for, and those it must not find. */
export const conditionError = (v: unknown, what: string): string | null => condition(v, what);
const talkNode = fields({
  id: name,
  when: condition,
  sub: optional(onlyTrue),
  replies: list(fields({
    id: name,
    when: condition,
    facts: optional(list(name)),
    gold: optional(whole(1)),
    cost: optional(whole(1)),
    items: consumables,
    to: optional(name),
    bye: optional(onlyTrue),
  }), 'answer'),
});
/** A quest's own conversations: by villager, each of their lines under an id of its own. */
const talks: Check = (v, what) => {
  if (!isRaw(v)) return `${what} must be a table`;
  for (const [folk, nodes] of Object.entries(v)) {
    const at = `${what} ${folk}`;
    const bad = among(FOLK_IDS)(folk, `${what}, villager`) ?? list(talkNode, `${at}: line`)(nodes, at);
    if (bad) return bad;
    const ids = (nodes as Array<{ id: string }>).map((n) => n.id);
    const twice = ids.find((id, i) => ids.indexOf(id) !== i);
    if (twice !== undefined) return `${at}: two lines are named ${shown(twice)}`;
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

/** The first thing in a raw quest that would break the editor or the game, or null. */
export function questError(q: Raw): string | null {
  const bad = mapError(q.map);
  if (bad) return bad;
  const map = q.map as string[];
  const right = Math.max(...map.map((row) => row.length)) - 1;
  const at = { x: whole(0, right), y: whole(0, map.length - 1) };
  const tile: Check = (v, what) => (!Array.isArray(v) || v.length !== 2 ? `${what} must be [x, y]` : (at.x(v[0], `${what} x`) ?? at.y(v[1], `${what} y`)));
  const size = { w: optional(whole(1, MAP_MAX)), h: optional(whole(1, MAP_MAX)) };
  const spawn = fields({ ...at, type: monsterKind, body: optional(whole(1)), atk: optional(whole(0)) });

  return fields({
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
    }), 'door'),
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
      key: optional(among(KEY_COLORS)),
      fixed: optional(onlyTrue),
      awake: optional(onlyTrue),
    }), 'monster'),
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
    }), 'chest'),
    furniture: list(fields({ ...at, ...size, type: among(ALL_FURNITURE), rot: optional(whole(0, 3)) }), 'furniture'),
    traps: list(fields({ ...at, type: among(ALL_TRAPS) }), 'trap'),
    props: optional(list(fields({ ...at, id: name, type: among(ALL_PROPS) }), 'prop')),
    terrain: optional(list(fields({ ...at, ...size, type: among(TERRAINS) }), 'terrain')),
    companion: optional(fields(at)),
    objective: optional(byKind(OBJECTIVES)),
    wanderer: optional(monsterKind),
    triggers: optional(list(fields({
      id: name,
      when: byKind(TRIGGER_TIMES),
      spawn: list(spawn, 'spawn'),
      flood: optional(fields({ spread: whole(0), chill: optional(whole(0)) })),
      message: optional(name),
    }), 'trigger')),
    pieces: optional(list(fields({ ...at, type: among(PIECE_TYPES), tiles: optional(list(tile)), door: optional(name), hidden: optional(flag) }), 'piece')),
    keys: optional(list(fields({ ...at, key: among(KEY_COLORS) }), 'key')),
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
    }), 'side quest')),
    habitats: optional(list(keyOf(HABITATS))),
    depth: optional(whole(0, MAX_DEPTH)),
    prize: optional((v, what) => (v === 'random' ? null : keyOf(FINDS)(v, what))),
    rune: optional(rune),
    traders: optional(list(fields({ ...at, trader: keyOf(TRADERS) }), 'trader')),
    talks: optional(talks),
  })(q, '');
}
