// The ways of the later monsters (flags in content/monsters.ts, numbers in its BEHAVIOUR). Each
// rule first checks its monster's flag; for any other monster it draws nothing from the dice.
//   - a gloom weaver casts its web over a hero in sight, who cannot move on their next turn;
//   - a murk wraith drifts through closed doors, and its touch chills (Mind lost);
//   - a stonehide hulk's blow throws a hero back, or slams them into what stands behind;
//   - a pack leader makes the pack hunters near it bite harder.

import { findHas } from '../content/finds/sum';
import { BEHAVIOUR, MONSTERS } from '../content/monsters';
import { cheb, dirBetween } from './board';
import { damageHero, mindResist } from './combat';
import type { Ctx } from './ctx';
import { lineOfSight, passable } from './los';
import { hazardous, inSmoke, isFree, onBoard } from './queries';
import { DX, DY, DoorState, GameState, HeroState, MonsterState } from './types';
import { updateVision } from './world';

/** The doors as a monster that drifts through them sees them: all open. */
export const ghostDoors = (s: GameState): DoorState[] => s.doors.map((d) => (d.open ? d : { ...d, open: true }));

/** The hero a weaver would cast its web over now: the nearest in sight within reach, not next to it nor already caught; none while it rests. */
export function webTarget(ctx: Ctx, m: MonsterState): HeroState | undefined {
  const { s, b } = ctx;
  if (!MONSTERS[m.type].webs || (m.webAt !== undefined && s.round - m.webAt < BEHAVIOUR.webEvery)) return undefined;
  const dist = (h: HeroState) => Math.abs(h.x - m.x) + Math.abs(h.y - m.y);
  const targets = s.heroes.filter(
    (h) => onBoard(h) && !inSmoke(s, h) && h.webbed !== s.round + 1 && dist(h) > 1 && dist(h) <= BEHAVIOUR.webRange && lineOfSight(b, s.doors, m.x, m.y, h.x, h.y),
  );
  return targets.length ? targets.reduce((a, c) => (dist(c) < dist(a) ? c : a)) : undefined;
}

/** A weaver casts its web (webTarget), at most once every few rounds. True when it did (that is its turn). */
export function castWeb(ctx: Ctx, m: MonsterState): boolean {
  const { s } = ctx;
  const h = webTarget(ctx, m);
  if (!h) return false;
  m.webAt = s.round;
  if (mindResist(ctx, h, 'web')) return true;
  // some finds slip every bond
  if (findHas(h, 'free')) return true;
  // the enemies act at the end of a round: the web holds through the next one
  h.webbed = s.round + 1;
  ctx.ev.push({ t: 'web', id: m.id, hero: h.id });
  return true;
}

/** A webbed hero's roll this round: no movement at all. Always succeeds (null: no error). */
export function stuckInWeb(ctx: Ctx, h: HeroState): null {
  h.turn.rolled = 0;
  h.turn.moveLeft = 0;
  h.turn.moveBonus = 0;
  ctx.ev.push({ t: 'stuck', hero: h.id });
  return null;
}

/** Extra attack dice for pack hunter m: a living pack leader (not m) stands within reach. */
export function leaderDice(ctx: Ctx, m: MonsterState): number {
  if (!MONSTERS[m.type].pack) return 0;
  const led = ctx.s.monsters.some((o) => o !== m && o.alive && MONSTERS[o.type].leads && cheb(o.x, o.y, m.x, m.y) <= BEHAVIOUR.alphaRange);
  return led ? BEHAVIOUR.alphaDice : 0;
}

/**
 * After monster m's blow at hero h (`before`: h's Body before it): a wraith's chill, a hulk's
 * throw. Not from a foe the blow's answer felled (the thorn band).
 */
export function afterBlow(ctx: Ctx, m: MonsterState, h: HeroState, before: number) {
  const def = MONSTERS[m.type];
  if (!def.chills && !def.knocks) return;
  if (!m.alive || !onBoard(h) || h.body >= before) return;
  if (def.chills) {
    const amount = Math.min(BEHAVIOUR.chillMind, h.mind - BEHAVIOUR.chillFloor);
    if (amount > 0 && !mindResist(ctx, h, 'chill')) {
      h.mind -= amount;
      ctx.ev.push({ t: 'chill', id: m.id, hero: h.id, amount });
    }
  }
  if (def.knocks) knockBack(ctx, m, h);
}

/**
 * Whether stepping onto (x, y) would do something besides moving the hero there (see knockBack).
 * The same list as what a step does in walk.ts: a new on-step effect goes in both. `entering`: a
 * room nobody has been in is no matter (whoever puts the hero there has them enter it).
 */
export function eventful(ctx: Ctx, x: number, y: number, entering = false): boolean {
  const { s, b, q } = ctx;
  const at = (p: { x: number; y: number }) => p.x === x && p.y === y;
  const room = b.region[y * b.w + x];
  return (
    s.traps.some((t) => !t.spent && at(t)) ||
    Boolean(s.keys?.some(at)) ||
    s.loot.some(at) ||
    s.dropped.some(at) ||
    Boolean(q.exit && q.exit[0] === x && q.exit[1] === y) ||
    (!entering && room > 0 && !s.entered.includes(room)) ||
    // a lurking ghoul next to it would burst out (walk.ts burstLurkers)
    s.monsters.some((m) => m.alive && m.lurking && cheb(m.x, m.y, x, y) <= 1)
  );
}

/**
 * Throws hero h one tile straight away from monster m. If a wall, a closed door, a figure, a
 * chasm or a hazard is in the way, the hero is slammed into it instead and takes the slam damage.
 * A throw is no step: a tile where a step would do something (a trap, a key, a pile, a dropped
 * relic, the exit, a room nobody has entered yet, a lurking ghoul next to it) stops the hero the
 * same way.
 */
export function knockBack(ctx: Ctx, m: MonsterState, h: HeroState) {
  const { s, b } = ctx;
  const d = dirBetween(m.x, m.y, h.x, h.y);
  if (d < 0) return;
  const x = h.x + DX[d];
  const y = h.y + DY[d];
  const clear = passable(b, s.doors, h.x, h.y, d) && isFree(s, b, x, y) && !hazardous(s, y * b.w + x) && !eventful(ctx, x, y);
  if (!clear) {
    ctx.ev.push({ t: 'knock', id: m.id, hero: h.id, x: h.x, y: h.y, slam: true });
    damageHero(ctx, h, BEHAVIOUR.slamDamage, 'hazard');
    return;
  }
  h.x = x;
  h.y = y;
  ctx.ev.push({ t: 'knock', id: m.id, hero: h.id, x, y });
  updateVision(ctx);
}
