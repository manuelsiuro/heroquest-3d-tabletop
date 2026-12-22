// The Deep Vaults' own monsters on a generated floor (content/delve/enemies.ts places them): the
// chance a placed monster becomes one of the depths' own kinds or a variant of its kind, by depth.
// Every number is here.

import type { MonsterType } from '../../engine/types';

/** A kind a placed monster may become: its chance at depth `from`, and how much it grows a floor deeper. */
export interface Upgrade {
  kind: MonsterType;
  chance: number;
  from: number;
  perDepth: number;
}

/** The depths' own kinds, tried first for every placed monster. */
export const DEEP_KINDS: Upgrade[] = [
  { kind: 'weaver', chance: 0.04, from: 0, perDepth: 0.02 },
  { kind: 'wraith', chance: 0.04, from: 1, perDepth: 0.02 },
  { kind: 'hulk', chance: 0.03, from: 2, perDepth: 0.015 },
];

/** Variants of a kind, tried when no depth kind was chosen. */
export const VARIANTS: Partial<Record<MonsterType, Upgrade[]>> = {
  goblin: [{ kind: 'goblin_hexer', chance: 0.2, from: 0, perDepth: 0.04 }],
  orc: [{ kind: 'orc_crusher', chance: 0.15, from: 1, perDepth: 0.05 }],
  skeleton: [
    { kind: 'bone_archer', chance: 0.18, from: 0, perDepth: 0.03 },
    { kind: 'bone_knight', chance: 0.12, from: 1, perDepth: 0.04 },
  ],
  hound: [{ kind: 'hound_alpha', chance: 0.12, from: 1, perDepth: 0.03 }],
};

export const UPGRADE = {
  /** No more than this share of a floor's monsters becomes something else (so a floor stays winnable). */
  cap: 0.45,
  /** The last floor already holds the Deep Warden: its chances are scaled by this. */
  lastFloor: 0.5,
  /** No upgrade's chance goes above this, however deep. */
  chanceMax: 0.5,
};
