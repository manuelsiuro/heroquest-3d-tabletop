import { buildBoard, DIR_OF, furnitureTiles, inside } from './board';
import { BIOMES, DX, DY, QuestDef, TERRAINS } from './types';

/**
 * Checks a quest's data. Returns a list of problems (empty when valid):
 * rows of equal width, each room one connected piece, doors on a wall
 * between two different regions, every figure and object on its own floor
 * tile, and every objective reachable from the start with all ordinary
 * doors open (secret doors may only be shortcuts). Terrain lies on open floor
 * (never on a start, furniture, a chest, a prop or the exit), and chasms never
 * cut anything the quest needs off from the start.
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
  if (q.exit) blocked.add(`${q.exit[0]},${q.exit[1]}`);
  for (const t of q.terrain ?? []) {
    if (!TERRAINS.includes(t.type)) errs.push(`unknown terrain ${String(t.type)}`);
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

  // objective reachability with ordinary doors open, nothing in the way but furniture & objects
  const flood = (allowSecret: boolean) => {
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
        if (e === -1 || (e >= 0 && q.doors[e].secret && !allowSecret)) continue;
        const ni = (y + DY[d]) * b.w + x + DX[d];
        if (out[ni] || b.solid[ni] || chasm[ni]) continue;
        out[ni] = 1;
        queue.push(ni);
      }
    }
    return out;
  };
  const reach = flood(false);
  const reachAll = flood(true);
  const touchable = (x: number, y: number, area = reach) =>
    [0, 1, 2, 3].some((d) => {
      const nx = x + DX[d];
      const ny = y + DY[d];
      return inside(b, nx, ny) && area[ny * b.w + nx] && b.edge[(y * b.w + x) * 4 + d] === -2;
    });
  const o = q.objective;
  if (o.kind === 'escape' || o.kind === 'retrieve' || o.kind === 'rescue') {
    if (!q.exit) errs.push('objective needs an exit');
    else if (!reach[q.exit[1] * b.w + q.exit[0]]) errs.push('exit is unreachable');
  }
  if (o.kind === 'slay') {
    const m = q.monsters.find((mm) => mm.id === o.target);
    if (!m) errs.push(`slay target ${o.target} missing`);
    else if (!reach[m.y * b.w + m.x]) errs.push('slay target is unreachable');
  }
  if (o.kind === 'retrieve') {
    const c = q.chests.find((cc) => cc.relic === o.relic);
    if (!c) errs.push('relic chest missing');
    else if (!touchable(c.x, c.y)) errs.push('relic chest is unreachable');
  }
  if (o.kind === 'rescue') {
    if (!q.companion) errs.push('rescue needs a companion');
    else if (!reach[q.companion.y * b.w + q.companion.x]) errs.push('companion is unreachable');
  }
  if (o.kind === 'seal') {
    if (!q.props?.length) errs.push('seal needs altars');
    for (const p of q.props ?? []) if (!touchable(p.x, p.y)) errs.push(`altar ${p.id} is unreachable`);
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
  return errs;
}
