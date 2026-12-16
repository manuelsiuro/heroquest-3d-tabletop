// Prints quest maps with their contents overlaid, and any validation problems.
// Usage: npx tsx scripts/showquest.ts [questId]
import { QUESTS } from '../src/content/quests';
import { buildBoard, DIR_OF, furnitureTiles } from '../src/engine/board';
import { validateQuest } from '../src/engine/validate';

const MON: Record<string, string> = {
  goblin: 'g', orc: 'o', skeleton: 's', ghoul: 'u', hound: 'h', cultist: 'c', revenant: 'R', sentinel: 'S', hollow_king: 'K',
};

for (const q of QUESTS) {
  if (process.argv[2] && q.id !== process.argv[2]) continue;
  const b = buildBoard(q);
  const grid = q.map.map((r) => r.split('').map((c) => (c === '#' ? '█' : c === '.' ? '·' : c.toLowerCase() === c ? c : ' ')));
  // show room tiles as dim letter only at room's first tile
  for (let r = 1; r < b.letters.length; r++) {
    for (const i of b.roomTiles[r]) grid[Math.floor(i / b.w)][i % b.w] = ' ';
    const i = b.roomTiles[r][0];
    grid[Math.floor(i / b.w)][i % b.w] = b.letters[r];
  }
  for (const f of q.furniture) for (const [x, y] of furnitureTiles(f)) grid[y][x] = '▒';
  for (const t of q.traps) grid[t.y][t.x] = '^';
  for (const c of q.chests) grid[c.y][c.x] = c.relic ? '$' : '¢';
  for (const p of q.props ?? []) grid[p.y][p.x] = 'Ω';
  for (const m of q.monsters) grid[m.y][m.x] = m.boss ? '!' : MON[m.type];
  q.start.forEach(([x, y], i) => (grid[y][x] = String(i + 1)));
  if (q.exit) grid[q.exit[1]][q.exit[0]] = '>';
  if (q.companion) grid[q.companion.y][q.companion.x] = '@';
  // doors drawn on the tile on their 'from' side as an arrow
  const arrow = ['↑', '→', '↓', '←'];
  const doorMarks: string[] = [];
  q.doors.forEach((d, i) => doorMarks.push(`${i + 1}:${d.x},${d.y}${arrow[DIR_OF[d.d]]}${d.secret ? 's' : ''}`));
  console.log(`\n== ${q.id} (${b.w}x${b.h})`);
  console.log('   ' + Array.from({ length: b.w }, (_, x) => x % 10).join(''));
  grid.forEach((row, y) => console.log(String(y).padStart(2) + ' ' + row.join('')));
  console.log('doors ' + doorMarks.join('  '));
  const errs = validateQuest(q);
  console.log(errs.length ? 'PROBLEMS:\n  ' + errs.join('\n  ') : 'valid');
}
