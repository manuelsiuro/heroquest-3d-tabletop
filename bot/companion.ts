// The turn of a hero nobody plays, beside heroes whom players have (server/companions.ts). A companion
// knows what the company has seen and no more: it keeps close to the nearest player's hero, fights what is
// awake, helps the fallen up and heals. Where the company goes, what it opens and what it takes is the
// players' to choose. It fights as the scripted party does (./actions.ts).

import { SPELLS } from '../src/content/spells';
import { cheb, EDGE_OPEN } from '../src/engine/board';
import { hasTalent } from '../src/engine/growth';
import { activeHero, attackTargets, boardOfState, canDrink, meleeTargets, monsterVisible, onBoard, questOf, reachable, terrainRule, visibleOf } from '../src/engine/queries';
import { canCast, heroSpells, spellTargets } from '../src/engine/spells';
import type { GameState, HeroClass, HeroState, MonsterState } from '../src/engine/types';
import { drinkMana, FIGHTS, HELPS, standGuard, tryAction } from './actions';
import { bestWear, MOST_CHANGES } from './botCamp';
import { rescueGoal } from './goals';
import { dodge, markedNow, staysPut } from './omens';
import { costFrom, dirTo, floodOf, hazardsOn, nearestByPlan, plan } from './plan';
import { act, type BotRun, moveTo } from './run';
import { heroTurn, sharedPlace, strikeOn, walkAlong } from './turn';

/** It goes for a foe no further than this from every player's hero, in squares, and no longer a way than that, in steps. */
const LEASH = 9;
const CHARGE = 14;
/** This near a player's hero (in steps) it stays where it is. */
const NEAR = 3;

/** The foes that have seen the company: one still asleep is the players' to wake. */
function threats(s: GameState): MonsterState[] {
  const vis = visibleOf(s);
  return s.monsters.filter((m) => m.aware && monsterVisible(s, vis, m));
}

/** Whether the hero can hurt a foe from where they stand. */
const inRange = (s: GameState, h: HeroState): boolean =>
  attackTargets(s, h).length > 0 || heroSpells(h).some((sp) => sp.target === 'foe' && SPELLS[sp.id].dice && !canCast(s, h, sp.id) && spellTargets(s, h, sp.id).length > 0);

/** They hit from afar, and are not to run into the thick of it. */
const keepsOff = (h: HeroState): boolean => h.cls === 'ranger' || h.cls === 'arcanist';

/** Puts on what it carries itself and is better off with. */
function dress(run: BotRun, id: HeroClass) {
  for (let k = 0; k < MOST_CHANGES; k++) {
    const w = bestWear(run.state.heroes.filter((h) => h.id === id));
    if (!w || !act(run, { a: 'wearFind', hero: id, find: w.find })) return;
  }
}

/** The way there as far as the hero gets this turn; a closed door stops them. */
function towards(run: BotRun, h: HeroState, [x, y]: readonly [number, number]): boolean {
  const s = run.state;
  const b = boardOfState(s);
  const way = plan(s, h, x, y);
  if (!way.length) return false;
  const here = h.y * b.w + h.x;
  const e = b.edge[here * 4 + dirTo(b, here, way[0])];
  return !(e >= 0 && !s.doors[e].open) && walkAlong(run, h, way);
}

/** Where to go in a fight; null: to stay. */
function fightGoal(s: GameState, h: HeroState, foes: MonsterState[], led: HeroState[]): readonly [number, number] | null {
  const near = foes.filter((m) => led.some((p) => cheb(p.x, p.y, m.x, m.y) <= LEASH));
  const at = nearestByPlan(s, h, near.map((m) => [m.x, m.y] as const));
  return at && at.len < CHARGE ? at.at : null;
}

/** Somebody may need this very tile: the one before a shut door, the end of a nook. */
const NEEDED = 4;
/** A passage: the others get by, but cannot stop there. */
const PASSAGE = 1.5;

/** How much a companion is in the others' way on tile `i`. */
function inTheWay(s: GameState, i: number): number {
  const { edge } = boardOfState(s);
  const sides = [0, 1, 2, 3].map((d) => edge[i * 4 + d]);
  // (a secret door nobody has found is not to be guessed from this)
  const doors = sides.filter((e) => e >= 0 && (!s.doors[e].secret || s.doors[e].found)).map((e) => s.doors[e]);
  const open = sides.filter((e) => e === EDGE_OPEN).length;
  if (doors.some((d) => !d.open) || open + doors.length <= 1) return NEEDED;
  return doors.length || open <= 2 ? PASSAGE : 0;
}

