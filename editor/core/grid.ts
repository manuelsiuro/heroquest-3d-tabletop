// Pure ASCII map operations: blank quest factory, paint/rect/shape/flood, resize, shift, room letters.

import { shapeMask } from '../../src/content/delve/roomShapes';
import { DIR_OF, furnitureTiles } from '../../src/engine/board';
import { DX, DY, type QuestDef, type RoomShape, type Theme } from '../../src/engine/types';
import { compressTerrainRects, terrainMapFromQuest } from './terrain';
import { MAP_MAX, type PaintTarget, type ResizeAnchorOpt, type ScenarioChapter, type ScenarioPack } from './types';

const ROOM_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export function mapSize(q: QuestDef): { w: number; h: number } {
  const h = q.map.length;
  const w = h > 0 ? Math.max(...q.map.map((r) => r.length)) : 0;
  return { w, h };
}

export function isRoomChar(c: string): boolean {
  return c.length === 1 && c.charCodeAt(0) > 32 && !'#.,\'"\\'.includes(c);
}

export function isFloorChar(c: string): boolean {
  return c !== '#' && c !== ' ';
}

/** Corridor or open ground, trodden or not: outside the rooms. */
export const isOpenChar = (c: string): boolean => c === '.' || c === ',';

export function isValidFloorTile(q: QuestDef, x: number, y: number): boolean {
  const { w, h } = mapSize(q);
  if (x < 0 || y < 0 || x >= w || y >= h) return false;
  return isFloorChar(q.map[y]?.[x] ?? '#');
}

export function usedRoomLetters(q: QuestDef): string[] {
  const seen = new Set<string>();
  for (const row of q.map) {
    for (const c of row) {
      if (isRoomChar(c)) seen.add(c);
    }
  }
  return [...seen].sort();
}

export function nextFreeRoomLetter(q: QuestDef): string {
  const used = new Set(usedRoomLetters(q));
  for (const ch of ROOM_ALPHABET) {
    if (!used.has(ch)) return ch;
  }
  for (let k = 0; k < 4096; k++) {
    const ch = String.fromCharCode(0x100 + k);
    if (!used.has(ch)) return ch;
  }
  return 'Z';
}

export function resolveChar(target: PaintTarget, letter: string): string {
  if (target === 'rock') return '#';
  if (target === 'corridor') return '.';
  if (target === 'path') return ',';
  return letter && isRoomChar(letter) ? letter[0] : 'A';
}

