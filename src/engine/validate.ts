import { FINDS } from '../content/finds/finds';
import { HABITATS } from '../content/bestiary/habitats';
import { MAX_DEPTH } from '../content/depth';
import { FOLK_IDS } from '../content/world/folk';
import { PLACES } from '../content/world/places';
import { TALKS } from '../content/world/talks';
import { TRADERS } from '../content/traders';
import { MONSTERS } from '../content/monsters';
import { SOLID_PIECE } from '../content/pieces';
import { Board, buildBoard, DIR_OF, EDGE_OPEN, EDGE_WALL, furnitureTiles, inside } from './board';
import { ITEMS } from '../content/items';
import { BIOMES, CHEST_KINDS, ChestDef, DX, DY, KEY_COLORS, KeyColor, OBJECTIVE_NEEDS_EXIT, QuestDef, ROOM_SHAPES, SIDEQUEST_KINDS, TERRAINS, VALUABLES } from './types';

/** The facts only a quest gives: what may bring a villager onto a board of the vale (a word said there may not, their figure would not be loaded). */
const FOUGHT = new Set(Object.values(PLACES).flatMap((p) => (p.quest ?? p.story ? [`won:${p.quest ?? p.story}`] : [])));

/** The facts the people of a scenario's board give by their own words there. */
const saidOn = (q: QuestDef) => new Set((q.folk ?? []).flatMap((f) => (q.talks?.[f.id] ?? TALKS[f.id] ?? []).flatMap((n) => n.replies.flatMap((r) => r.facts ?? []))));

/**
 * Checks a quest's data. Returns a list of problems (empty when valid):
 * rows of equal width, each room one connected piece, doors on a wall
 * between two different regions, every figure and object on its own floor
 * tile, and every objective reachable from the start with all ordinary
 * doors open (secret doors may only be shortcuts). Terrain lies on open floor
 * (never on a start, furniture, a chest, a prop or the exit), and chasms never
 * cut anything the quest needs off from the start. Pieces lie on the floor without
 * overlapping anything solid; a lever works a portcullis; the objective stays within
 * reach with every bridge cut and the portcullises down, but for those whose lever the
 * company can reach from its side. Triggers: unique ids; a repeating one (`every`) first fires in
 * round 2 or later; rising water floods a whole number of tiles, in a quest that has water.
 * Room shapes (delve floors): one known shape for each room on the map, and no other.
 * Doors that need work (see checkDoorWorks): a locked door's key, and a rune seal's switch (a
 * secret passage's sconce too, once the secret doors are found), can be reached without passing
 * that door; a key lies on a tile of its own, never on terrain.
 * Chests hold known consumables, valuables and finds, gold and traps of whole numbers, a lock only
 * on a strongbox, gear only on a rack. Every monster kind, habitat, trader and prize exists, and
 * each trader stands where a hero can reach them; so does each villager, there once at most. In the vale only a
 * quest won brings one there; in a scenario any fact may, but for those said on that very board.
 */
