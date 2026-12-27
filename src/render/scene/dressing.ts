// What stands beyond the floor in each setting: the strips of rock between the rooms and, on a board
// built whole, a margin of ground round it. One file per setting (dressing/), the open country in
// outdoors.ts. Everything is instanced and samples the fog of war (the margin borrows the board's edge).

import type { Outside } from '../biomes';
import { breachOutside } from './dressing/breach';
import { drownedOutside } from './dressing/drowned';
import { floodedOutside } from './dressing/flooded';
import { forgeOutside } from './dressing/forge';
import { mineOutside } from './dressing/mine';
import { caveOutside, rockOutside } from './dressing/rock';
import { ruinOutside } from './dressing/ruin';
import { throneOutside } from './dressing/throne';
import { yardOutside } from './dressing/yard';
import { landOutside } from './outdoors';
import type { OutsideCtx, OutsideDressing } from './outside';

/** How each setting dresses the ground beyond its floor: a new kind of outside fails to compile until it is here. */
export const OUTSIDES: Record<Outside, (ctx: OutsideCtx) => OutsideDressing | null> = {
  rock: rockOutside,
  cave: caveOutside,
  yard: yardOutside,
  drowned: drownedOutside,
  ruin: ruinOutside,
  forge: forgeOutside,
  mine: mineOutside,
  flooded: floodedOutside,
  throne: throneOutside,
  breach: breachOutside,
  land: landOutside,
};
