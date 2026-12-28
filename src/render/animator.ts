// Plays one batch of engine events on the World as timed animations, with
// sound and dice. A shadow copy of the previous state is advanced event by
// event (MIRROR, ./anim/mirror.ts), so the fog of war and monster sightings
// unfold step by step. Each event type has one handler, grouped by domain
// under ./anim/.

import { finds } from './anim/finds';
import { computeVisible } from '../engine/los';
import type { GameEvent, GameState } from '../engine/types';
import type { World } from './scene/world';
import { createCtx, type AnimHooks, type AnimOptions, type Handler, type Handlers } from './anim/context';
import { combat } from './anim/combat';
import { explore } from './anim/explore';
import { dungeon } from './anim/dungeon';
import { pieces } from './anim/pieces';
import { monsters } from './anim/monsters';
import { loot } from './anim/loot';
import { flow } from './anim/flow';
import { doors } from './anim/doors';
import { treasure } from './anim/treasure';
import { delve } from './anim/delve';
import { creatures } from './anim/creatures';
import { growth } from './anim/growth';
import { sidequest } from './anim/sidequest';
import { tools } from './anim/tools';

export type { AnimHooks, AnimOptions, DiceHighlight, DiceRequest } from './anim/context';

const HANDLERS: Handlers = { ...combat, ...explore, ...dungeon, ...pieces, ...monsters, ...loot, ...flow, ...doors, ...treasure, ...delve, ...creatures, ...finds, ...growth, ...sidequest, ...tools };

export async function animate(world: World, prev: GameState, next: GameState, events: GameEvent[], hooks: AnimHooks, o: AnimOptions) {
  const cx = createCtx(world, prev, next, events, hooks, o);
  for (cx.i = 0; cx.i < events.length; cx.i++) {
    // the quest was left mid-animation: the World is gone, stop here
    if (!world.alive) return;
    const e = events[cx.i];
    hooks.event?.(e);
    const from = cx.i;
    await (HANDLERS[e.t] as Handler<GameEvent['t']>)(e, cx);
    // the events it played (a walk plays several) reach the shadow state, if the handler did not mirror them
    for (let k = from; k <= cx.i; k++) cx.mirror(events[k]);
  }
  world.sync(next, computeVisible(cx.b, next));
}
