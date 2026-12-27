// The spells a hero carries, whether one may be cast now, and on what (their effects: effects.ts).

import { carriedSpells, SPELLS } from '../content/spells';
import { leapTiles, tilesInSight } from './leap';
import { lineOfSight } from './los';
import { manaCost } from './mana';
import { boardOfState, canTakeAction, companionAt, foesNear, heroAt, monsterVisible, onBoard, questOf, standable, steady, visibleOf } from './queries';
import type { GameState, HeroState, SpellDef, SpellId } from './types';

export const heroSpells = (h: HeroState): SpellDef[] => h.schools.flatMap((sc) => carriedSpells(h, sc));

/** Why the hero cannot cast a spell now (an i18n key), or null. */
export function canCast(s: GameState, h: HeroState, spell: SpellId): string | null {
  if (!canTakeAction(s, h)) return 'err.acted';
  if (!heroSpells(h).some((sp) => sp.id === spell)) return 'err.unknownSpell';
  if (h.mana < manaCost(h, spell)) return 'err.noMana';
  return null;
}

/** The tiles a coalfield centred on (x, y) sets alight: plain floor in sight of it, never the exit nor under a hero. */
export function coalTiles(s: GameState, x: number, y: number, r: number): number[] {
  const b = boardOfState(s);
  const exit = questOf(s).exit;
  const out: number[] = [];
  for (let ty = Math.max(0, y - r); ty <= Math.min(b.h - 1, y + r); ty++)
    for (let tx = Math.max(0, x - r); tx <= Math.min(b.w - 1, x + r); tx++) {
      const i = ty * b.w + tx;
      if (s.terrain[i] || !standable(s, b, i) || !lineOfSight(b, s.doors, x, y, tx, ty)) continue;
      if ((exit && exit[0] === tx && exit[1] === ty) || heroAt(s, tx, ty) || companionAt(s, tx, ty)) continue;
      out.push(i);
    }
  return out;
}

/** Whether a healing spell would do hero `o` any good. */
const needsCure = (def: SpellDef, o: HeroState) => o.body < o.maxBody || Boolean(def.cures && (o.webbed !== undefined || Object.keys(o.ails ?? {}).length));

/** Monster ids, hero ids, or tile indices a spell may target. */
export function spellTargets(s: GameState, h: HeroState, spell: SpellId): string[] {
  const def = SPELLS[spell];
  // one that spreads round its caster needs somebody to reach
  const b = boardOfState(s);
  const seen = (o: HeroState) => onBoard(o) && lineOfSight(b, s.doors, h.x, h.y, o.x, o.y);
  if (def.target === 'self') {
    const idle = def.radius ? !foesNear(s, h.x, h.y, def.radius).length : def.heal && !s.heroes.some((o) => seen(o) && needsCure(def, o));
    return idle ? [] : [h.id];
  }
  if (def.leap) return leapTiles(s, h, def.leap).map(String);
  if (def.target === 'foe') {
    return foesNear(s, h.x, h.y, Infinity)
      .filter((m) => (!def.rend || m.def > 0) && !(def.holds && steady(s, m)))
      .map((m) => m.id);
  }
  if (def.target === 'ally') {
    // haste only helps a hero who still has a turn to move in, healing one who needs it
    return s.heroes
      .filter((o) => seen(o) && (!def.needsTurn || !o.turn.done) && (!def.heal || needsCure(def, o)))
      .map((o) => o.id);
  }
  if (def.ground) return tilesInSight(s, h, Infinity).filter((i) => coalTiles(s, i % b.w, Math.floor(i / b.w), def.radius!).length).map(String);
  // tile: any visible tile in sight that has at least one foe (or, for fire, a barrel) within the radius
  const vis = visibleOf(s);
  const out: string[] = [];
  const foes: Array<{ x: number; y: number }> = s.monsters.filter((m) => monsterVisible(s, vis, m));
  if (def.fire) foes.push(...s.pieces.filter((p) => p.type === 'barrel' && !p.gone && vis[p.y * b.w + p.x]));
  for (let i = 0; i < vis.length; i++) {
    if (!vis[i]) continue;
    const x = i % b.w;
    const y = (i - x) / b.w;
    if (!lineOfSight(b, s.doors, h.x, h.y, x, y)) continue;
    const r = def.radius ?? 0;
    // the blast does not go through walls
    if (foes.some((m) => Math.abs(m.x - x) <= r && Math.abs(m.y - y) <= r && lineOfSight(b, s.doors, x, y, m.x, m.y)))
      out.push(String(i));
  }
  return out;
}
