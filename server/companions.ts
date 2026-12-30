// The heroes nobody plays: what the next of them does, one action at a time (src/table/seats.ts says when,
// bot/companion.ts what). A turn is thought out on a copy, whose dice are the quest's own, and thought out
// again when somebody else has done something meanwhile.

import { companionTurn } from '../bot/companion';
import type { BotRun } from '../bot/run';
import { botGain } from '../bot/turn';
import { pendingPicks } from '../src/engine/growth';
import { onBoard } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import type { Action, GameState, HeroClass } from '../src/engine/types';
import { companionsOf } from '../src/table/seats';
import type { Room } from '../src/table/types';

export interface Doing {
  hero: HeroClass;
  a: Action;
}

export class Companions {
  /** What is left of the turn, and the quest as it should be found. */
  private plan: { hero: HeroClass; left: Action[]; from: GameState } | null = null;

  /** What a companion does now; null: there is nothing for them to do. */
  next({ quest, ...room }: Room): Doing | null {
    const { state } = quest!;
    const theirs = new Set(companionsOf(room));
    const { offer } = state;
    if (offer) return theirs.has(offer.hero) ? { hero: offer.hero, a: { a: 'pick', trinket: offer.options[0] } } : null;
    for (const h of state.heroes) {
      const gain = theirs.has(h.id) && onBoard(h) && pendingPicks(h) > 0 ? botGain(h) : null;
      if (gain) return { hero: h.id, a: { a: 'grow', hero: h.id, gain } };
    }
    if (!this.plan?.left.length || !theirs.has(this.plan.hero) || !alike(this.plan.from, state)) this.think(state, theirs);
    const { plan } = this;
    const a = plan?.left.shift();
    if (!plan || !a) return null;
    // (as the table will do it)
    const at = plan.from.active === plan.hero ? plan.from : step(plan.from, { a: 'select', hero: plan.hero }).state;
    plan.from = step(at, a).state;
    return { hero: plan.hero, a };
  }

  /** The turn is not gone on with. */
  forget() {
    this.plan = null;
  }

  private think(state: GameState, theirs: ReadonlySet<HeroClass>) {
    this.plan = null;
    const next = state.heroes.find((h) => theirs.has(h.id) && onBoard(h) && !h.turn.done);
    if (!next) return;
    const turned = state.active === next.id ? state : step(state, { a: 'select', hero: next.id }).state;
    const run: BotRun = { state: turned, events: [], actions: [] };
    companionTurn(run, theirs);
    // (an action of nobody's but the hero's own: a player's trinket is theirs to choose)
    const until = run.actions.findIndex((a) => a.a === 'pick' || a.a === 'select' || ('hero' in a && a.hero !== next.id));
    const left = until < 0 ? run.actions : run.actions.slice(0, until);
    this.plan = { hero: next.id, left: left.length ? left : [{ a: 'end' }], from: state };
  }
}

/** Nothing has happened in the quest but what the plan foresaw. */
const alike = (a: GameState, b: GameState): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);
