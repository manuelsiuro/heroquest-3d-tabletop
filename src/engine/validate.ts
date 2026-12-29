import { sceneryPiece } from '../content/scenery';
import { FINDS } from '../content/finds/finds';
import { HABITATS } from '../content/bestiary/habitats';
import { MAX_DEPTH } from '../content/depth';
import { FOLK_IDS } from '../content/world/folk';
import { PLACES } from '../content/world/places';
import { TRADERS } from '../content/traders';
import { MONSTERS } from '../content/monsters';
import { SOLID_PIECE } from '../content/pieces';
import { Board, buildBoard, DIR_OF, EDGE_WALL, furnitureTiles, inside, onFloor, pieceTiles } from './board';
import { ITEMS } from '../content/items';
import { doorIndex, progressReach, questGround, touches, type Ground, type Progress } from './reach';
import { BIOMES, CHEST_KINDS, ChestDef, DX, DY, KEY_COLORS, KeyColor, OBJECTIVE_NEEDS_EXIT, QuestDef, ROOM_SHAPES, SIDEQUEST_KINDS, TERRAINS, VALUABLES } from './types';

/** The facts only a quest gives: what may bring a villager onto a village's board (a word said there may not, their figure would not be loaded). */
const FOUGHT = new Set(Object.values(PLACES).flatMap((p) => (p.quest ?? p.story ? [`won:${p.quest ?? p.story}`] : [])));

/** The facts the people of a scenario's board give by its own words for them (they have no others there). */
const saidOn = (q: QuestDef) => new Set((q.folk ?? []).flatMap((f) => (q.talks?.[f.id] ?? []).flatMap((n) => n.replies.flatMap((r) => r.facts ?? []))));

/** Whether n is a whole number, `least` or more. */
const isWhole = (n: number, least: number) => Number.isInteger(n) && n >= least;

/** A tile's name in the checks' tables and messages. */
const at = (x: number, y: number) => `${x},${y}`;

/** What the checks of one quest share. */
interface Check {
  q: QuestDef;
  b: Board;
  ground: Ground;
  /** What stands on each tile (`at`), as far as it was looked at. */
  used: Map<string, string>;
  errs: string[];
}

/** Where the company gets, by how hard it is made to get there. */
interface Reaches {
  /** Every bridge cut, each barred door opened by what opens it, no secret door found. */
  strict: Progress;
  /** The same with every secret door found: what a hidden passage's sconce needs. */
  found: Progress;
  /** Every door open, the secret ones too. */
  all: Uint8Array;
}

/**
 * Checks a quest's data. Returns a list of problems (empty when valid): the map and what stands on it
 * are sound, all it names exists, and the company can do what it is asked to with all ordinary doors
 * open (secret doors may only be shortcuts), every bridge cut and the portcullises down, but for those
 * whose lever it can reach from its side.
 */
export function validateQuest(q: QuestDef): string[] {
  const errs: string[] = [];
  const width = q.map[0].length;
  q.map.forEach((row, y) => {
    if (row.length !== width) errs.push(`row ${y} has width ${row.length}, expected ${width}`);
  });
  if (!BIOMES.includes(q.biome)) errs.push(`unknown biome ${String(q.biome)}`);
  const b = buildBoard(q);
  const c: Check = { q, b, ground: questGround(q, b), used: new Map(), errs };
  checkRooms(c);
  checkDoors(c);
  checkPlaces(c);
  const blocked = blockedTiles(c);
  checkTerrain(c, blocked);
  for (const tr of q.triggers ?? []) for (const sp of tr.spawn) if (!onFloor(b, sp.x, sp.y)) errs.push(`trigger ${tr.id} spawns off the floor`);
  checkTriggers(c);

  const walk = (allowSecret: boolean, strict: boolean) => progressReach(q, b, c.ground, allowSecret, strict);
  const to: Reaches = { strict: walk(false, true), found: walk(true, true), all: walk(true, false).reach };
  checkObjective(c, to);
  checkReach(c, to);
  checkPeople(c, to.strict.reach);
  checkNames(c);
  q.furniture.forEach((f, i) => {
    if (f.type === 'brazier' && !touches(b, f.x, f.y, to.all)) errs.push(`brazier f${i} cannot be reached`);
  });
  q.pieces?.forEach((p, i) => {
    if ((p.type === 'lever' || p.type === 'statue') && !touches(b, p.x, p.y, to.all)) errs.push(`piece s${i + 1} ${p.type} cannot be reached`);
  });
  checkDecor(c);
  checkDoorWorks(c, blocked, to);
  checkSidequests(c, to);
  return errs;
}

