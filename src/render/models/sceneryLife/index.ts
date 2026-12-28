// What the pieces of scenery do beside standing there, by id: one table per recipe file of blender/scenery/.

import { CAVES_LIFE } from './caves';
import { DEPTHS_LIFE } from './depths';
import { HALLS_LIFE } from './halls';
import type { Lively } from './kinds';
import { SAMPLES_LIFE } from './samples';
import { TOMBS_LIFE } from './tombs';
import { TRAPS_LIFE } from './traps';
import { WALLS_LIFE } from './walls';
import { WORKS_LIFE } from './works';

export const LIVELY: Record<string, Lively> = { ...SAMPLES_LIFE, ...TOMBS_LIFE, ...HALLS_LIFE, ...WORKS_LIFE, ...CAVES_LIFE, ...WALLS_LIFE, ...TRAPS_LIFE, ...DEPTHS_LIFE };
