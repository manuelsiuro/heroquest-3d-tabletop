// Pure builders for disambiguating adjacent doors, bashable doors, and interactables/traps.
import {
  adjacentDoors,
  bashTargets,
  boardOfState,
  disarmable,
  interactTargets,
  type InteractKind,
} from '../../../engine/queries';
import { DX, DY, type Action, type DoorState, type GameState, type HeroState } from '../../../engine/types';
import { t } from '../../../i18n';

export interface DisambigOption {
  id: string;
  label: string;
  dir: string;
  tile: number;
  action: Action;
}

function compassDir(hx: number, hy: number, tx: number, ty: number): string {
  const dx = tx - hx;
  const dy = ty - hy;
  if (dx === 0 && dy === 0) return t('hud.dir.here');
  if (Math.abs(dy) >= Math.abs(dx)) return dy < 0 ? t('hud.dir.N') : t('hud.dir.S');
  return dx > 0 ? t('hud.dir.E') : t('hud.dir.W');
}

function doorTile(d: DoorState, h: HeroState, w: number): { x: number; y: number; tile: number } {
  const ox = d.x + DX[d.d];
  const oy = d.y + DY[d.d];
  // Point toward the side of the door the hero is NOT standing on
  const x = d.x === h.x && d.y === h.y ? ox : d.x;
  const y = d.x === h.x && d.y === h.y ? oy : d.y;
  return { x, y, tile: y * w + x };
}

function interactLabel(kind: InteractKind, id: string): string {
  switch (kind) {
    case 'fallen':
      return t('hud.helpUp', { hero: t(`hero.${id}.name`) });
    case 'chest':
      return t('hud.obj.chest');
    case 'altar':
      return t('hud.obj.altar');
    case 'shrine':
      return t('hud.obj.shrine');
    case 'brazier':
      return t('hud.obj.brazier');
    case 'companion':
      return t('hud.obj.companion');
    default:
      return t(`piece.${kind}`);
  }
}

export function doorChoices(s: GameState, h: HeroState): DisambigOption[] {
  const w = boardOfState(s).w;
  return adjacentDoors(s, h)
    .map((id) => s.doors.find((d) => d.id === id))
    .filter((d): d is DoorState => Boolean(d))
    .map((d) => {
      const p = doorTile(d, h, w);
      const dir = compassDir(h.x, h.y, p.x, p.y);
      const detail = d.lock ? ` (${t(`key.${d.lock}`)})` : '';
      return {
        id: d.id,
        label: `${t('hud.doorLabel')}${detail}`,
        dir,
        tile: p.tile,
        action: { a: 'door', id: d.id },
      };
    });
}

export function bashChoices(s: GameState, h: HeroState): DisambigOption[] {
  const w = boardOfState(s).w;
  return bashTargets(s, h)
    .map((id) => s.doors.find((d) => d.id === id))
    .filter((d): d is DoorState => Boolean(d))
    .map((d) => {
      const p = doorTile(d, h, w);
      const dir = compassDir(h.x, h.y, p.x, p.y);
      const left = d.toughness ?? 2;
      return {
        id: d.id,
        label: `${t('hud.doorLabel')} (${left})`,
        dir,
        tile: p.tile,
        action: { a: 'bash', id: d.id },
      };
    });
}

export function useChoices(s: GameState, h: HeroState): DisambigOption[] {
  const w = boardOfState(s).w;
  const out: DisambigOption[] = [];
  for (const tgt of interactTargets(s, h)) {
    const tile = tgt.tiles[0];
    const tx = tile % w;
    const ty = (tile - tx) / w;
    out.push({
      id: tgt.id,
      label: interactLabel(tgt.kind, tgt.id),
      dir: compassDir(h.x, h.y, tx, ty),
      tile,
      action: { a: 'interact', id: tgt.id },
    });
  }
  for (const tid of disarmable(s, h)) {
    const tr = s.traps.find((x) => x.id === tid);
    if (!tr) continue;
    const tile = tr.y * w + tr.x;
    out.push({
      id: tr.id,
      label: t('hud.trapLabel', { type: t(`trap.${tr.type}`) }),
      dir: compassDir(h.x, h.y, tr.x, tr.y),
      tile,
      action: { a: 'disarm', trap: tr.id },
    });
  }
  return out;
}
