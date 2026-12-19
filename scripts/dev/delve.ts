// Prints delve floors as maps with timing and validation, and checks many seeds.
// Usage: npx tsx scripts/dev/delve.ts [size=long] [floors=3] [seeds=1] [--map]
import { generateFloor } from '../../src/content/delve/generate';
import { DELVE_SIZE_IDS, type DelveSize } from '../../src/content/delve/spec';
import { buildBoard } from '../../src/engine/board';
import { validateQuest } from '../../src/engine/validate';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const size = (args[0] ?? 'long') as DelveSize;
if (!DELVE_SIZE_IDS.includes(size)) throw new Error(`size: ${DELVE_SIZE_IDS.join(', ')}`);
const floors = Number(args[1] ?? 3);
const seeds = Number(args[2] ?? 1);
const showMap = process.argv.includes('--map');
let bad = 0;
for (let seed = 1; seed <= seeds; seed++) {
  for (let floor = 0; floor < floors; floor++) {
    const t0 = performance.now();
    let q;
    try {
      q = generateFloor({ size, floors, floor, seed }, validateQuest);
    } catch (e) {
      bad++;
      console.log(String(e));
      continue;
    }
    const ms = performance.now() - t0;
    const b = buildBoard(q);
    let floorTiles = 0;
    for (let i = 0; i < b.w * b.h; i++) if (b.region[i] >= 0) floorTiles++;
    console.log(
      `${q.id} ${q.biome.padEnd(8)} ${b.w}x${b.h} floor ${floorTiles} rooms ${b.letters.length - 1} doors ${q.doors.length} monsters ${q.monsters.length} chests ${q.chests.length} furniture ${q.furniture.length} traps ${q.traps.length} ${ms.toFixed(0)}ms`,
    );
    if (showMap) {
      const grid: string[][] = q.map.map((row) => row.split('').map((c) => (c === '#' ? '█' : c === '.' ? '·' : ' ')));
      for (const f of q.furniture) grid[f.y][f.x] = '▒';
      for (const c of q.chests) grid[c.y][c.x] = '¢';
      for (const m of q.monsters) grid[m.y][m.x] = m.boss ? '!' : 'm';
      for (const t of q.traps) grid[t.y][t.x] = '^';
      q.start.forEach(([x, y], i) => (grid[y][x] = String(i + 1)));
      if (q.exit) grid[q.exit[1]][q.exit[0]] = '>';
      console.log(grid.map((r) => r.join('')).join('\n'));
    }
  }
}
if (bad) {
  console.log(`${bad} floors failed`);
  process.exitCode = 1;
}
