// Every land's recipe for its map.

import type { RegionId } from '../../../content/world/region';
import type { LandRecipe } from '../recipe';
import { COAST_LAND } from './coast';
import { DUNES_LAND } from './dunes';
import { RIME_LAND } from './rime';
import { DEEP_LAND } from './deep';
import { VALE_LAND } from './vale';

export const LANDS: Readonly<Record<RegionId, LandRecipe>> = { vale: VALE_LAND, coast: COAST_LAND, dunes: DUNES_LAND, rime: RIME_LAND, deep: DEEP_LAND };
