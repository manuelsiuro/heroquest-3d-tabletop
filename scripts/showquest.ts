// Prints quest maps with their contents overlaid, and any validation problems.
// Usage: npx tsx scripts/showquest.ts [what] [past]
// what: `all` (every chapter of every land); a land (`coast`): its chapters, villages and side quests; or one quest: a chapter
//   (`lampfall`), a place's board (`coast.sealskin`, `coast.sealskin@5+`), an ambush (`wild.shore@3.7`), a delve floor (`delve-shapes-1-0-1`).
// past: what the company did before, as `none`, `good` or `other` (PASTS in content/world/echoes.ts, Harrow Vale's), or facts with commas between them.
import { CHAPTERS, questById } from '../src/content/quests';
import { PASTS } from '../src/content/world/echoes';
import { WORLD_QUESTS } from '../src/content/world/quests';
import { REGION_LIST } from '../src/content/world/regions';
import { echoed, echoIds } from '../src/engine/echoes';
import { buildBoard, DIR_OF, furnitureTiles, pieceTiles } from '../src/engine/board';
import type { MonsterType, PieceType, Terrain } from '../src/engine/types';
import { TOOL_TYPES, type QuestDef, type ToolType } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';

const MON: Partial<Record<MonsterType, string>> = {
  goblin: 'g', orc: 'o', skeleton: 's', ghoul: 'u', hound: 'h', cultist: 'c', revenant: 'R', sentinel: 'S', hollow_king: 'K',
  // the later kinds (a catalogue creature: m)
  weaver: 'w', wraith: 'W', hulk: 'H', goblin_hexer: 'x', orc_crusher: 'O', bone_archer: 'a', bone_knight: 'k', hound_alpha: 'A',
};
const GROUND: Record<Terrain, string> = { water: '~', rubble: ':', chasm: '_', embers: '*', dark: '░', bridge: '=', mud: '≈', ice: '◇', brambles: '×', web: '※', bones: '÷', acid: '°', grass: '"', oil: '•' };
/** The tools: a circled letter each, in their order. */
const toolGlyphs = Object.fromEntries(TOOL_TYPES.map((k, i) => [k, String.fromCodePoint(0x24d0 + i)])) as Record<ToolType, string>;
const PIECE: Record<PieceType, string> = { barrel: 'b', chandelier: '¤', lever: '/', statue: '&', bridge: '=', runestone: 'ᚱ', sconce: 'ı', ...toolGlyphs };

const [what = 'all', told = 'none'] = process.argv.slice(2);
const past = told in PASTS ? PASTS[told as keyof typeof PASTS] : told.split(',');

function asked(): readonly QuestDef[] {
  if (what === 'all') return [...CHAPTERS.values()];
  const land = REGION_LIST.find((r) => r.id === what);
  if (land) return [...land.chapters, ...land.quests];
  return [WORLD_QUESTS.get(what) ?? questById(what)];
}