/** What is for the eye only is a known model: a solid one on rock, in nobody's way, anything else on open floor. */
function checkDecor({ q, b, errs }: Check) {
  for (const { look, x, y, rot = 0 } of q.decor ?? []) {
    const m = sceneryPiece(look);
    if (!m) {
      errs.push(`unknown decor ${look}`);
      continue;
    }
    const solid = m.place === 'solid';
    const [w, h] = !solid ? [1, 1] : rot % 2 ? [m.d ?? 1, m.w ?? 1] : [m.w ?? 1, m.d ?? 1];
    for (let ty = y; ty < y + h; ty++)
      for (let tx = x; tx < x + w; tx++) if (!inside(b, tx, ty) || onFloor(b, tx, ty) === solid) errs.push(`decor ${look} at (${tx},${ty}) is not on ${solid ? 'rock' : 'the floor'}`);
  }
}

/** Whether all tiles of room `r` hang together. */
function inOnePiece(b: Board, r: number): boolean {
  const tiles = b.roomTiles[r];
  const seen = new Set([tiles[0]]);
  const queue = [tiles[0]];
  while (queue.length) {
    const cur = queue.pop()!;
    const x = cur % b.w;
    const y = (cur - x) / b.w;
    for (let d = 0; d < 4; d++) {
      const ni = (y + DY[d]) * b.w + x + DX[d];
      if (inside(b, x + DX[d], y + DY[d]) && b.region[ni] === r && !seen.has(ni)) {
        seen.add(ni);
        queue.push(ni);
      }
    }
  }
  return seen.size === tiles.length;
}

/** Each room is one connected piece with a theme, and (delve floors) has one known shape. */
function checkRooms({ q, b, errs }: Check) {
  for (let r = 1; r < b.letters.length; r++) {
    const ch = b.letters[r];
    if (!inOnePiece(b, r)) errs.push(`room ${ch} is split in pieces`);
    if (!q.themes[ch]) errs.push(`room ${ch} has no theme`);
    if (q.roomShapes && !ROOM_SHAPES.includes(q.roomShapes[ch])) errs.push(`room ${ch} has no known shape (${q.roomShapes[ch]})`);
  }
  for (const ch of Object.keys(q.roomShapes ?? {})) if (!b.letters.includes(ch)) errs.push(`room shape for ${ch}, a room not on the map`);
}

/** Each door is on a wall between two different regions, alone there. */
function checkDoors({ q, b, errs }: Check) {
  const across = (d: QuestDef['doors'][number]) => [d.x + DX[DIR_OF[d.d]], d.y + DY[DIR_OF[d.d]]] as const;
  q.doors.forEach((d, i) => {
    const [nx, ny] = across(d);
    const what = `door ${i + 1} (${d.x},${d.y},${d.d})`;
    if (!onFloor(b, d.x, d.y) || !onFloor(b, nx, ny)) errs.push(`${what} is not between two floor tiles`);
    else if (b.region[d.y * b.w + d.x] === b.region[ny * b.w + nx]) errs.push(`${what} is inside one region`);
  });
  const edges = new Set<string>();
  for (const d of q.doors) {
    const edge = [at(d.x, d.y), at(...across(d))].sort().join('|');
    if (edges.has(edge)) errs.push(`two doors on edge ${edge}`);
    edges.add(edge);
  }
}

/** Notes what stands on a tile, which must be floor and free. */
function claim({ b, used, errs }: Check, x: number, y: number, what: string) {
  if (!onFloor(b, x, y)) errs.push(`${what} at (${x},${y}) is not on a floor tile`);
  claimAnywhere({ used, errs }, x, y, what);
}

function claimAnywhere({ used, errs }: Pick<Check, 'used' | 'errs'>, x: number, y: number, what: string) {
  const k = at(x, y);
  if (used.has(k)) errs.push(`${what} at (${x},${y}) overlaps ${used.get(k)}`);
  used.set(k, what);
}