export function validateQuest(q: QuestDef): string[] {
  const errs: string[] = [];
  const width = q.map[0].length;
  q.map.forEach((row, y) => {
    if (row.length !== width) errs.push(`row ${y} has width ${row.length}, expected ${width}`);
  });
  if (!BIOMES.includes(q.biome)) errs.push(`unknown biome ${String(q.biome)}`);
  const b = buildBoard(q);
  const floor = (x: number, y: number) => inside(b, x, y) && b.region[y * b.w + x] >= 0;

  // each room letter is one connected piece
  for (let r = 1; r < b.letters.length; r++) {
    const tiles = new Set(b.roomTiles[r]);
    const first = b.roomTiles[r][0];
    const seen = new Set([first]);
    const queue = [first];
    while (queue.length) {
      const cur = queue.pop()!;
      const x = cur % b.w;
      const y = (cur - x) / b.w;
      for (let d = 0; d < 4; d++) {
        const ni = (y + DY[d]) * b.w + x + DX[d];
        if (inside(b, x + DX[d], y + DY[d]) && tiles.has(ni) && !seen.has(ni)) {
          seen.add(ni);
          queue.push(ni);
        }
      }
    }
    if (seen.size !== tiles.size) errs.push(`room ${b.letters[r]} is split in pieces`);
    if (!q.themes[b.letters[r]]) errs.push(`room ${b.letters[r]} has no theme`);
    if (q.roomShapes && !ROOM_SHAPES.includes(q.roomShapes[b.letters[r]])) errs.push(`room ${b.letters[r]} has no known shape (${q.roomShapes[b.letters[r]]})`);
  }
  for (const ch of Object.keys(q.roomShapes ?? {})) if (!b.letters.includes(ch)) errs.push(`room shape for ${ch}, a room not on the map`);

  q.doors.forEach((d, i) => {
    const dir = DIR_OF[d.d];
    const nx = d.x + DX[dir];
    const ny = d.y + DY[dir];
    if (!floor(d.x, d.y) || !floor(nx, ny)) {
      errs.push(`door ${i + 1} (${d.x},${d.y},${d.d}) is not between two floor tiles`);
      return;
    }
    if (b.region[d.y * b.w + d.x] === b.region[ny * b.w + nx]) {
      errs.push(`door ${i + 1} (${d.x},${d.y},${d.d}) is inside one region`);
    }
  });
  const doorKeys = new Set<string>();
  q.doors.forEach((d) => {
    const dir = DIR_OF[d.d];
    const a = `${d.x},${d.y}`;
    const c = `${d.x + DX[dir]},${d.y + DY[dir]}`;
    const k = a < c ? `${a}|${c}` : `${c}|${a}`;
    if (doorKeys.has(k)) errs.push(`two doors on edge ${k}`);
    doorKeys.add(k);
  });

  // occupancy
  const used = new Map<string, string>();
  const claim = (x: number, y: number, what: string, needFloor = true) => {
    if (needFloor && !floor(x, y)) errs.push(`${what} at (${x},${y}) is not on a floor tile`);
    const k = `${x},${y}`;
    if (used.has(k)) errs.push(`${what} at (${x},${y}) overlaps ${used.get(k)}`);
    used.set(k, what);
  };
  q.furniture.forEach((f, i) => furnitureTiles(f).forEach(([x, y]) => claim(x, y, `furniture ${i + 1} ${f.type}`)));
  q.chests.forEach((c, i) => claim(c.x, c.y, `chest ${c.id ?? i + 1}`));
  q.chests.forEach((c, i) => errs.push(...chestErrors(c, `chest ${c.id ?? i + 1}`)));
  (q.props ?? []).forEach((p) => claim(p.x, p.y, `prop ${p.id}`));
  // pieces: barrels, levers and statues fill their tile; a chandelier hangs over one; a bridge spans tiles
  const walk = questGround(q, b);
  const { solidPiece, bridge } = walk;
  const pieceAt = new Map<string, string>();
  const pieces = q.pieces ?? [];
  pieces.forEach((p, i) => {
    const what = `piece s${i + 1} ${p.type}`;
    const tiles = p.type === 'bridge' ? (p.tiles ?? [[p.x, p.y]]) : [[p.x, p.y]];
    if (p.type === 'bridge' && !tiles.some(([x, y]) => x === p.x && y === p.y)) errs.push(`${what} does not span its own tile`);
    for (const [x, y] of tiles) {
      if (!floor(x, y)) {
        errs.push(`${what} at (${x},${y}) is not on a floor tile`);
        continue;
      }
      const k = `${x},${y}`;
      if (pieceAt.has(k)) errs.push(`${what} at (${x},${y}) overlaps ${pieceAt.get(k)}`);
      pieceAt.set(k, what);
      if (SOLID_PIECE[p.type]) claim(x, y, what);
      else if (p.type === 'bridge' && b.solid[y * b.w + x]) errs.push(`${what} at (${x},${y}) is under furniture or an object`);
    }
    if (p.type === 'statue' && floor(p.x, p.y) && b.region[p.y * b.w + p.x] <= 0) errs.push(`${what} is not in a room`);
    if (p.type === 'lever') {
      if (!q.doors[doorIndex(p.door)]?.portcullis) errs.push(`${what} works no portcullis (${p.door ?? 'none'})`);
    }
  });
  // a side quest's vault is a portcullis with no lever: the quest raises it
  const vaults = new Set((q.sidequests ?? []).map((sq) => sq.vault).filter(Boolean));
  q.doors.forEach((d, i) => {
    if (!d.portcullis) return;
    const n = pieces.filter((p) => p.type === 'lever' && p.door === `d${i + 1}`).length;
    if (n !== (vaults.has(`d${i + 1}`) ? 0 : 1)) errs.push(`portcullis d${i + 1} has ${n} levers`);
    if (d.secret) errs.push(`portcullis d${i + 1} is secret`);
  });
  q.start.forEach(([x, y], i) => claim(x, y, `start ${i + 1}`));
  q.monsters.forEach((m, i) => claim(m.x, m.y, `monster ${m.id ?? i + 1} ${m.type}`));
  q.traps.forEach((t, i) => claim(t.x, t.y, `trap ${i + 1}`));
  q.traders?.forEach((t) => claim(t.x, t.y, `trader ${t.trader}`));
  q.folk?.forEach((f) => claim(f.x, f.y, `villager ${f.id}`));
  // houses and stones stand on rock, each on its own
  const built = new Set<number>();
  for (const o of q.scenery ?? [])
    for (const [x, y] of furnitureTiles(o)) {
      const i = y * b.w + x;
      if (!inside(b, x, y) || b.region[i] >= 0 || built.has(i)) errs.push(`${o.kind} at (${x},${y}) is not on free rock`);
      built.add(i);
    }
  if (q.companion) claim(q.companion.x, q.companion.y, 'companion');
  if (q.exit) claim(q.exit[0], q.exit[1], 'exit');
  // a key lies on a tile of its own (checkDoorWorks says when it is off the floor)
  (q.keys ?? []).forEach((k) => claim(k.x, k.y, `${k.key} key`, false));
  if (q.start.length !== 4) errs.push('a quest needs 4 start tiles');

  // terrain: open floor only, one kind per tile
  const ground = new Map<string, string>();
  const blocked = new Set<string>();
  q.furniture.forEach((f) => furnitureTiles(f).forEach(([x, y]) => blocked.add(`${x},${y}`)));
  q.chests.forEach((c) => blocked.add(`${c.x},${c.y}`));
  [...(q.props ?? []), ...(q.traders ?? []), ...(q.folk ?? [])].forEach((p) => blocked.add(`${p.x},${p.y}`));
  q.start.forEach(([x, y]) => blocked.add(`${x},${y}`));
  for (let i = 0; i < b.w * b.h; i++) if (solidPiece[i] || bridge[i]) blocked.add(`${i % b.w},${Math.floor(i / b.w)}`);
  if (q.exit) blocked.add(`${q.exit[0]},${q.exit[1]}`);
  for (const t of q.terrain ?? []) {
    if (!TERRAINS.includes(t.type)) errs.push(`unknown terrain ${String(t.type)}`);
    if (t.type === 'bridge') errs.push('bridge terrain comes from a bridge piece only');
    for (const [x, y] of furnitureTiles(t)) {
      const what = `terrain ${t.type} at (${x},${y})`;
      if (!floor(x, y)) errs.push(`${what} is not on a floor tile`);
      else if (blocked.has(`${x},${y}`)) errs.push(`${what} is on ${used.get(`${x},${y}`) ?? 'a blocked tile'}`);
      if (ground.has(`${x},${y}`)) errs.push(`${what} overlaps ${ground.get(`${x},${y}`)}`);
      ground.set(`${x},${y}`, t.type);
      if (t.type === 'chasm' && floor(x, y)) {
        const other = used.get(`${x},${y}`);
        if (other) errs.push(`${what} swallows ${other}`);
        if (q.triggers?.some((tr) => tr.spawn.some((sp) => sp.x === x && sp.y === y))) errs.push(`${what} swallows a trigger spawn`);
      }
    }
  }
  for (const k of q.keys ?? []) if (ground.has(`${k.x},${k.y}`)) errs.push(`${k.key} key at (${k.x},${k.y}) lies on ${ground.get(`${k.x},${k.y}`)}`);
  for (const tr of q.triggers ?? []) for (const sp of tr.spawn) if (!floor(sp.x, sp.y)) errs.push(`trigger ${tr.id} spawns off the floor`);
  // triggers: a repeating one runs from round 2 on (round 1 never starts, it is the first); rising water needs water
  const ids = new Set<string>();
  for (const tr of q.triggers ?? []) {
    if (ids.has(tr.id)) errs.push(`two triggers named ${tr.id}`);
    ids.add(tr.id);
    const w = tr.when;
    if (w.kind === 'every') {
      if (!Number.isInteger(w.n) || w.n < 1) errs.push(`trigger ${tr.id} repeats every ${w.n} rounds`);
      if (w.from !== undefined && (!Number.isInteger(w.from) || w.from < 2)) errs.push(`trigger ${tr.id} starts at round ${w.from}`);
      if ((w.from ?? w.n) < 2) errs.push(`trigger ${tr.id} would first fire before round 2`);
    }
    if (tr.flood) {
      if (!Number.isInteger(tr.flood.spread) || tr.flood.spread < 1) errs.push(`trigger ${tr.id} floods ${tr.flood.spread} tiles`);
      if (tr.flood.chill !== undefined && (!Number.isInteger(tr.flood.chill) || tr.flood.chill < 0)) errs.push(`trigger ${tr.id} chills by ${tr.flood.chill}`);
      if (!(q.terrain ?? []).some((t) => t.type === 'water')) errs.push(`trigger ${tr.id} floods a quest without water`);
    }
  }

  // objective reachability with ordinary doors open, nothing in the way but furniture & objects.
  // `strict`: every bridge cut, and a portcullis open only once its lever can be reached.
  const touchable = (x: number, y: number, area: Uint8Array) => touches(b, x, y, area);
  const progress = progressReach(q, b, walk, false, true);
  const reach = progress.reach;
  const reachAll = progressReach(q, b, walk, true, false).reach;
  // as `progress`, every secret door found: what a hidden passage's sconce needs
  const found = progressReach(q, b, walk, true, true);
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
    const c = q.chests.find((cc) => cc.relic === o.relic);
    if (!c) errs.push('relic chest missing');
    else if (!touchable(c.x, c.y, reach)) errs.push('relic chest is unreachable');
  }
  if (o.kind === 'rescue') {
    if (!q.companion) errs.push('rescue needs a companion');
    else if (!reach[q.companion.y * b.w + q.companion.x]) errs.push('companion is unreachable');
  }
  if (o.kind === 'seal') {
    if (!q.props?.length) errs.push('seal needs altars');
    for (const p of q.props ?? []) if (!touchable(p.x, p.y, reach)) errs.push(`altar ${p.id} is unreachable`);
  }
  if (o.kind === 'hold' && (!Number.isInteger(o.rounds) || o.rounds < 1)) errs.push(`hold out for ${o.rounds} rounds`);
  for (const c of q.chests) if (!touchable(c.x, c.y, reachAll)) errs.push(`chest at (${c.x},${c.y}) cannot be reached`);
  // nothing the quest needs is cut off (chasms are the only terrain that blocks)
  q.start.forEach(([x, y], i) => {
    if (!reach[y * b.w + x]) errs.push(`start ${i + 1} is cut off`);
  });
  q.monsters.forEach((m, i) => {
    if (!reachAll[m.y * b.w + m.x]) errs.push(`monster ${m.id ?? i + 1} ${m.type} cannot be reached`);
  });
  for (const p of q.props ?? []) if (!touchable(p.x, p.y, reachAll)) errs.push(`prop ${p.id} cannot be reached`);
  for (const t of q.traders ?? []) {
    if (!TRADERS[t.trader]) errs.push(`unknown trader ${String(t.trader)}`);
    if (!touchable(t.x, t.y, reach)) errs.push(`trader ${t.trader} cannot be reached`);
  }
  const said = saidOn(q);
  const met = new Set<string>();
  for (const f of q.folk ?? []) {
    if (!FOLK_IDS.includes(f.id)) errs.push(`unknown villager ${String(f.id)}`);
    if (met.has(f.id)) errs.push(`villager ${f.id} stands here twice`);
    met.add(f.id);
    if (!touchable(f.x, f.y, reach)) errs.push(`villager ${f.id} cannot be reached`);
    for (const fact of [...(f.when?.has ?? []), ...(f.when?.not ?? [])]) {
      if (q.world && !FOUGHT.has(fact)) errs.push(`villager ${f.id} waits for ${fact}, which no quest gives`);
      if (!q.world && said.has(fact)) errs.push(`villager ${f.id} waits for ${fact}, which is said on this very board`);
    }
  }
  if (q.peaceful && (q.monsters.length || q.triggers?.length)) errs.push('a peaceful place has foes');
  for (const h of q.habitats ?? []) if (!HABITATS[h]) errs.push(`unknown habitat ${String(h)}`);
  if (q.depth !== undefined && !(Number.isInteger(q.depth) && q.depth >= 0 && q.depth <= MAX_DEPTH)) errs.push(`depth ${q.depth} is not 0 to ${MAX_DEPTH}`);
  if (q.prize && q.prize !== 'random' && !FINDS[q.prize]) errs.push(`unknown prize ${String(q.prize)}`);
  const kinds = [...q.monsters.flatMap((m) => [m.type, ...(m.phase2Summon ?? [])]), ...(q.triggers ?? []).flatMap((t) => t.spawn.map((x) => x.type)), q.wanderer];
  for (const k of new Set(kinds)) {
    if (!MONSTERS[k]) errs.push(`unknown monster kind ${String(k)}`);
  }
  q.furniture.forEach((f, i) => {
    if (f.type === 'brazier' && !touchable(f.x, f.y, reachAll)) errs.push(`brazier f${i} cannot be reached`);
  });
  pieces.forEach((p, i) => {
    if ((p.type === 'lever' || p.type === 'statue') && !touchable(p.x, p.y, reachAll)) errs.push(`piece s${i + 1} ${p.type} cannot be reached`);
  });
  checkDoorWorks(q, b, blocked, progress, found, reachAll, errs);
  errs.push(...sidequestErrors(q, b, reach, reachAll));
  return errs;
}