/** Closes up with the nearest of the players' heroes, out of their way. */
function follow(run: BotRun, led: HeroState[]) {
  const h = activeHero(run.state);
  const { w } = boardOfState(run.state);
  const from = (s: GameState, p: HeroState, i: number) => costFrom(boardOfState(s), floodOf(run, h, p.y * w + p.x), i);
  const here = h.y * w + h.x;
  const [lead] = [...led].sort((a, b) => from(run.state, a, here) - from(run.state, b, here));
  const far = from(run.state, lead, here);
  if (far === Infinity || (far <= NEAR && inTheWay(run.state, here) < NEEDED)) return;
  act(run, { a: 'roll' });
  const s = run.state;
  const { exit } = questOf(s);
  const shut = new Set([...s.cracks, ...markedNow(s), ...s.traps.filter((t) => t.found && !t.spent).map((t) => t.y * w + t.x), ...(exit ? [exit[1] * w + exit[0]] : [])]);
  let best = -1;
  let least = Math.max(NEAR - 1, far) + inTheWay(s, here);
  for (const [i, walk] of reachable(s, h.id)) {
    if (shut.has(i) || hazardsOn(s, walk) || terrainRule(s, i).stops) continue;
    const d = from(s, lead, i);
    // (a step nearer is worth more than a step saved)
    const cost = Math.max(NEAR - 1, d) + inTheWay(s, i) + walk.length / 100;
    if (cost < least) {
      least = cost;
      best = i;
    }
  }
  if (best >= 0) moveTo(run, best);
}

/** The whole turn of the active hero, a companion. `theirs`: who the companions are. */
export function companionTurn(run: BotRun, theirs: ReadonlySet<HeroClass>): void {
  const id = run.state.active;
  const me = () => activeHero(run.state);
  const up = () => run.state.phase === 'heroes' && run.state.active === id && onBoard(me()) && !me().turn.done;
  const led = run.state.heroes.filter((h) => !theirs.has(h.id) && onBoard(h));
  // nobody is left to follow: they see the quest through as the scripted party does, by the shortest way
  if (!led.length) {
    run.plain = true;
    heroTurn(run);
    return;
  }
  dress(run, id);
  if (me().body <= 2 && canDrink(run.state, me())) act(run, { a: 'drink' });
  drinkMana(run, id);
  const fights = threats(run.state).length > 0;
  if (fights && (meleeTargets(run.state, me()).length || (hasTalent(me(), 'steady_aim') && inRange(run.state, me())))) tryAction(run, FIGHTS, false);
  for (let k = 0; k < 8 && up() && !staysPut(run.state, me()); k++) {
    const s = run.state;
    const h = me();
    const foes = threats(s);
    const down = rescueGoal(s, h);
    const { exit } = questOf(s);
    // (the way out, and whoever carries what the quest is about to it, once the company has seen it)
    const out = exit && (s.collapse || (h.relic && !foes.length && s.explored[exit[1] * boardOfState(s).w + exit[0]])) ? exit : null;
    if (!down && !out && !foes.length) break;
    if (!down && !s.collapse && !h.turn.acted && (meleeTargets(s, h).length || (keepsOff(h) && inRange(s, h)))) break;
    const goal = down ?? out ?? (h.turn.acted && keepsOff(h) ? null : fightGoal(s, h, foes, led));
    if (!goal) break;
    if (h.turn.rolled === null) {
      if (!act(run, { a: 'roll' })) break;
      continue;
    }
    if (h.turn.moveLeft <= 0) break;
    const place = down || out ? -1 : sharedPlace(s, h);
    if (place >= 0 ? !moveTo(run, place) : !towards(run, h, goal)) break;
  }
  if (up() && !me().turn.acted) tryAction(run, threats(run.state).length ? FIGHTS : HELPS, false);
  if (up()) strikeOn(run);
  // (a fight too far off to run into is no reason to be left behind)
  if (up() && !fightGoal(run.state, me(), threats(run.state), led) && !run.state.collapse && !me().relic && !rescueGoal(run.state, me())) {
    follow(run, led);
    // (somebody to help where it has come to)
    if (up() && !me().turn.acted) tryAction(run, threats(run.state).length ? FIGHTS : HELPS, false);
  }
  if (up() && standGuard(run)) return;
  if (up()) dodge(run);
  if (up()) act(run, { a: 'end' });
}