/** Every figure and object stands on a floor tile of its own; houses and stones on rock. */
function checkPlaces(c: Check) {
  const { q, b, errs } = c;
  const put = (x: number, y: number, what: string) => claim(c, x, y, what);
  q.furniture.forEach((f, i) => furnitureTiles(f).forEach(([x, y]) => put(x, y, `furniture ${i + 1} ${f.type}`)));
  q.chests.forEach((ch, i) => put(ch.x, ch.y, `chest ${ch.id ?? i + 1}`));
  q.chests.forEach((ch, i) => errs.push(...chestErrors(ch, `chest ${ch.id ?? i + 1}`)));
  q.props?.forEach((p) => put(p.x, p.y, `prop ${p.id}`));
  checkPieces(c);
  q.start.forEach(([x, y], i) => put(x, y, `start ${i + 1}`));
  q.monsters.forEach((m, i) => put(m.x, m.y, `monster ${m.id ?? i + 1} ${m.type}`));
  for (const { id, lair } of q.monsters) if (lair && !onFloor(b, ...lair)) errs.push(`the lair of ${id} is not on the floor`);
  q.traps.forEach((t, i) => put(t.x, t.y, `trap ${i + 1}`));
  q.traders?.forEach((t) => put(t.x, t.y, `trader ${t.trader}`));
  q.folk?.forEach((f) => put(f.x, f.y, `villager ${f.id}`));
  const built = new Set<string>();
  for (const o of q.scenery ?? [])
    for (const [x, y] of furnitureTiles(o)) {
      if (!inside(b, x, y) || onFloor(b, x, y) || built.has(at(x, y))) errs.push(`${o.kind} at (${x},${y}) is not on free rock`);
      built.add(at(x, y));
    }
  if (q.companion) put(q.companion.x, q.companion.y, 'companion');
  if (q.exit) put(q.exit[0], q.exit[1], 'exit');
  // (checkDoorWorks says when a key is off the floor)
  q.keys?.forEach((k) => claimAnywhere(c, k.x, k.y, `${k.key} key`));
  if (q.start.length !== 4) errs.push('a quest needs 4 start tiles');
}

/**
 * Pieces lie on the floor, no two on a tile. Barrels, levers and statues fill theirs; a chandelier hangs
 * over one; a bridge spans tiles nothing solid stands on. A lever works a portcullis, and each
 * portcullis has one: a side quest's vault has none (the quest raises it).
 */
function checkPieces(c: Check) {
  const { q, b, errs } = c;
  const pieces = q.pieces ?? [];
  const pieceAt = new Map<string, string>();
  pieces.forEach((p, i) => {
    const what = `piece s${i + 1} ${p.type}`;
    const tiles = pieceTiles(p);
    if (!tiles.some(([x, y]) => x === p.x && y === p.y)) errs.push(`${what} does not span its own tile`);
    for (const [x, y] of tiles) {
      if (!onFloor(b, x, y)) {
        errs.push(`${what} at (${x},${y}) is not on a floor tile`);
        continue;
      }
      const k = at(x, y);
      if (pieceAt.has(k)) errs.push(`${what} at (${x},${y}) overlaps ${pieceAt.get(k)}`);
      pieceAt.set(k, what);
      if (SOLID_PIECE[p.type]) claim(c, x, y, what);
      else if (p.type === 'bridge' && b.solid[y * b.w + x]) errs.push(`${what} at (${x},${y}) is under furniture or an object`);
    }
    if (p.type === 'statue' && onFloor(b, p.x, p.y) && b.region[p.y * b.w + p.x] <= 0) errs.push(`${what} is not in a room`);
    if (p.type === 'lever' && !q.doors[doorIndex(p.door)]?.portcullis) errs.push(`${what} works no portcullis (${p.door ?? 'none'})`);
  });
  const vaults = new Set((q.sidequests ?? []).map((sq) => sq.vault).filter(Boolean));
  q.doors.forEach((d, i) => {
    if (!d.portcullis) return;
    const id = `d${i + 1}`;
    const n = pieces.filter((p) => p.type === 'lever' && p.door === id).length;
    if (n !== (vaults.has(id) ? 0 : 1)) errs.push(`portcullis ${id} has ${n} levers`);
    if (d.secret) errs.push(`portcullis ${id} is secret`);
  });
}

