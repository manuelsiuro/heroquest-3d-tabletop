// The colours an item's effects take: bright sparks, the body of the effect, what it fades to, and its light.

import { L, type RGB } from './palette';

export interface Tint {
  hot: RGB;
  main: RGB;
  deep: RGB;
  light: number;
}

const tint = (hot: string, main: string, deep: string): Tint => ({
  hot: L(hot, 5),
  main: L(main, 2.8),
  deep: L(deep, 1.1),
  light: Number.parseInt(main.slice(1), 16),
});

export const TINTS = {
  ember: tint('#fff1c4', '#ff8a30', '#b02a06'),
  frost: tint('#eaf7ff', '#7fb8ff', '#3a6fd8'),
  storm: tint('#e8fcff', '#4fd8ff', '#3a5ad8'),
  grove: tint('#f0ffc8', '#8be05a', '#2f8a3a'),
  acid: tint('#f2ffb0', '#8cff2a', '#3a7a08'),
  jade: tint('#dcffee', '#3fe0a0', '#0f7a58'),
  honey: tint('#fff4c8', '#ffb52e', '#b0660a'),
  gold: tint('#fff6d8', '#ffd36b', '#c98a1a'),
  dawn: tint('#ffffff', '#ffeeb8', '#d8a850'),
  blood: tint('#ffc8b8', '#ff3a2a', '#7a0a08'),
  rose: tint('#ffe0f0', '#ff4a9e', '#8a1050'),
  magenta: tint('#ffd8ff', '#d94aff', '#6a1090'),
  violet: tint('#ecdcff', '#9a5aff', '#3a1080'),
  shadow: tint('#d8b8ff', '#7a3ab0', '#1d0a30'),
  sapphire: tint('#dce4ff', '#4a6aff', '#1a2a9a'),
  sky: tint('#eef8ff', '#6ab8ff', '#2a68b0'),
  pearl: tint('#ffffff', '#d8dcf0', '#7a80a0'),
  steel: tint('#ffffff', '#c0ccd8', '#58626e'),
  stone: tint('#fff0d8', '#c8a880', '#5a4838'),
} satisfies Record<string, Tint>;
export type TintId = keyof typeof TINTS;
