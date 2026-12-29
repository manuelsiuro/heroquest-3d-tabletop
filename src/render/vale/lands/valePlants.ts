// What grows and lies on Harrow Vale's map: where its trees, bushes, rocks and reeds stand (../woods.ts draws them).

import { PLACES } from '../../../content/world/places';
import { REGIONS } from '../../../content/world/regions';
import { rng, smoothstep, vnoise } from '../../../lib/math';
import { boulder, PLAIN_TREES, TREES, tuft, type TreeKind } from '../../models/nature';
import type { Quality } from '../../types';
import { SMALL } from '../build';
import type { Land } from '../land';
import { fromAbove, type Plant, type Spot } from '../woods';
import { cityAt, inField, woodAt } from './valeLand';
import { wildYard } from './valeThings';

const SHEET = REGIONS.vale.sheet;
const TREE_STEP: Record<Quality, number> = { high: 1, medium: 1.3, low: 1.75 };

/** `builtUp`: where the dead city's houses stand. */
export function growVale(land: Land, quality: Quality, builtUp: (x: number, y: number) => boolean): Plant[] {
  const r = rng(1207);
  const { trees, bushes } = growTrees(land, TREE_STEP[quality], builtUp, r);
  const plants = (Object.keys(trees) as TreeKind[]).map((kind): Plant => ({ near: fromAbove(TREES[kind](7)), far: fromAbove(PLAIN_TREES[kind](7)), spots: trees[kind] }));
  const rock = () => fromAbove(boulder(5, '#85827c', '#55524d'), -0.2);
  plants.push({ near: rock(), far: rock(), spots: strewRocks(land, r) });
  // reeds and rough grass: along the water, in the weeds
  if (quality !== 'low') plants.push({ near: tuft(4, '#a9a55a', '#4f5f30').scale(0.62, 0.8, 0.62), spots: [...bushes, ...growReeds(land, r)] });
  return plants;
}

/** The woods, lone trees in the meadows, and what grows wild in the dead city's yards. */
function growTrees(land: Land, step: number, builtUp: (x: number, y: number) => boolean, r: () => number): { trees: Record<TreeKind, Spot[]>; bushes: Spot[] } {
  const trees: Record<TreeKind, Spot[]> = { spruce: [], oak: [], birch: [], bare: [] };
  const bushes: Spot[] = [];
  for (let y = 0.6; y < SHEET.h - 0.4; y += step)
    for (let x = 0.6; x < SHEET.w - 0.4; x += step) {
      const [px, py] = [Math.min(SHEET.w - 0.5, x + r() * step * 0.9), Math.min(SHEET.h - 0.5, y + r() * step * 0.9)];
      const pick = r();
      const [size, turn, tone] = [0.8 + r() * 0.5, r() * 6.3, 0.85 + r() * 0.3];
      const chance = r();
      if (cityAt(px, py) > 0.45) {
        // green comes back to the city's yards, and its burnt trees still stand
        const wild = wildYard(land, px, py);
        if (builtUp(px, py)) continue;
        if (chance < wild * 0.5) trees[pick < 0.6 ? 'oak' : 'birch'].push({ x: px, y: py, s: SMALL * size * 0.72, turn, tone: tone * 0.85 });
        else if (chance < wild * 0.95) bushes.push({ x: px, y: py, s: 0.35 + size * 0.35, turn, tone });
        else if (chance > 0.965 && land.road(px, py) > 1 && land.place(px, py) > 3) trees.bare.push({ x: px, y: py, s: SMALL * size * 0.95, turn, tone: tone * 0.7 });
        continue;
      }
      // a lone tree stands in the meadows here and there
      const lone = pick < 0.012 && land.road(px, py) > 1 && land.place(px, py) > 3.5 && land.river(px, py) > 1 && land.mountain(px, py) < 0.4 && !inField(px, py);
      if (!lone && chance > woodAt(land, px, py) * 0.85) continue;
      const cold = smoothstep(0.02, 0.2, land.mountain(px, py)) + smoothstep(30, 12, py) * smoothstep(48, 30, px) * 0.9;
      const kind: TreeKind = pick * 50 % 1 < cold ? 'spruce' : pick * 90 % 1 < 0.05 ? 'bare' : pick * 70 % 1 < 0.22 ? 'birch' : 'oak';
      trees[kind].push({ x: px, y: py, s: SMALL * size * (step > 1 ? 1.12 : 1), turn, tone });
    }
  // the gallows oak, older and wider than any
  const { x, y } = PLACES.oak;
  trees.oak.push({ x: x - 0.4, y: y - 1.5, s: SMALL * 3.2, turn: 1, tone: 0.92 });
  return { trees, bushes };
}

function strewRocks(land: Land, r: () => number): Spot[] {
  const rocks: Spot[] = [];
  for (let n = 0; n < 620; n++) {
    const [px, py] = [r() * SHEET.w, r() * SHEET.h];
    if (r() > smoothstep(0.12, 0.5, land.mountain(px, py)) + 0.04 || land.road(px, py) < 0.8 || land.place(px, py) < 2 || cityAt(px, py) > 0.5 || land.cleft(px, py) < 1.2) continue;
    rocks.push({ x: px, y: py, s: 0.12 + r() ** 2 * 0.36, turn: r() * 6, tone: 0.75 + r() * 0.35 });
  }
  return rocks;
}

function growReeds(land: Land, r: () => number): Spot[] {
  const reeds: Spot[] = [];
  for (let n = 0; n < 9000; n++) {
    const [px, py] = [r() * SHEET.w, r() * SHEET.h];
    const d = land.river(px, py);
    if (d < 0.35 || d > 1.05 || land.mountain(px, py) > 0.25 || land.road(px, py) < 0.7 || vnoise(px * 0.5, py * 0.5, 71) < 0.45) continue;
    reeds.push({ x: px, y: py, s: 0.4 + r() * 0.45, turn: r() * 6, tone: 0.9 + r() * 0.3 });
  }
  return reeds;
}