/** Where no terrain may lie, nor a key: on furniture, objects, people, pieces, a start tile or the exit. */
function blockedTiles({ q, b, ground }: Check): Set<string> {
  const blocked = new Set<string>();
  for (const f of q.furniture) for (const [x, y] of furnitureTiles(f)) blocked.add(at(x, y));
  for (const o of [...q.chests, ...(q.props ?? []), ...(q.traders ?? []), ...(q.folk ?? [])]) blocked.add(at(o.x, o.y));
  q.start.forEach(([x, y]) => blocked.add(at(x, y)));
  for (let i = 0; i < b.w * b.h; i++) if (ground.solidPiece[i] || ground.bridge[i]) blocked.add(at(i % b.w, Math.floor(i / b.w)));
  if (q.exit) blocked.add(at(...q.exit));
  return blocked;
}

/** Terrain lies on open floor, one kind a tile; no key lies on it, and nothing at all over a chasm. */
function checkTerrain({ q, b, used, errs }: Check, blocked: Set<string>) {
  const lies = new Map<string, string>();
  for (const t of q.terrain ?? []) {
    if (!TERRAINS.includes(t.type)) errs.push(`unknown terrain ${String(t.type)}`);
    if (t.type === 'bridge') errs.push('bridge terrain comes from a bridge piece only');
    for (const [x, y] of furnitureTiles(t)) {
      const k = at(x, y);
      const what = `terrain ${t.type} at (${x},${y})`;
      if (!onFloor(b, x, y)) errs.push(`${what} is not on a floor tile`);
      else if (blocked.has(k)) errs.push(`${what} is on ${used.get(k) ?? 'a blocked tile'}`);
      if (lies.has(k)) errs.push(`${what} overlaps ${lies.get(k)}`);
      lies.set(k, t.type);
      if (t.type === 'chasm' && onFloor(b, x, y)) {
        if (used.has(k)) errs.push(`${what} swallows ${used.get(k)}`);
        if (q.triggers?.some((tr) => tr.spawn.some((sp) => sp.x === x && sp.y === y))) errs.push(`${what} swallows a trigger spawn`);
      }
    }
  }
  for (const k of q.keys ?? []) if (lies.has(at(k.x, k.y))) errs.push(`${k.key} key at (${k.x},${k.y}) lies on ${lies.get(at(k.x, k.y))}`);
}

/** Triggers have ids of their own; a repeating one starts in round 2 or later (round 1 is the first, it never starts); rising water needs water. */
function checkTriggers({ q, errs }: Check) {
  const ids = new Set<string>();
  for (const tr of q.triggers ?? []) {
    if (ids.has(tr.id)) errs.push(`two triggers named ${tr.id}`);
    ids.add(tr.id);
    const w = tr.when;
    if (w.kind === 'every') {
      if (!isWhole(w.n, 1)) errs.push(`trigger ${tr.id} repeats every ${w.n} rounds`);
      if (w.from !== undefined && !isWhole(w.from, 2)) errs.push(`trigger ${tr.id} starts at round ${w.from}`);
      if ((w.from ?? w.n) < 2) errs.push(`trigger ${tr.id} would first fire before round 2`);
    }
    if (tr.flood) {
      if (!isWhole(tr.flood.spread, 1)) errs.push(`trigger ${tr.id} floods ${tr.flood.spread} tiles`);
      if (tr.flood.chill !== undefined && !isWhole(tr.flood.chill, 0)) errs.push(`trigger ${tr.id} chills by ${tr.flood.chill}`);
      if (!q.terrain?.some((t) => t.type === 'water')) errs.push(`trigger ${tr.id} floods a quest without water`);
    }
  }
}

/** What the objective asks for is there and in reach. */
function checkObjective({ q, b, errs }: Check, to: Reaches) {
  const { reach } = to.strict;
  const o = q.objective;
  if (OBJECTIVE_NEEDS_EXIT[o.kind]) {
    if (!q.exit) errs.push('objective needs an exit');
    else if (!reach[q.exit[1] * b.w + q.exit[0]]) errs.push('exit is unreachable');
  }
  if (o.kind === 'slay' || o.kind === 'slayEscape') {
    const m = q.monsters.find((mm) => mm.id === o.target);
    if (!m) errs.push(`slay target ${o.target} missing`);
    else if (!reach[m.y * b.w + m.x]) errs.push('slay target is unreachable');
  }
  if (o.kind === 'retrieve') {
    const relic = q.chests.find((ch) => ch.relic === o.relic);
    if (!relic) errs.push('relic chest missing');
    else if (!touches(b, relic.x, relic.y, reach)) errs.push('relic chest is unreachable');
  }
  if (o.kind === 'rescue') {
    if (!q.companion) errs.push('rescue needs a companion');
    else if (!reach[q.companion.y * b.w + q.companion.x]) errs.push('companion is unreachable');
  }
  if (o.kind === 'seal') {
    if (!q.props?.length) errs.push('seal needs altars');
    for (const p of q.props ?? []) if (!touches(b, p.x, p.y, reach)) errs.push(`altar ${p.id} is unreachable`);
  }
  if (o.kind === 'hold' && !isWhole(o.rounds, 1)) errs.push(`hold out for ${o.rounds} rounds`);
}