for (const written of asked()) {
  const q = echoed(written, echoIds(written.id, past));
  const b = buildBoard(q);
  const grid = q.map.map((r) => r.split('').map((c) => (c === '#' ? '█' : c === '.' ? '·' : c.toLowerCase() === c ? c : ' ')));
  // show room tiles as dim letter only at room's first tile
  for (let r = 1; r < b.letters.length; r++) {
    for (const i of b.roomTiles[r]) grid[Math.floor(i / b.w)][i % b.w] = ' ';
    const i = b.roomTiles[r][0];
    grid[Math.floor(i / b.w)][i % b.w] = b.letters[r];
  }
  for (const t of q.terrain ?? []) for (const [x, y] of furnitureTiles(t)) grid[y][x] = GROUND[t.type];
  for (const p of q.pieces ?? []) for (const [x, y] of pieceTiles(p)) grid[y][x] = PIECE[p.type];
  for (const s of q.scenery ?? []) for (const [x, y] of furnitureTiles(s)) grid[y][x] = '▓';
  for (const f of q.furniture) for (const [x, y] of furnitureTiles(f)) grid[y][x] = '▒';
  for (const t of q.traps) grid[t.y][t.x] = '^';
  for (const c of q.chests) grid[c.y][c.x] = c.relic ? '$' : '¢';
  for (const p of q.props ?? []) grid[p.y][p.x] = 'Ω';
  for (const m of q.monsters) grid[m.y][m.x] = m.boss ? '!' : (MON[m.type] ?? 'm');
  q.start.forEach(([x, y], i) => (grid[y][x] = String(i + 1)));
  for (const k of q.keys ?? []) grid[k.y][k.x] = '?';
  for (const t of q.traders ?? []) grid[t.y][t.x] = 'T';
  for (const f of q.folk ?? []) grid[f.y][f.x] = '☺';
  if (q.exit) grid[q.exit[1]][q.exit[0]] = '>';
  if (q.companion) grid[q.companion.y][q.companion.x] = '@';
  // doors drawn on the tile on their 'from' side as an arrow
  const arrow = ['↑', '→', '↓', '←'];
  const doorMarks: string[] = [];
  q.doors.forEach((d, i) => doorMarks.push(`${i + 1}:${d.x},${d.y}${arrow[DIR_OF[d.d]]}${d.secret ? 's' : ''}${d.portcullis ? 'p' : ''}`));
  console.log(`\n== ${q.id} (${b.w}x${b.h}) order ${q.order}, ${q.biome}, objective ${JSON.stringify(q.objective)}, reward ${q.reward}`);
  console.log('   ' + Array.from({ length: b.w }, (_, x) => x % 10).join(''));
  grid.forEach((row, y) => console.log(String(y).padStart(2) + ' ' + row.join('')));
  console.log('doors ' + doorMarks.join('  '));
  for (const tr of q.triggers ?? []) {
    const w = tr.when;
    const when = w.kind === 'every' ? `every ${w.n} rounds from ${w.from ?? w.n}` : w.kind === 'round' ? `round ${w.n}` : `${w.count} sealed`;
    const what = [tr.spawn.length ? `spawns ${tr.spawn.map((sp) => sp.type).join(', ')}` : '', tr.flood ? `floods ${tr.flood.spread} (chill ${tr.flood.chill ?? 0})` : '']
      .filter(Boolean)
      .join('; ');
    console.log(`trigger ${tr.id}: ${when}: ${what}`);
  }
  if (q.roomShapes) console.log('shapes ' + Object.entries(q.roomShapes).map(([ch, sh]) => `${ch} ${sh}`).join(', '));
  console.log(`${q.monsters.length} monsters, ${q.chests.length} chests, wanderer ${q.wanderer}, habitats ${q.habitats?.join(', ') ?? 'none'}, traders ${q.traders?.map((t) => t.trader).join(', ') ?? 'none'}`);
  if (q.folk) console.log(`villagers ${q.folk.map((f) => `${f.id} ${f.x},${f.y}`).join('; ')}`);
  if (q.scenery) console.log(`scenery ${q.scenery.map((s) => `${s.kind} ${s.x},${s.y}`).join('; ')}`);
  // the legend comes from the glyph tables, so a new monster, terrain or piece shows up in it
  const legend = (t: Record<string, string>) => Object.entries(t).map(([id, g]) => `${g} ${id}`).join('  ');
  console.log('key: ▒ furniture  ^ trap  ¢ chest  $ relic  Ω altar  ! boss  > exit  @ companion  ? key  T trader  ☺ villager  ▓ scenery  m a catalogue creature');
  console.log(`     ${legend(MON)}`);
  console.log(`     ${legend(GROUND)}  ${legend(PIECE)}`);
  const errs = validateQuest(q);
  console.log(errs.length ? 'PROBLEMS:\n  ' + errs.join('\n  ') : 'valid');
}
