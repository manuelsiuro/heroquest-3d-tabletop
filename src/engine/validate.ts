import { SOLID_PIECE } from '../content/pieces';
import { buildBoard, DIR_OF, EDGE_OPEN, EDGE_WALL, furnitureTiles, inside } from './board';
import { BIOMES, DX, DY, OBJECTIVE_NEEDS_EXIT, QuestDef, SIDEQUEST_KINDS, TERRAINS } from './types';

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
  }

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
  (q.props ?? []).forEach((p) => claim(p.x, p.y, `prop ${p.id}`));
  // pieces: barrels, levers and statues fill their tile; a chandelier hangs over one; a bridge spans tiles
  const solidPiece = new Uint8Array(b.w * b.h);
  const bridge = new Uint8Array(b.w * b.h);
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
      if (SOLID_PIECE[p.type]) {
        claim(x, y, what);
        solidPiece[y * b.w + x] = 1;
      } else if (p.type === 'bridge') {
        bridge[y * b.w + x] = 1;
        if (b.solid[y * b.w + x]) errs.push(`${what} at (${x},${y}) is under furniture or an object`);
      }
    }
    if (p.type === 'statue' && floor(p.x, p.y) && b.region[p.y * b.w + p.x] <= 0) errs.push(`${what} is not in a room`);
    if (p.type === 'lever') {
      const di = /^d\d+$/.test(p.door ?? '') ? Number(p.door!.slice(1)) - 1 : -1;
      if (!q.doors[di]?.portcullis) errs.push(`${what} works no portcullis (${p.door ?? 'none'})`);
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
  if (q.companion) claim(q.companion.x, q.companion.y, 'companion');
  if (q.exit) claim(q.exit[0], q.exit[1], 'exit');
  if (q.start.length !== 4) errs.push('a quest needs 4 start tiles');

  // terrain: open floor only, one kind per tile
  const chasm = new Uint8Array(b.w * b.h);
  const ground = new Map<string, string>();
  const blocked = new Set<string>();
  q.furniture.forEach((f) => furnitureTiles(f).forEach(([x, y]) => blocked.add(`${x},${y}`)));
  q.chests.forEach((c) => blocked.add(`${c.x},${c.y}`));
  (q.props ?? []).forEach((p) => blocked.add(`${p.x},${p.y}`));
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
        chasm[y * b.w + x] = 1;
        const other = used.get(`${x},${y}`);
        if (other) errs.push(`${what} swallows ${other}`);
        if (q.triggers?.some((tr) => tr.spawn.some((sp) => sp.x === x && sp.y === y))) errs.push(`${what} swallows a trigger spawn`);
      }
    }
  }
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
  const touchable = (x: number, y: number, area: Uint8Array) =>
    [0, 1, 2, 3].some((d) => {
      const nx = x + DX[d];
      const ny = y + DY[d];
      return inside(b, nx, ny) && area[ny * b.w + nx] && b.edge[(y * b.w + x) * 4 + d] === EDGE_OPEN;
    });
  const flood = (allowSecret: boolean, strict: boolean) => {
    const raised = new Set<number>();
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
          if (e >= 0 && strict && q.doors[e].portcullis && !raised.has(e)) continue;
          const ni = (y + DY[d]) * b.w + x + DX[d];
          if (out[ni] || b.solid[ni] || solidPiece[ni] || chasm[ni] || (strict && bridge[ni])) continue;
          out[ni] = 1;
          queue.push(ni);
        }
      }
      let more = false;
      for (const p of pieces) {
        const di = p.type === 'lever' && p.door ? Number(p.door.slice(1)) - 1 : -1;
        if (di < 0 || raised.has(di) || !touchable(p.x, p.y, out)) continue;
        raised.add(di);
        more = true;
      }
      if (!more) return out;
    }
  };
  const reach = flood(false, true);
  const reachAll = flood(true, false);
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
  for (const c of q.chests) if (!touchable(c.x, c.y, reachAll)) errs.push(`chest at (${c.x},${c.y}) cannot be reached`);
  // nothing the quest needs is cut off (chasms are the only terrain that blocks)
  q.start.forEach(([x, y], i) => {
    if (!reach[y * b.w + x]) errs.push(`start ${i + 1} is cut off`);
  });
  q.monsters.forEach((m, i) => {
    if (!reachAll[m.y * b.w + m.x]) errs.push(`monster ${m.id ?? i + 1} ${m.type} cannot be reached`);
  });
  for (const p of q.props ?? []) if (!touchable(p.x, p.y, reachAll)) errs.push(`prop ${p.id} cannot be reached`);
  q.furniture.forEach((f, i) => {
    if (f.type === 'brazier' && !touchable(f.x, f.y, reachAll)) errs.push(`brazier f${i} cannot be reached`);
  });
  pieces.forEach((p, i) => {
    if ((p.type === 'lever' || p.type === 'statue') && !touchable(p.x, p.y, reachAll)) errs.push(`piece s${i + 1} ${p.type} cannot be reached`);
  });
  errs.push(...sidequestErrors(q, b, reach, reachAll, touchable));
  return errs;
}

/**
 * A delve floor's side quests: unique ids, each kind's things where it says, within reach (the
 * prisoner, the braziers and the stair with every portcullis down; the relic, the champion and the
 * vault's chest at least through secret doors and the vault), and a vault that is a portcullis.
 */
function sidequestErrors(
  q: QuestDef,
  b: ReturnType<typeof buildBoard>,
  reach: Uint8Array,
  reachAll: Uint8Array,
  touchable: (x: number, y: number, area: Uint8Array) => boolean
): string[] {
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
      const di = /^d\d+$/.test(sq.vault ?? '') ? Number(sq.vault!.slice(1)) - 1 : -1;
      if (!q.doors[di]?.portcullis) errs.push(`${what}: the vault ${sq.vault ?? 'none'} is no portcullis`);
      const c = q.chests.find((cc) => cc.x === sq.x && cc.y === sq.y);
      if (!c) errs.push(`${what}: no vault chest at (${sq.x},${sq.y})`);
      else if (touchable(c.x, c.y, reach)) errs.push(`${what}: the vault's chest is not behind its portcullis`);
    }
  }
  return errs;
}