/** Nothing on the board is cut off (chasms are the only terrain that blocks). */
function checkReach({ q, b, errs }: Check, to: Reaches) {
  for (const ch of q.chests) if (!touches(b, ch.x, ch.y, to.all)) errs.push(`chest at (${ch.x},${ch.y}) cannot be reached`);
  q.start.forEach(([x, y], i) => {
    if (!to.strict.reach[y * b.w + x]) errs.push(`start ${i + 1} is cut off`);
  });
  q.monsters.forEach((m, i) => {
    if (!to.all[m.y * b.w + m.x]) errs.push(`monster ${m.id ?? i + 1} ${m.type} cannot be reached`);
  });
  for (const p of q.props ?? []) if (!touches(b, p.x, p.y, to.all)) errs.push(`prop ${p.id} cannot be reached`);
}

/**
 * Each trader and villager is known and stands where a hero can reach them, a villager once at most. In the
 * vale only a quest won brings one there; in a scenario any fact may, but for those said on that very board.
 */
function checkPeople({ q, b, errs }: Check, reach: Uint8Array) {
  for (const t of q.traders ?? []) {
    if (!TRADERS[t.trader]) errs.push(`unknown trader ${String(t.trader)}`);
    if (!touches(b, t.x, t.y, reach)) errs.push(`trader ${t.trader} cannot be reached`);
  }
  const said = saidOn(q);
  const met = new Set<string>();
  for (const f of q.folk ?? []) {
    if (!FOLK_IDS.includes(f.id)) errs.push(`unknown villager ${String(f.id)}`);
    if (met.has(f.id)) errs.push(`villager ${f.id} stands here twice`);
    met.add(f.id);
    if (!touches(b, f.x, f.y, reach)) errs.push(`villager ${f.id} cannot be reached`);
    for (const fact of [...(f.when?.has ?? []), ...(f.when?.not ?? [])]) {
      if (q.world && !FOUGHT.has(fact)) errs.push(`villager ${f.id} waits for ${fact}, which no quest gives`);
      if (!q.world && said.has(fact)) errs.push(`villager ${f.id} waits for ${fact}, which is said on this very board`);
    }
  }
}

/** The habitats, the depth, the prize and every kind of monster are such as the game knows; a peaceful place has no foes. */
function checkNames({ q, errs }: Check) {
  if (q.peaceful && (q.monsters.length || q.triggers?.length)) errs.push('a peaceful place has foes');
  for (const h of q.habitats ?? []) if (!HABITATS[h]) errs.push(`unknown habitat ${String(h)}`);
  if (q.depth !== undefined && !(isWhole(q.depth, 0) && q.depth <= MAX_DEPTH)) errs.push(`depth ${q.depth} is not 0 to ${MAX_DEPTH}`);
  if (q.prize && q.prize !== 'random' && !FINDS[q.prize]) errs.push(`unknown prize ${String(q.prize)}`);
  const kinds = [...q.monsters.flatMap((m) => [m.type, ...(m.phase2Summon ?? [])]), ...(q.triggers ?? []).flatMap((t) => t.spawn.map((x) => x.type)), q.wanderer];
  for (const k of new Set(kinds)) if (!MONSTERS[k]) errs.push(`unknown monster kind ${String(k)}`);
}

/**
 * Doors that need work: a locked door is neither secret nor sealed, and one key of its colour
 * (one door a colour) lies on open floor, in a chest or on a monster, where the company reaches it
 * without passing the door; a stuck door is an ordinary one; a rune-sealed door has exactly one
 * switch (a rune stone; a hidden sconce for a secret passage) the company can reach without passing
 * that door; an illusory wall is a secret door; a sconce hangs against a wall.
 */