/** The ground a quest's figures cannot cross: solid pieces and chasms; and the tiles a bridge spans. */
export interface Ground {
  solidPiece: Uint8Array;
  chasm: Uint8Array;
  bridge: Uint8Array;
}

/** A quest's ground (what validateQuest works out while it checks the pieces and the terrain). */
export function questGround(q: QuestDef, b: Board): Ground {
  const g: Ground = { solidPiece: new Uint8Array(b.w * b.h), chasm: new Uint8Array(b.w * b.h), bridge: new Uint8Array(b.w * b.h) };
  const floor = (x: number, y: number) => inside(b, x, y) && b.region[y * b.w + x] >= 0;
  for (const p of q.pieces ?? []) {
    for (const [x, y] of p.type === 'bridge' ? (p.tiles ?? [[p.x, p.y]]) : [[p.x, p.y]]) {
      if (!floor(x, y)) continue;
      if (SOLID_PIECE[p.type]) g.solidPiece[y * b.w + x] = 1;
      else if (p.type === 'bridge') g.bridge[y * b.w + x] = 1;
    }
  }
  for (const t of q.terrain ?? []) if (t.type === 'chasm') for (const [x, y] of furnitureTiles(t)) if (floor(x, y)) g.chasm[y * b.w + x] = 1;
  return g;
}

