// The eyedropper: the tool, and its settings, that would make what stands on a tile.

import type { QuestDef } from '../../src/engine/types';
import { FOLK_CATALOG, MONSTER_CATALOG, SCENERY_CATALOG, TRADER_CATALOG } from './catalog';
import { isRoomChar } from './grid';
import { lookName } from './looks';
import { entitiesAtTile } from './ops';
import { terrainMapFromQuest } from './terrain';
import type { Selection, ToolId, ToolOptions } from './types';

interface Sample {
  tool: ToolId;
  opts: Partial<ToolOptions>;
  label: string;
}

function sampleObject(q: QuestDef, hit: Selection): Sample | null {
  switch (hit.kind) {
    case 'monster': {
      const m = q.monsters[hit.index];
      return { tool: 'monster', opts: { monsterType: m.type, monsterBoss: Boolean(m.boss), monsterFixed: Boolean(m.fixed), monsterKey: m.key, monsterBand: m.band ?? '' }, label: MONSTER_CATALOG[m.type].label };
    }
    case 'furniture': {
      const f = q.furniture[hit.index];
      if (f.look && f.type === 'fixture') return { tool: 'decor', opts: { look: f.look, lookRot: f.rot ?? 0 }, label: lookName(f.look) ?? f.look };
      return { tool: 'furniture', opts: { furnitureType: f.type, furnitureW: f.w ?? 1, furnitureH: f.h ?? 1, furnitureRot: f.rot ?? 0, furnitureLook: f.look ?? '' }, label: f.type };
    }
    case 'decor': {
      const { look, rot } = q.decor![hit.index];
      return { tool: 'decor', opts: { look, lookRot: rot ?? 0 }, label: lookName(look) ?? look };
    }
    case 'chest': {
      const c = q.chests[hit.index];
      return { tool: 'chest', opts: { chestGold: c.gold, chestKind: c.kind, chestBounty: Boolean(c.bounty) }, label: `chest (${c.gold}g)` };
    }
    case 'trader': {
      const { trader } = q.traders![hit.index];
      return { tool: 'trader', opts: { traderType: trader }, label: TRADER_CATALOG[trader].label };
    }
    case 'folk': {
      const { id } = q.folk![hit.index];
      return { tool: 'folk', opts: { folkId: id }, label: FOLK_CATALOG[id].label };
    }
    case 'scenery': {
      const s = q.scenery![hit.index];
      return { tool: 'scenery', opts: { sceneryKind: s.kind, sceneryW: s.w ?? 1, sceneryH: s.h ?? 1, sceneryFace: s.face ?? 'S' }, label: SCENERY_CATALOG[s.kind].label };
    }
    case 'trap': {
      const { type, look } = q.traps[hit.index];
      return { tool: 'trap', opts: { trapType: type, trapLook: look ?? '' }, label: `${type} trap` };
    }
    case 'prop': {
      const { type } = q.props![hit.index];
      return { tool: 'prop', opts: { propType: type }, label: type };
    }
    case 'piece': {
      const p = q.pieces![hit.index];
      return { tool: 'piece', opts: { pieceType: p.type, pieceDoor: p.door ?? '', pieceHidden: Boolean(p.hidden) }, label: p.type };
    }
    case 'key': {
      const { key } = q.keys![hit.index];
      return { tool: 'key', opts: { keyColor: key }, label: `${key} key` };
    }
    case 'exit':
      return { tool: 'exit', opts: {}, label: 'Exit Stair' };
    case 'companion':
      return { tool: 'companion', opts: {}, label: 'Companion' };
    case 'start':
      return { tool: 'start', opts: { startIndex: Math.min(3, hit.index) as 0 | 1 | 2 | 3 }, label: `Start #${hit.index + 1}` };
    default:
      return null;
  }
}

export function sampleTile(q: QuestDef, x: number, y: number): Sample {
  const hit = entitiesAtTile(q, x, y)[0];
  const object = hit && sampleObject(q, hit);
  if (object) return object;
  const terrain = terrainMapFromQuest(q).get(`${x},${y}`);
  if (terrain) return { tool: 'terrain', opts: { terrainType: terrain }, label: `${terrain} terrain` };
  const ch = q.map[y]?.[x] ?? '#';
  const opts: Partial<ToolOptions> = isRoomChar(ch) ? { paintTarget: 'room', roomLetter: ch, roomTheme: q.themes[ch] ?? 'hall' } : { paintTarget: ch === '.' ? 'corridor' : ch === ',' ? 'path' : 'rock' };
  return { tool: 'paint', opts, label: `tile "${ch}"` };
}
