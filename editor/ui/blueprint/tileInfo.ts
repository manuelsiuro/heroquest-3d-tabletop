// What the status line says of the tile under the pointer.

import type { FolkId } from '../../../src/content/world/folk';
import { furnitureTiles } from '../../../src/engine/board';
import type { Cast } from '../../../src/engine/casting';
import type { QuestDef } from '../../../src/engine/types';
import { castAt } from '../../core/cast';
import { FIND_CATALOG, FURNITURE_CATALOG, MONSTER_CATALOG, SCENERY_CATALOG, TRADER_CATALOG } from '../../core/catalog';
import { lookName } from '../../core/looks';
import { isFloorChar, isOpenChar } from '../../core/grid';
import { isOpenAir } from '../../runtime/previewCatalog';

/** Who stands or what lies on a tile (in the cast shown, if any). */
function nameAt(q: QuestDef, cast: Cast | null, who: (folk: FolkId) => string, x: number, y: number): string | null {
  const here = (o: { x: number; y: number }) => o.x === x && o.y === y;
  const m = q.monsters.find(here);
  if (m) {
    const drawn = cast ? castAt(cast, m) : m;
    return drawn ? MONSTER_CATALOG[drawn.type].label : 'empty in this game';
  }
  const trader = q.traders?.find(here);
  if (trader) return TRADER_CATALOG[trader.trader].label;
  const villager = q.folk?.find(here);
  if (villager) return who(villager.id);
  const f = q.furniture.find((o) => furnitureTiles(o).some(([fx, fy]) => fx === x && fy === y));
  if (f) return lookName(f.look) ?? FURNITURE_CATALOG[f.type].label;
  const plot = q.scenery?.find((s) => furnitureTiles(s).some(([sx, sy]) => sx === x && sy === y));
  if (plot) return SCENERY_CATALOG[plot.kind].label;
  const chest = (cast?.chests ?? q.chests).find(here);
  if (chest) return ['Chest', ...(chest.finds ?? []).map((id) => FIND_CATALOG[id].label)].join(', ');
  return (q.decor ?? []).filter(here).map((o) => lookName(o.look) ?? o.look).join(', ') || null;
}

function groundAt(q: QuestDef, x: number, y: number): string {
  const ch = q.map[y]?.[x] ?? '#';
  if (!isFloorChar(ch)) return 'Rock';
  if (!isOpenChar(ch)) return `Room ${ch} (${q.themes[ch] ?? 'hall'})`;
  return ch === ',' ? 'Path' : isOpenAir(q.biome) ? 'Open ground' : 'Corridor';
}

export function tileInfo(q: QuestDef, cast: Cast | null, who: (folk: FolkId) => string, [x, y]: readonly [number, number]): string {
  const name = nameAt(q, cast, who, x, y);
  return `(${x}, ${y}) · ${groundAt(q, x, y)}${name ? ` · ${name}` : ''}`;
}