/** What the company reaches from the start, and the keys it found and the doors it got open on the way. */
export interface Progress {
  reach: Uint8Array;
  keys: Set<KeyColor>;
  /** Door indices opened from afar: portcullises raised by their lever, rune seals by their switch. */
  opened: Set<number>;
}

/** The index of a door id (`d<n>`), or -1. */
const doorIndex = (id: string | undefined) => (id && /^d\d+$/.test(id) ? Number(id.slice(1)) - 1 : -1);

/** Whether tile (x, y) is touched from `area`: a tile of it next door, with no wall or door between. */
const touches = (b: Board, x: number, y: number, area: Uint8Array) =>
  [0, 1, 2, 3].some((d) => {
    const nx = x + DX[d];
    const ny = y + DY[d];
    return inside(b, nx, ny) && area[ny * b.w + nx] === 1 && b.edge[(y * b.w + x) * 4 + d] === EDGE_OPEN;
  });

/**
 * Where the company can walk from the first start tile: through open edges and ordinary doors,
 * never onto furniture, objects, solid pieces or chasms. `allowSecret`: secret doors count as found.
 * `strict`: every bridge is cut; a portcullis opens once its lever can be touched, a rune seal once
 * its switch can be, and a locked door once its key is reached (lying on a reached tile, in a chest
 * that can be touched, carried by a monster standing on a reached tile). Not strict: every door opens.
 */
