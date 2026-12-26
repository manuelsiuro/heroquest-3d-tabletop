// The effects' palette: linear, HDR colours (a multiplier above 1 makes additive sparks glow).
// Kept low enough that a blast still shows its colour, and the figure inside it.

import * as THREE from 'three';

export type RGB = readonly [number, number, number];

/** A hex colour in linear space, scaled by `k`. */
export function L(hex: string, k = 1): RGB {
  const c = new THREE.Color(hex);
  return [c.r * k, c.g * k, c.b * k];
}

export const FIRE_HOT = L('#ffe0a0', 3.4);
export const FIRE = L('#ffa63a', 3);
export const EMBER = L('#ff7a2a', 3);
export const FIRE_DEEP = L('#d23a0c', 1.4);
// Large overlapping additive flame sprites need far less energy than sparks.
export const FLAME_HOT = L('#ffd99a', 1.5);
export const FLAME = L('#ff9a40', 1.1);
export const FLAME_DEEP = L('#b02a06', 0.5);
export const SMOKE = L('#4a4038', 1);
export const SMOKE_END = L('#1c1816', 1);
export const ASH = L('#8d857c', 1);
export const ASH_DARK = L('#3a3530', 1);
export const FROST_CORE = L('#cfeaff', 2.6);
export const FROST = L('#7fb8ff', 2.4);
export const FROST_DEEP = L('#3a6fd8', 1.2);
export const MIST = L('#d6ecff', 1);
export const MIST_GLOW = L('#9cc8ff', 0.6);
export const STORM_CORE = L('#e6e6ff', 4);
export const STORM = L('#9db8ff', 3);
export const STORM_VIOLET = L('#b48cff', 2.5);
export const BOLT_TINT = L('#7f9cff', 1.7);
export const WIND = L('#e4edf5', 0.9);
export const GROVE = L('#9be36b', 3);
export const GROVE_GOLD = L('#ffe08a', 4);
export const GROVE_DEEP = L('#3f9e4a', 1.2);
export const PETAL = L('#ffd6df', 1);
export const PETAL_GOLD = L('#ffe7a8', 1);
export const LEAF = L('#5fa83a', 0.9);
export const LEAF2 = L('#b7cf4a', 0.9);
export const GOLD = L('#ffd36b', 5);
export const GOLD_DEEP = L('#c98a1a', 2);
export const BLOOD = L('#6a1a12', 1);
export const BLOOD_END = L('#260b08', 1);
export const DUST = L('#9a8a74', 0.85);
export const DUST_END = L('#5c5246', 0.7);
export const STONE = L('#4f4840', 0.9);
export const PARRY = L('#e6f3ff', 6);
export const PARRY_BLUE = L('#7fb8ff', 3);
export const HIT_RING = L('#ffd8b0', 2.5);
export const VIOLET = L('#b48cff', 3.5);
export const VIOLET_DEEP = L('#4a1f7a', 1);
export const VOID_ASH = L('#1d1424', 1);
export const SEAL = L('#7fb8ff', 3.5);
export const SEAL_CORE = L('#e0f0ff', 5);
export const CONF_GOLD = L('#e8b64a', 1.1);
export const CONF_EMBER = L('#e0602a', 1.1);
export const CRIT = L('#ff9a2a', 4);
export const CRIT_HOT = L('#fff0c8', 9);
export const CRIT_RED = L('#ff3a1a', 3);
export const GLINT = L('#fff6d8', 8);
export const GLASS = L('#ffe2b8', 2.4);
export const SMOKE_DARK = L('#2a2624', 1);
export const SMOKE_GREY = L('#4c4844', 1);