export function createBlankQuest(opts: { id?: string; order?: number; w?: number; h?: number } = {}): QuestDef {
  const id = opts.id ?? 'custom_quest';
  const order = opts.order ?? 0;
  // If user requested a custom size, generate a clean two-room layout
  const reqW = opts.w ?? 17;
  const reqH = opts.h ?? 11;
  if (reqW !== 17 || reqH !== 11) {
    const w = Math.max(11, Math.min(MAP_MAX, reqW));
    const h = Math.max(7, Math.min(MAP_MAX, reqH));
    const grid = Array.from({ length: h }, () => Array.from({ length: w }, () => '#'));
    const cy = Math.floor(h / 2);
    for (let y = Math.max(1, cy - 2); y <= Math.min(h - 2, cy + 2); y++) {
      for (let x = 1; x <= 4; x++) grid[y][x] = 'A';
      for (let x = w - 5; x <= w - 2; x++) grid[y][x] = 'B';
    }
    for (let x = 5; x <= w - 6; x++) grid[cy][x] = '.';
    const finalMap = grid.map((r) => r.join(''));
    const sy = Math.max(1, cy - 1);
    return {
      id,
      order,
      map: finalMap,
      themes: { A: 'hall', B: 'crypt' },
      biome: 'gate',
      start: [
        [2, sy],
        [3, sy],
        [2, sy + 1],
        [3, sy + 1],
      ],
      exit: [w - 3, cy],
      doors: [
        { x: 4, y: cy, d: 'E' },
        { x: w - 6, y: cy, d: 'E' },
      ],
      monsters: [{ type: 'goblin', x: w - 4, y: cy }],
      chests: [{ x: w - 3, y: Math.max(1, cy - 2), gold: 40, items: ['draught'] }],
      furniture: [{ type: 'brazier', x: 1, y: Math.max(1, cy - 2) }],
      traps: [],
      objective: { kind: 'escape' },
      wanderer: 'goblin',
      reward: 100,
    };
  }
  return {
    id,
    order,
    map: [
      '#################',
      '#AAAA#######BBBB#',
      '#AAAA.......BBBB#',
      '#AAAA#.....#BBBB#',
      '#AAAA#.....#BBBB#',
      '#AAAA#.....#BBBB#',
      '######CCCCC#BBBB#',
      '######CCCCC#BBBB#',
      '######CCCCC#BBBB#',
      '######CCCCC#BBBB#',
      '#################',
    ],
    themes: { A: 'hall', B: 'crypt', C: 'cell' },
    biome: 'gate',
    start: [
      [2, 2],
      [3, 2],
      [2, 3],
      [3, 3],
    ],
    exit: [14, 2],
    doors: [
      { x: 4, y: 2, d: 'E' },
      { x: 11, y: 2, d: 'E' },
      { x: 8, y: 5, d: 'S' },
    ],
    monsters: [
      { type: 'goblin', x: 8, y: 2 },
      { type: 'skeleton', x: 13, y: 7 },
    ],
    chests: [{ x: 14, y: 9, gold: 50, items: ['draught'] }],
    furniture: [
      { type: 'brazier', x: 1, y: 1 },
      { type: 'table', x: 7, y: 8, w: 2 },
      { type: 'brazier', x: 12, y: 1 },
    ],
    traps: [{ x: 8, y: 3, type: 'spear' }],
    objective: { kind: 'escape' },
    wanderer: 'goblin',
    reward: 100,
  };
}

export function createBlankChapter(id = 'custom_quest', order = 0): ScenarioChapter {
  return {
    quest: createBlankQuest({ id, order }),
    i18n: {
      title: { en: 'Untitled Vault', fr: 'Caveau sans titre' },
      brief: {
        en: 'Torchlight catches damp ash on the threshold. Ready your steel and step below.',
        fr: 'La lueur des torches éclaire la cendre humide sur le seuil. Prépare tes armes et descends.',
      },
      goal: {
        en: 'Reach the stair in the eastern crypt.',
        fr: 'Atteins l’escalier dans la crypte orientale.',
      },
      bosses: {},
      relics: {},
      messages: {},
    },
    notes: '',
  };
}

