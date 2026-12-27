// Where a played game took place: the tiles the heroes walked, lost Body and fell on, told from its events alone.

import type { GameEvent, GameState, HeroClass, MonsterType } from '../../src/engine/types';

/** Tile (y * w + x) to how much of it. */
export type TileCounts = Record<number, number>;

export interface Trace {
  walk: TileCounts;
  body: TileCounts;
  falls: TileCounts;
  /** Body lost to each kind of foe's own blows. */
  foes: Partial<Record<MonsterType, number>>;
}

export const noTrace = (): Trace => ({ walk: {}, body: {}, falls: {}, foes: {} });

const bump = <K extends PropertyKey>(into: Partial<Record<K, number>>, k: K, n: number) => {
  into[k] = (into[k] ?? 0) + n;
};

export function addTrace(into: Trace, more: Trace) {
  for (const key of ['walk', 'body', 'falls'] as const) for (const [i, n] of Object.entries(more[key])) bump(into[key], Number(i), n);
  for (const [k, n] of Object.entries(more.foes)) bump(into.foes, k as MonsterType, n);
}

/** Follows the heroes through `events`, from `start` (a game just made) on a map `w` tiles wide. */
export function traceGame(start: GameState, events: readonly GameEvent[], w: number): Trace {
  const out = noTrace();
  const at = new Map<HeroClass, number>();
  const body = new Map<HeroClass, number>();
  const max = new Map<HeroClass, number>();
  const kinds = new Map(start.monsters.map((m) => [m.id, m.type]));
  for (const h of start.heroes) {
    at.set(h.id, h.y * w + h.x);
    body.set(h.id, h.body);
    max.set(h.id, h.maxBody);
    bump(out.walk, h.y * w + h.x, 1);
  }
  const move = (id: HeroClass, x: number, y: number) => {
    const i = y * w + x;
    if (at.get(id) !== i) bump(out.walk, i, 1);
    at.set(id, i);
  };
  // a blow may be worth more than the hero had left
  const lose = (id: HeroClass, n: number) => {
    const lost = Math.min(n, body.get(id) ?? 0);
    body.set(id, (body.get(id) ?? 0) - lost);
    if (lost > 0) bump(out.body, at.get(id)!, lost);
    return lost;
  };
  for (const e of events) {
    switch (e.t) {
      case 'step':
        if (e.who.kind === 'hero') move(e.who.id, e.x, e.y);
        break;
      case 'warp':
      case 'knock':
      case 'drag':
      case 'tumble':
        move(e.hero, e.x, e.y);
        break;
      case 'raise':
        move(e.hero, e.x, e.y);
        body.set(e.hero, e.body);
        break;
      case 'attack': {
        if (e.to.kind !== 'hero' || !e.damage) break;
        const lost = lose(e.to.id, e.damage);
        const kind = e.from.kind === 'monster' && kinds.get(e.from.id);
        if (kind && lost) bump(out.foes, kind, lost);
        break;
      }
      case 'damage':
        if (e.to.kind === 'hero') lose(e.to.id, e.amount);
        break;
      // saved from the blow that should have felled them
      case 'sigil':
      case 'lastStand':
        body.set(e.hero, 1);
        break;
      case 'findSave':
        if (e.id) body.set(e.hero, 1);
        break;
      case 'pray':
        body.set(e.hero, Math.min(max.get(e.hero)!, (body.get(e.hero) ?? 0) + e.heal));
        break;
      case 'heal':
        body.set(e.to, Math.min(max.get(e.to)!, (body.get(e.to) ?? 0) + e.amount));
        break;
      case 'spawn':
        kinds.set(e.id, e.type);
        break;
      case 'down':
        bump(out.falls, at.get(e.hero)!, 1);
        break;
    }
  }
  return out;
}

/** The counts of a map's rooms (by letter, '.' for its corridors), the highest first. */
export function byRoom(map: readonly string[], w: number, counts: TileCounts): Array<{ room: string; n: number }> {
  const out = new Map<string, number>();
  for (const [k, n] of Object.entries(counts)) {
    const i = Number(k);
    const ch = map[Math.floor(i / w)]?.[i % w] ?? '.';
    const room = ch === ',' ? '.' : ch;
    out.set(room, (out.get(room) ?? 0) + n);
  }
  return [...out].map(([room, n]) => ({ room, n })).sort((a, b) => b.n - a.n);
}