export function progressReach(q: QuestDef, b: Board, ground: Ground, allowSecret: boolean, strict: boolean): Progress {
  const { solidPiece, chasm, bridge } = ground;
  const opened = new Set<number>();
  const keys = new Set<KeyColor>();
  const pieces = q.pieces ?? [];
  for (;;) {
    const out = new Uint8Array(b.w * b.h);
    const [sx, sy] = q.start[0];
    const queue = [sy * b.w + sx];
    out[queue[0]] = 1;
    while (queue.length) {
      const cur = queue.pop()!;
      const x = cur % b.w;
      const y = (cur - x) / b.w;
      for (let d = 0; d < 4; d++) {
        const e = b.edge[cur * 4 + d];
        if (e === EDGE_WALL || (e >= 0 && q.doors[e].secret && !allowSecret)) continue;
        if (e >= 0 && strict && q.doors[e].portcullis && !opened.has(e)) continue;
        if (e >= 0 && strict && q.doors[e].rune && !opened.has(e)) continue;
        if (e >= 0 && strict && q.doors[e].lock && !keys.has(q.doors[e].lock!)) continue;
        const ni = (y + DY[d]) * b.w + x + DX[d];
        if (out[ni] || b.solid[ni] || solidPiece[ni] || chasm[ni] || (strict && bridge[ni])) continue;
        out[ni] = 1;
        queue.push(ni);
      }
    }
    let more = false;
    for (const p of pieces) {
      const di = (p.type === 'lever' || p.type === 'runestone' || p.type === 'sconce') && p.door ? doorIndex(p.door) : -1;
      if (di < 0 || opened.has(di)) continue;
      // a sconce hangs over floor: standing under it or next to it works it
      if (!(touches(b, p.x, p.y, out) || (p.type === 'sconce' && out[p.y * b.w + p.x]))) continue;
      opened.add(di);
      more = true;
    }
    const found = (k: KeyColor | undefined, ok: boolean) => {
      if (!k || keys.has(k) || !ok) return;
      keys.add(k);
      more = true;
    };
    for (const k of q.keys ?? []) found(k.key, inside(b, k.x, k.y) && out[k.y * b.w + k.x] === 1);
    for (const c of q.chests) found(c.key, touches(b, c.x, c.y, out));
    for (const m of q.monsters) found(m.key, inside(b, m.x, m.y) && out[m.y * b.w + m.x] === 1);
    if (!more) return { reach: out, keys, opened };
  }
}