export function createBlankScenario(): ScenarioPack {
  const uid = `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    version: 1,
    id: uid,
    title: { en: 'New Scenario Pack', fr: 'Nouveau scénario' },
    author: '',
    description: {
      en: 'A custom dungeon adventure crafted for Ashen Vaults.',
      fr: 'Une aventure souterraine conçue pour Les Caveaux de Cendre.',
    },
    partyPreset: 'chapter',
    chapters: [createBlankChapter('vault_prologue', 0)],
    updatedAt: Date.now(),
  };
}

function withMapAndTheme(q: QuestDef, rows: string[], roomLetter?: string, theme?: Theme): QuestDef {
  let themes = q.themes;
  let roomShapes = q.roomShapes;
  if (roomLetter && isRoomChar(roomLetter)) {
    if (theme && themes[roomLetter] !== theme) {
      themes = { ...themes, [roomLetter]: theme };
    }
    if (roomShapes && !(roomLetter in roomShapes)) {
      roomShapes = { ...roomShapes, [roomLetter]: 'rect' };
    }
  }
  return { ...q, map: rows, themes, ...(roomShapes ? { roomShapes } : {}) };
}

export function paintTile(
  q: QuestDef,
  x: number,
  y: number,
  ch: string,
  brushSize: 1 | 2 | 3 = 1,
  theme?: Theme
): QuestDef {
  const { w, h } = mapSize(q);
  const startOff = -Math.floor((brushSize - 1) / 2);
  let rows: string[] | null = null;
  for (let dy = 0; dy < brushSize; dy++) {
    for (let dx = 0; dx < brushSize; dx++) {
      const tx = x + startOff + dx;
      const ty = y + startOff + dy;
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
      if (q.map[ty][tx] === ch) continue;
      if (!rows) rows = q.map.slice();
      const row = rows[ty];
      if (row[tx] === ch) continue;
      rows[ty] = row.slice(0, tx) + ch + row.slice(tx + 1);
    }
  }
  if (!rows) return q;
  return withMapAndTheme(q, rows, ch, theme);
}

export function paintRect(
  q: QuestDef,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  ch: string,
  theme?: Theme
): QuestDef {
  const { w, h } = mapSize(q);
  const minX = Math.max(0, Math.min(x0, x1));
  const maxX = Math.min(w - 1, Math.max(x0, x1));
  const minY = Math.max(0, Math.min(y0, y1));
  const maxY = Math.min(h - 1, Math.max(y0, y1));
  if (minX > maxX || minY > maxY) return q;
  const rows = q.map.slice();
  let changed = false;
  const seg = ch.repeat(maxX - minX + 1);
  for (let y = minY; y <= maxY; y++) {
    const next = rows[y].slice(0, minX) + seg + rows[y].slice(maxX + 1);
    if (next !== rows[y]) {
      rows[y] = next;
      changed = true;
    }
  }
  if (!changed) return q;
  return withMapAndTheme(q, rows, ch, theme);
}

export function stampRoomShape(
  q: QuestDef,
  cx: number,
  cy: number,
  shape: RoomShape,
  sw: number,
  sh: number,
  variant: number,
  letter: string,
  theme: Theme
): QuestDef {
  const { w, h } = mapSize(q);
  const ch = isRoomChar(letter) ? letter[0] : 'A';
  const mask = shapeMask(shape, sw, sh, variant);
  const ox = cx - Math.floor(sw / 2);
  const oy = cy - Math.floor(sh / 2);
  const rows = q.map.slice();
  let changed = false;
  for (let ly = 0; ly < sh; ly++) {
    const ty = oy + ly;
    if (ty < 0 || ty >= h) continue;
    let row = rows[ty];
    for (let lx = 0; lx < sw; lx++) {
      if (!mask[ly * sw + lx]) continue;
      const tx = ox + lx;
      if (tx < 0 || tx >= w) continue;
      if (row[tx] !== ch) {
        row = row.slice(0, tx) + ch + row.slice(tx + 1);
        changed = true;
      }
    }
    rows[ty] = row;
  }
  if (!changed) return q;
  const next = withMapAndTheme(q, rows, ch, theme);
  if (q.roomShapes) {
    return { ...next, roomShapes: { ...q.roomShapes, [ch]: shape } };
  }
  return next;
}

export function floodFillTile(q: QuestDef, sx: number, sy: number, ch: string, theme?: Theme): QuestDef {
  const { w, h } = mapSize(q);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return q;
  const target = q.map[sy][sx];
  if (target === ch) return q;
  const grid = q.map.map((r) => r.split(''));
  const stack: Array<[number, number]> = [[sx, sy]];
  const seen = new Uint8Array(w * h);
  seen[sy * w + sx] = 1;
  while (stack.length) {
    const [x, y] = stack.pop()!;
    grid[y][x] = ch;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const idx = ny * w + nx;
      if (seen[idx] || grid[ny][nx] !== target) continue;
      seen[idx] = 1;
      stack.push([nx, ny]);
    }
  }
  return withMapAndTheme(q, grid.map((r) => r.join('')), ch, theme);
}

export function pruneUnusedThemes(q: QuestDef): QuestDef {
  const used = new Set(usedRoomLetters(q));
  if (Object.keys({ ...q.themes, ...q.roomShapes }).every((k) => used.has(k))) return q;
  const themes: Record<string, Theme> = {};
  for (const [k, v] of Object.entries(q.themes)) {
    if (used.has(k)) themes[k] = v;
  }
  let roomShapes = q.roomShapes;
  if (roomShapes) {
    const nextShapes: NonNullable<QuestDef['roomShapes']> = {};
    for (const [k, v] of Object.entries(roomShapes)) {
      if (used.has(k)) nextShapes[k] = v;
    }
    roomShapes = nextShapes;
  }
  return { ...q, themes, ...(roomShapes ? { roomShapes } : {}) };
}

export function renameRoomLetter(q: QuestDef, from: string, to: string): QuestDef {
  if (!isRoomChar(from) || !isRoomChar(to) || from === to) return q;
  if (usedRoomLetters(q).includes(to)) return q;
  const rows = q.map.map((r) => r.replaceAll(from, to));
  const themes: Record<string, Theme> = {};
  for (const [k, v] of Object.entries(q.themes)) {
    themes[k === from ? to : k] = v;
  }
  let roomShapes = q.roomShapes;
  if (roomShapes && from in roomShapes) {
    const nextShapes = { ...roomShapes };
    nextShapes[to] = nextShapes[from];
    delete nextShapes[from];
    roomShapes = nextShapes;
  }
  return { ...q, map: rows, themes, ...(roomShapes ? { roomShapes } : {}) };
}

/** Tiles where nobody may start: something stands, hangs or lies there, or the ground is no plain floor. */
export function takenTiles(q: QuestDef): Set<string> {
  const at = (o: { x: number; y: number }): [number, number] => [o.x, o.y];
  return new Set(
    [
      ...q.start,
      ...(q.exit ? [q.exit] : []),
      ...[q.companion ?? [], q.monsters, q.chests, q.traders ?? [], q.folk ?? [], q.traps, q.props ?? [], q.keys ?? [], ...(q.triggers ?? []).map((t) => t.spawn)].flat().map(at),
      ...[...q.furniture, ...(q.terrain ?? [])].flatMap(furnitureTiles),
      ...(q.pieces ?? []).flatMap((p) => p.tiles ?? [at(p)]),
    ].map(([x, y]) => `${x},${y}`)
  );
}

/** Completes the four start tiles with free floor, the nearest to the first (or to `near`). */
export function fillStarts(q: QuestDef, near: [number, number] | undefined = q.start[0]): QuestDef {
  if (q.start.length >= 4) return q;
  const taken = takenTiles(q);
  const free: Array<[number, number]> = [];
  q.map.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (isFloorChar(row[x]) && !taken.has(`${x},${y}`)) free.push([x, y]);
  });
  const [cx, cy] = near ?? free.find(([x, y]) => isRoomChar(q.map[y][x])) ?? [0, 0];
  const far = ([x, y]: [number, number]) => Math.abs(x - cx) + Math.abs(y - cy);
  const more = free.sort((a, b) => far(a) - far(b)).slice(0, 4 - q.start.length);
  return more.length ? { ...q, start: [...q.start, ...more] } : q;
}

/** How many things a quest's lists hold, to say what a resize or a shift would lose. */
export const countObjects = (q: QuestDef): number =>
  [q.doors, q.monsters, q.chests, q.traders, q.folk, q.scenery, q.furniture, q.traps, q.props, q.keys, q.sidequests, ...(q.triggers ?? []).map((t) => t.spawn), ...(q.pieces ?? []).map((p) => p.tiles ?? [p])]
    .reduce((n, list) => n + (list?.length ?? 0), 0) + (q.exit ? 1 : 0) + (q.companion ? 1 : 0);

function shiftEntities(q: QuestDef, dx: number, dy: number, newW: number, newH: number): QuestDef {
  const inBounds = (x: number, y: number) => x >= 0 && y >= 0 && x < newW && y < newH;
  const doorKeep: number[] = [];
  const doors = q.doors.filter((d, i) => {
    const nx = d.x + dx;
    const ny = d.y + dy;
    const dir = DIR_OF[d.d];
    const ok = inBounds(nx, ny) && inBounds(nx + DX[dir], ny + DY[dir]);
    if (ok) doorKeep.push(i);
    return ok;
  });
  const doorRemap = new Map<string, string>();
  doorKeep.forEach((oldIdx, newIdx) => doorRemap.set(`d${oldIdx + 1}`, `d${newIdx + 1}`));
  const mappedDoors = doors.map((d) => ({ ...d, x: d.x + dx, y: d.y + dy }));

  const furnKeep: number[] = [];
  const furniture = q.furniture
    .map((f) => ({ ...f, x: f.x + dx, y: f.y + dy }))
    .filter((f, i) => {
      const ok = furnitureTiles(f).every(([tx, ty]) => inBounds(tx, ty));
      if (ok) furnKeep.push(i);
      return ok;
    });
  const furnRemap = new Map<string, string>();
  furnKeep.forEach((oldIdx, newIdx) => furnRemap.set(`f${oldIdx}`, `f${newIdx}`));

  const terrainMap = terrainMapFromQuest(q);
  const shiftedTerrain = new Map<string, ReturnType<typeof terrainMapFromQuest> extends Map<string, infer V> ? V : never>();
  for (const [k, v] of terrainMap) {
    const [sx, sy] = k.split(',').map(Number);
    const nx = sx + dx;
    const ny = sy + dy;
    if (inBounds(nx, ny)) shiftedTerrain.set(`${nx},${ny}`, v);
  }
  const terrain = compressTerrainRects(shiftedTerrain, newW, newH);

  const pieces = (q.pieces ?? []).flatMap((p) => {
    const tiles = (p.type === 'bridge' ? (p.tiles ?? [[p.x, p.y]]) : [[p.x, p.y]])
      .map(([tx, ty]): [number, number] => [tx + dx, ty + dy])
      .filter(([tx, ty]) => inBounds(tx, ty));
    if (!tiles.length) return [];
    const base = { ...p, x: tiles[0][0], y: tiles[0][1], ...(p.type === 'bridge' ? { tiles } : {}) };
    if (base.door) {
      const door = doorRemap.get(base.door);
      if (door) base.door = door;
      else delete base.door;
    }
    return [base];
  });

  const sidequests = q.sidequests
    ?.map((sq) => {
      const nx = sq.x + dx;
      const ny = sq.y + dy;
      if (!inBounds(nx, ny)) return null;
      const base = { ...sq, x: nx, y: ny };
      if (base.braziers) {
        const mapped = base.braziers.map((b) => furnRemap.get(b)).filter((v): v is string => Boolean(v));
        if (mapped.length) base.braziers = mapped;
        else delete base.braziers;
      }
      if (base.vault) {
        const nextVault = doorRemap.get(base.vault);
        if (nextVault) base.vault = nextVault;
        else delete base.vault;
      }
      return base;
    })
    .filter((sq): sq is NonNullable<typeof sq> => sq !== null);

  /** The entries still on the map, moved; an optional list left empty goes. */
  const moved = <T extends { x: number; y: number }>(list: T[]): T[] => list.map((o) => ({ ...o, x: o.x + dx, y: o.y + dy })).filter((o) => inBounds(o.x, o.y));
  const orNone = <T>(list: T[] | undefined): T[] | undefined => (list?.length ? list : undefined);

  const shifted: QuestDef = {
    ...q,
    start: q.start.map(([x, y]): [number, number] => [x + dx, y + dy]).filter(([x, y]) => inBounds(x, y)),
    exit: q.exit && inBounds(q.exit[0] + dx, q.exit[1] + dy) ? [q.exit[0] + dx, q.exit[1] + dy] : undefined,
    companion: q.companion && moved([q.companion])[0],
    doors: mappedDoors,
    monsters: moved(q.monsters),
    chests: moved(q.chests),
    traders: orNone(moved(q.traders ?? [])),
    folk: orNone(moved(q.folk ?? [])),
    // a house cut in two would stand off the map
    scenery: orNone((q.scenery ?? []).map((s) => ({ ...s, x: s.x + dx, y: s.y + dy })).filter((s) => furnitureTiles(s).every(([x, y]) => inBounds(x, y)))),
    furniture,
    traps: moved(q.traps),
    props: orNone(moved(q.props ?? [])),
    terrain: orNone(terrain),
    pieces: orNone(pieces),
    keys: orNone(moved(q.keys ?? [])),
    triggers: q.triggers?.map((tr) => ({ ...tr, spawn: moved(tr.spawn) })),
    sidequests: orNone(sidequests),
  };
  // a hero whose start was cut off gets another, by the others or where the start used to be
  if (shifted.start.length < q.start.length) {
    const [x, y] = shifted.start[0] ?? [q.start[0][0] + dx, q.start[0][1] + dy];
    return pruneUnusedThemes(fillStarts(shifted, [x, y]));
  }
  return pruneUnusedThemes(shifted);
}

export function resizeMap(
  q: QuestDef,
  newW: number,
  newH: number,
  opts: ResizeAnchorOpt = { anchor: 'nw' }
): QuestDef {
  const { w, h } = mapSize(q);
  const tw = Math.max(8, Math.min(MAP_MAX, Math.round(newW)));
  const th = Math.max(6, Math.min(MAP_MAX, Math.round(newH)));
  if (tw === w && th === h) return q;

  const dx = opts.anchor === 'nw' ? 0 : opts.anchor === 'se' ? tw - w : Math.floor((tw - w) / 2);
  const dy = opts.anchor === 'nw' ? 0 : opts.anchor === 'se' ? th - h : Math.floor((th - h) / 2);

  const grid = Array.from({ length: th }, () => Array.from({ length: tw }, () => '#'));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < tw && ny < th) {
        grid[ny][nx] = q.map[y][x] ?? '#';
      }
    }
  }
  const withRows = { ...q, map: grid.map((r) => r.join('')) };
  return shiftEntities(withRows, dx, dy, tw, th);
}

export function autoCropMap(q: QuestDef, pad = 1): QuestDef {
  const { w, h } = mapSize(q);
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  const built = new Set((q.scenery ?? []).flatMap(furnitureTiles).map(([x, y]) => `${x},${y}`));
  for (let y = 0; y < h; y++) {
    const row = q.map[y];
    for (let x = 0; x < row.length; x++) {
      if (isFloorChar(row[x]) || built.has(`${x},${y}`)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return q;
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(w - 1, maxX + pad);
  const y1 = Math.min(h - 1, maxY + pad);
  const newW = x1 - x0 + 1;
  const newH = y1 - y0 + 1;
  if (newW === w && newH === h) return q;
  const rows = q.map.slice(y0, y1 + 1).map((r) => r.slice(x0, x1 + 1).padEnd(newW, '#'));
  return shiftEntities({ ...q, map: rows }, -x0, -y0, newW, newH);
}

export function shiftMap(q: QuestDef, dx: number, dy: number): QuestDef {
  const { w, h } = mapSize(q);
  if (dx === 0 && dy === 0) return q;
  const grid = Array.from({ length: h }, () => Array.from({ length: w }, () => '#'));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) {
        grid[ny][nx] = q.map[y][x] ?? '#';
      }
    }
  }
  return shiftEntities({ ...q, map: grid.map((r) => r.join('')) }, dx, dy, w, h);
}

export function ensureUniqueId(base: string, existing: Iterable<string>): string {
  const set = new Set(existing);
  const clean = base.trim().replace(/[^a-zA-Z0-9_-]/g, '_') || 'item';
  if (!set.has(clean)) return clean;
  let i = 2;
  while (set.has(`${clean}_${i}`)) i++;
  return `${clean}_${i}`;
}
