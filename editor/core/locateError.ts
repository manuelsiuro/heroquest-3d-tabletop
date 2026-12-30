// Where on the map one of the engine's error messages points, and the quick fix for it if there is one.

import { furnitureTiles } from '../../src/engine/board';
import { SCENERY, type QuestDef } from '../../src/engine/types';
import type { EditorIssue, Selection } from './types';

export type Place = Pick<EditorIssue, 'tile' | 'selection' | 'fixId' | 'fixLabel'>;
type Tile = [number, number];
type Locator = (q: QuestDef, message: string, tile: Tile | undefined) => Place | null;
type Listed = Extract<Selection, { index: number }>['kind'];
type Spot = { x: number; y: number };

const COORD_RE = /\((\d+)\s*,\s*(\d+)/;
const SCENERY_RE = new RegExp(`^(?:${SCENERY.join('|')}) at .* is not on free rock$`);

const isAt = (tile: Tile | undefined) => (o: Spot) => tile !== undefined && o.x === tile[0] && o.y === tile[1];

/** The tile the message names, else the object's own. */
function listed(kind: Listed, list: readonly Spot[] | undefined, index: number, tile: Tile | undefined): Place | null {
  const o = list?.[index];
  return o ? { tile: tile ?? [o.x, o.y], selection: { kind, index } } : null;
}

/** "trap 3": the third one, or the one at index 3 where `first` is 0. */
const byNumber = (re: RegExp, kind: Listed, list: (q: QuestDef) => readonly Spot[] | undefined, first = 1): Locator => (q, message, tile) => {
  const m = re.exec(message);
  return m && listed(kind, list(q), Number(m[1]) - first, tile);
};

/** "altar north_ward": by its id; `orNumber`: one without an id goes by its number. */
const byId = (re: RegExp, kind: Listed, list: (q: QuestDef) => ReadonlyArray<Spot & { id?: string }> | undefined, orNumber = false): Locator => (q, message, tile) => {
  const token = re.exec(message)?.[1];
  if (!token) return null;
  const index = (list(q) ?? []).findIndex((o) => o.id === token);
  return listed(kind, list(q), index < 0 && orNumber && /^\d+$/.test(token) ? Number(token) - 1 : index, tile);
};

const trader: Locator = (q, message, tile) => {
  const id = /^trader\s+(\S+)/i.exec(message)?.[1];
  if (!id || !q.traders) return null;
  const there = q.traders.findIndex(isAt(tile));
  const place = listed('trader', q.traders, there >= 0 ? there : q.traders.findIndex((t) => t.trader === id), tile);
  return place && { ...place, fixId: 'move-traders', fixLabel: 'Move trader' };
};

const villager: Locator = (q, message, tile) => {
  const id = /^villager\s+(\S+)/i.exec(message)?.[1];
  const place = id ? listed('folk', q.folk, (q.folk ?? []).findIndex((f) => f.id === id && (!tile || isAt(tile)(f))), tile) : null;
  // moving them mends where they stand, not what they wait for
  if (!place || /waits for|stands here twice/.test(message)) return place;
  return { ...place, fixId: 'move-folk', fixLabel: 'Move villager' };
};

const scenery: Locator = (q, message, tile) => {
  if (!tile || !SCENERY_RE.test(message)) return null;
  // two may overlap there: the later one is the one in the way
  const index = (q.scenery ?? []).flatMap((s, i) => (furnitureTiles(s).some(([x, y]) => x === tile[0] && y === tile[1]) ? [i] : [])).pop();
  return index === undefined ? null : { tile, selection: { kind: 'scenery', index }, fixId: 'settle-scenery', fixLabel: 'Give it rock' };
};

const CHEST_RE = /\bchest\s+([^\s:]+)/i;
const chestById = byId(CHEST_RE, 'chest', (q) => q.chests, true);
const chest: Locator = (q, message, tile) => {
  if (CHEST_RE.exec(message)?.[1].toLowerCase() === 'at') return tile ? listed('chest', q.chests, q.chests.findIndex(isAt(tile)), tile) : null;
  const place = chestById(q, message, tile);
  return place && message.includes('strongbox') ? { ...place, fixId: 'sync-strongbox-locks', fixLabel: 'Fix locks' } : place;
};

const trigger: Locator = (q, message, tile) => {
  const id = /\btrigger\s+([^\s:]+)/i.exec(message)?.[1];
  const index = (q.triggers ?? []).findIndex((t) => t.id === id);
  if (index < 0) return null;
  const first = q.triggers![index].spawn[0];
  return { tile: tile ?? (first && [first.x, first.y]), selection: { kind: 'trigger', index } };
};

const key: Locator = (q, message, tile) => (tile && message.toLowerCase().includes('key at') ? listed('key', q.keys, (q.keys ?? []).findIndex(isAt(tile)), tile) : null);

const slayTarget: Locator = (q, message) =>
  message.includes('slay target') && /missing|no monster|not found/.test(message) && !message.includes('unreachable') && q.monsters.length > 0
    ? { fixId: 'assign-missing-boss-id', fixLabel: 'Link target' }
    : null;

const room: Locator = (_, message) => {
  const letter = /\broom\s+(\S+)\s+(?:has no theme|has no known shape|is split)/i.exec(message)?.[1];
  return letter ? { selection: { kind: 'room', letter } } : null;
};

/** The first that knows the message has it: a message may name several things, the one at fault before the others. */
const LOCATORS: readonly Locator[] = [
  trader,
  villager,
  scenery,
  (_, message) => (message === 'a peaceful place has foes' ? { fixId: 'peaceful-rules', fixLabel: 'Take the foes away' } : null),
  byNumber(/\b(?:door|portcullis|illusory\s+wall|rune\s+door)\s+(?:d)?(\d+)\b/i, 'door', (q) => q.doors),
  // the boss itself: its lair is set in its card
  byId(/\blair of (\S+)/, 'monster', (q) => q.monsters),
  byId(/\bmonster\s+(?:m(?=\d))?([^\s:]+)/i, 'monster', (q) => q.monsters, true),
  chest,
  byNumber(/\bfurniture\s+(\d+)\b/i, 'furniture', (q) => q.furniture),
  byNumber(/\bbrazier\s+f(\d+)\b/i, 'furniture', (q) => q.furniture, 0),
  byNumber(/\btrap\s+(\d+)\b/i, 'trap', (q) => q.traps),
  byNumber(/\bpiece\s+s(\d+)\b/i, 'piece', (q) => q.pieces),
  byId(/\b(?:prop|altar)\s+([^\s:]+)/i, 'prop', (q) => q.props),
  trigger,
  byId(/\bside\s*quest\s+([^\s:]+)/i, 'sidequest', (q) => q.sidequests),
  key,
  byNumber(/\bstart\s+(\d+)\b/i, 'start', (q) => q.start.map(([x, y]) => ({ x, y }))),
  (_, message) => (message === 'a quest needs 4 start tiles' ? { fixId: 'fill-missing-starts', fixLabel: 'Auto-fill starts' } : null),
  slayTarget,
  room,
  (q, message) => (q.exit && message.includes('exit') ? { tile: q.exit, selection: { kind: 'exit' } } : null),
  (q, message) => (q.companion && message.includes('companion') ? { tile: [q.companion.x, q.companion.y], selection: { kind: 'companion' } } : null),
];

export function locateError(q: QuestDef, message: string): Place {
  const at = COORD_RE.exec(message);
  const tile: Tile | undefined = at ? [Number(at[1]), Number(at[2])] : undefined;
  let place: Place = { tile };
  for (const locate of LOCATORS) {
    const found = locate(q, message, tile);
    if (found) {
      place = found;
      break;
    }
  }
  return message.includes('chasm') && q.terrain?.some((t) => t.type === 'chasm') ? { ...place, fixId: 'clear-chasm-conflicts', fixLabel: 'Clear chasm' } : place;
}