function checkDoorWorks({ q, b, ground, errs }: Check, blocked: Set<string>, { strict, found, all }: Reaches) {
  const pieces = q.pieces ?? [];
  const keyHolders = (k: KeyColor) => (q.keys ?? []).filter((kk) => kk.key === k).length + q.chests.filter((c) => c.key === k).length + q.monsters.filter((m) => m.key === k).length;
  const seen = new Set<KeyColor>();
  q.doors.forEach((d, i) => {
    const id = `d${i + 1}`;
    if (d.lock !== undefined) {
      if (!KEY_COLORS.includes(d.lock)) errs.push(`door ${id} has an unknown lock ${String(d.lock)}`);
      if (d.secret || d.portcullis || d.rune || d.stuck) errs.push(`locked door ${id} is also secret, a portcullis, sealed or stuck`);
      if (seen.has(d.lock)) errs.push(`two doors take the ${d.lock} key`);
      seen.add(d.lock);
      const n = keyHolders(d.lock);
      if (n !== 1) errs.push(`locked door ${id} has ${n} ${d.lock} keys`);
      else if (!strict.keys.has(d.lock)) errs.push(`the ${d.lock} key of door ${id} cannot be reached without passing its door`);
    }
    if (d.stuck && (d.secret || d.portcullis || d.rune)) errs.push(`stuck door ${id} is also secret, a portcullis or sealed`);
    if (d.toughness !== undefined && !isWhole(d.toughness, 1)) errs.push(`door ${id} has toughness ${d.toughness}`);
    if (d.illusory && !d.secret) errs.push(`illusory wall ${id} is not secret`);
    if (d.illusory && d.rune) errs.push(`illusory wall ${id} is sealed`);
    if (d.rune) {
      if (d.portcullis) errs.push(`sealed door ${id} is a portcullis`);
      const sw = pieces.filter((p) => (p.type === 'runestone' || p.type === 'sconce') && p.door === id);
      if (sw.length !== 1) errs.push(`sealed door ${id} has ${sw.length} switches`);
      else {
        // a secret passage's sconce: reached once the secret doors are found, never through the passage itself
        const p = d.secret ? found : strict;
        if (!p.opened.has(i) && p.reach[d.y * b.w + d.x] + p.reach[(d.y + DY[DIR_OF[d.d]]) * b.w + d.x + DX[DIR_OF[d.d]]] > 0)
          errs.push(`the switch of sealed door ${id} cannot be reached without passing it`);
      }
    }
  });
  pieces.forEach((p, i) => {
    if (p.type !== 'runestone' && p.type !== 'sconce') return;
    const what = `piece s${i + 1} ${p.type}`;
    const d = q.doors[doorIndex(p.door)];
    if (!d?.rune) errs.push(`${what} opens no sealed door (${p.door ?? 'none'})`);
    if (p.type === 'runestone' && p.hidden) errs.push(`${what} is hidden`);
    if (p.type === 'runestone' && !touches(b, p.x, p.y, all)) errs.push(`${what} cannot be reached`);
    if (p.type === 'sconce') {
      if (![0, 1, 2, 3].some((k) => b.edge[(p.y * b.w + p.x) * 4 + k] === EDGE_WALL)) errs.push(`${what} hangs on no wall`);
      if (!found.reach[p.y * b.w + p.x] && !touches(b, p.x, p.y, found.reach)) errs.push(`${what} cannot be reached`);
    }
  });
  for (const k of q.keys ?? []) {
    const what = `${k.key} key at (${k.x},${k.y})`;
    if (!KEY_COLORS.includes(k.key)) errs.push(`unknown key ${String(k.key)}`);
    if (!onFloor(b, k.x, k.y)) errs.push(`${what} is not on a floor tile`);
    else if (blocked.has(at(k.x, k.y)) || ground.chasm[k.y * b.w + k.x]) errs.push(`${what} lies where nobody stands`);
    if (!q.doors.some((d) => d.lock === k.key)) errs.push(`${what} opens no door`);
  }
  for (const c of q.chests) if (c.key && !q.doors.some((d) => d.lock === c.key)) errs.push(`the ${c.key} key in a chest opens no door`);
  for (const m of q.monsters) {
    if (m.key && !q.doors.some((d) => d.lock === m.key)) errs.push(`the ${m.key} key a monster carries opens no door`);
    if (m.key && m.boss) errs.push('a boss carries a key');
  }
}