/**
 * Doors that need work: a locked door is neither secret nor sealed, and one key of its colour
 * (one door a colour) lies on open floor, in a chest or on a monster, where the company reaches it
 * without passing the door; a stuck door is an ordinary one; a rune-sealed door has exactly one
 * switch (a rune stone; a hidden sconce for a secret passage) the company can reach without passing
 * that door (`found`: the progress with every secret door found, for a passage's sconce); an illusory
 * wall is a secret door; a sconce hangs against a wall.
 */
function checkDoorWorks(q: QuestDef, b: Board, blocked: Set<string>, progress: Progress, found: Progress, reachAll: Uint8Array, errs: string[]) {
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
      else if (!progress.keys.has(d.lock)) errs.push(`the ${d.lock} key of door ${id} cannot be reached without passing its door`);
    }
    if (d.stuck && (d.secret || d.portcullis || d.rune)) errs.push(`stuck door ${id} is also secret, a portcullis or sealed`);
    if (d.toughness !== undefined && (!Number.isInteger(d.toughness) || d.toughness < 1)) errs.push(`door ${id} has toughness ${d.toughness}`);
    if (d.illusory && !d.secret) errs.push(`illusory wall ${id} is not secret`);
    if (d.illusory && d.rune) errs.push(`illusory wall ${id} is sealed`);
    if (d.rune) {
      if (d.portcullis) errs.push(`sealed door ${id} is a portcullis`);
      const sw = pieces.filter((p) => (p.type === 'runestone' || p.type === 'sconce') && p.door === id);
      if (sw.length !== 1) errs.push(`sealed door ${id} has ${sw.length} switches`);
      else {
        // a secret passage's sconce: reached once the secret doors are found, never through the passage itself
        const p = d.secret ? found : progress;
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
    if (p.type === 'runestone' && !touches(b, p.x, p.y, reachAll)) errs.push(`${what} cannot be reached`);
    if (p.type === 'sconce') {
      if (![0, 1, 2, 3].some((k) => b.edge[(p.y * b.w + p.x) * 4 + k] === EDGE_WALL)) errs.push(`${what} hangs on no wall`);
      if (!found.reach[p.y * b.w + p.x] && !touches(b, p.x, p.y, found.reach)) errs.push(`${what} cannot be reached`);
    }
  });
  for (const k of q.keys ?? []) {
    const what = `${k.key} key at (${k.x},${k.y})`;
    if (!KEY_COLORS.includes(k.key)) errs.push(`unknown key ${String(k.key)}`);
    if (!inside(b, k.x, k.y) || b.region[k.y * b.w + k.x] < 0) errs.push(`${what} is not on a floor tile`);
    else if (blocked.has(`${k.x},${k.y}`) || (q.terrain ?? []).some((t) => t.type === 'chasm' && furnitureTiles(t).some(([x, y]) => x === k.x && y === k.y)))
      errs.push(`${what} lies where nobody stands`);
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
  if (!Number.isInteger(c.gold) || c.gold < 0) errs.push(`${what} holds ${c.gold} gold`);
  if (c.trap !== undefined && (!Number.isInteger(c.trap) || c.trap < 0)) errs.push(`${what} has a trap of ${c.trap}`);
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
function sidequestErrors(q: QuestDef, b: Board, reach: Uint8Array, reachAll: Uint8Array): string[] {
  const touchable = (x: number, y: number, area: Uint8Array) => touches(b, x, y, area);
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const sq of q.sidequests ?? []) {
    const what = `side quest ${sq.id} (${sq.kind})`;
    if (ids.has(sq.id)) errs.push(`two side quests named ${sq.id}`);
    ids.add(sq.id);
    if (!SIDEQUEST_KINDS.includes(sq.kind)) errs.push(`${what}: unknown kind`);
    if (!Number.isInteger(sq.gold) || sq.gold < 0) errs.push(`${what}: gold ${sq.gold}`);
    if (sq.kind === 'rescue') {
      if (!q.companion || q.companion.x !== sq.x || q.companion.y !== sq.y) errs.push(`${what}: no prisoner at (${sq.x},${sq.y})`);
      else if (!touchable(sq.x, sq.y, reach)) errs.push(`${what}: the prisoner cannot be reached`);
      const [sx, sy] = q.exit ?? q.start[0];
      if (!reach[sy * b.w + sx]) errs.push(`${what}: the stair cannot be reached`);
    }
    if (sq.kind === 'relic') {
      const c = q.chests.find((cc) => cc.x === sq.x && cc.y === sq.y);
      if (!c || !sq.relic || c.relic !== sq.relic) errs.push(`${what}: no relic chest at (${sq.x},${sq.y})`);
      else if (!touchable(c.x, c.y, reachAll)) errs.push(`${what}: the relic cannot be reached`);
    }
    if (sq.kind === 'champion') {
      const m = q.monsters.find((mm) => mm.id === sq.target);
      if (!m) errs.push(`${what}: no champion ${sq.target}`);
      else if (m.boss) errs.push(`${what}: the champion is a boss`);
      else if (!reachAll[m.y * b.w + m.x]) errs.push(`${what}: the champion cannot be reached`);
      if (!sq.trait) errs.push(`${what}: no elite trait`);
    }
    if (sq.kind === 'braziers') {
      const list = sq.braziers ?? [];
      if (list.length < 2) errs.push(`${what}: ${list.length} braziers`);
      for (const id of list) {
        const f = /^f\d+$/.test(id) ? q.furniture[Number(id.slice(1))] : undefined;
        if (f?.type !== 'brazier') errs.push(`${what}: ${id} is no brazier`);
        else if (!touchable(f.x, f.y, reach)) errs.push(`${what}: brazier ${id} cannot be reached`);
      }
      if (!q.doors[doorIndex(sq.vault)]?.portcullis) errs.push(`${what}: the vault ${sq.vault ?? 'none'} is no portcullis`);
      const c = q.chests.find((cc) => cc.x === sq.x && cc.y === sq.y);
      if (!c) errs.push(`${what}: no vault chest at (${sq.x},${sq.y})`);
      else if (touchable(c.x, c.y, reach)) errs.push(`${what}: the vault's chest is not behind its portcullis`);
    }
  }
  return errs;
}