/** What is wrong with a chest's contents. */
function chestErrors(c: ChestDef, what: string): string[] {
  const errs: string[] = [];
  for (const it of c.items ?? []) if (ITEMS[it]?.slot !== 'consumable') errs.push(`${what} holds an unknown item ${String(it)}`);
  if (!isWhole(c.gold, 0)) errs.push(`${what} holds ${c.gold} gold`);
  if (c.trap !== undefined && !isWhole(c.trap, 0)) errs.push(`${what} has a trap of ${c.trap}`);
  if (c.kind && !CHEST_KINDS.includes(c.kind)) errs.push(`${what} is of unknown kind ${String(c.kind)}`);
  for (const v of c.valuables ?? []) if (!VALUABLES.includes(v)) errs.push(`${what} holds an unknown valuable ${String(v)}`);
  for (const id of c.finds ?? []) if (!FINDS[id]) errs.push(`${what} holds an unknown find ${String(id)}`);
  if (Boolean(c.locked) !== (c.kind === 'strongbox')) errs.push(`${what}: only a strongbox is locked, and it always is`);
  if (c.gear && c.kind !== 'rack') errs.push(`${what}: only a weapon rack holds gear`);
  if (c.relic && c.kind) errs.push(`${what}: a relic chest has no kind`);
  return errs;
}

/**
 * A delve floor's side quests: unique ids, each kind's things where it says, within reach (the
 * prisoner, the braziers and the stair with every portcullis down; the relic, the champion and the
 * vault's chest at least through secret doors and the vault), and a vault that is a portcullis.
 */
function checkSidequests({ q, b, errs }: Check, { strict: { reach }, all }: Reaches) {
  const ids = new Set<string>();
  for (const sq of q.sidequests ?? []) {
    const what = `side quest ${sq.id} (${sq.kind})`;
    if (ids.has(sq.id)) errs.push(`two side quests named ${sq.id}`);
    ids.add(sq.id);
    if (!SIDEQUEST_KINDS.includes(sq.kind)) errs.push(`${what}: unknown kind`);
    if (!isWhole(sq.gold, 0)) errs.push(`${what}: gold ${sq.gold}`);
    if (sq.kind === 'rescue') {
      if (!q.companion || q.companion.x !== sq.x || q.companion.y !== sq.y) errs.push(`${what}: no prisoner at (${sq.x},${sq.y})`);
      else if (!touches(b, sq.x, sq.y, reach)) errs.push(`${what}: the prisoner cannot be reached`);
      const [sx, sy] = q.exit ?? q.start[0];
      if (!reach[sy * b.w + sx]) errs.push(`${what}: the stair cannot be reached`);
    }
    if (sq.kind === 'relic') {
      const c = q.chests.find((cc) => cc.x === sq.x && cc.y === sq.y);
      if (!c || !sq.relic || c.relic !== sq.relic) errs.push(`${what}: no relic chest at (${sq.x},${sq.y})`);
      else if (!touches(b, c.x, c.y, all)) errs.push(`${what}: the relic cannot be reached`);
    }
    if (sq.kind === 'champion') {
      const m = q.monsters.find((mm) => mm.id === sq.target);
      if (!m) errs.push(`${what}: no champion ${sq.target}`);
      else if (m.boss) errs.push(`${what}: the champion is a boss`);
      else if (!all[m.y * b.w + m.x]) errs.push(`${what}: the champion cannot be reached`);
      if (!sq.trait) errs.push(`${what}: no elite trait`);
    }
    if (sq.kind === 'braziers') {
      const list = sq.braziers ?? [];
      if (list.length < 2) errs.push(`${what}: ${list.length} braziers`);
      for (const id of list) {
        const f = /^f\d+$/.test(id) ? q.furniture[Number(id.slice(1))] : undefined;
        if (f?.type !== 'brazier') errs.push(`${what}: ${id} is no brazier`);
        else if (!touches(b, f.x, f.y, reach)) errs.push(`${what}: brazier ${id} cannot be reached`);
      }
      if (!q.doors[doorIndex(sq.vault)]?.portcullis) errs.push(`${what}: the vault ${sq.vault ?? 'none'} is no portcullis`);
      const c = q.chests.find((cc) => cc.x === sq.x && cc.y === sq.y);
      if (!c) errs.push(`${what}: no vault chest at (${sq.x},${sq.y})`);
      else if (touches(b, c.x, c.y, reach)) errs.push(`${what}: the vault's chest is not behind its portcullis`);
    }
  }
}
