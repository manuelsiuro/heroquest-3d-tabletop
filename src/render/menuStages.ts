// The stages the menu camera turns to beside the gate of the title scene, and what they share:
// the company (menuCompany.ts) off to the left, the war table (menuTable.ts) off to the right.
// Both sit outside the title's framing, so the title view is unchanged.

import * as THREE from 'three';
import type { HeroClass } from '../engine/types';
import type { Quality } from './types';
import { mergePlain, plain } from './geometry';

export type MenuStage = 'gate' | 'company' | 'map';
export type QuestMark = 'locked' | 'open' | 'done';

/** What the menu screens ask the scene to show. */
export interface MenuState {
  stage: MenuStage;
  /** The hero the company shot is on (null: the whole company). */
  hero: HeroClass | null;
  /** The quest marker the war table shot leans to (index in campaign order). */
  quest: number | null;
  /** One mark per quest, in campaign order. */
  marks: QuestMark[];
  /** Where the subject sits on screen, as a fraction from the centre (x right, y down). */
  shift: [number, number];
}

export const INITIAL_MENU_STATE: MenuState = { stage: 'gate', hero: null, quest: null, marks: [], shift: [0, 0] };

/**
 * Map spots of the quests, in campaign order (u right, v down the sheet): a road winding down
 * the sheet, right along the top, back left through the middle, right again along the foot.
 * One per quest (a test checks).
 */
export const SITES: Array<[number, number]> = [
  [0.13, 0.24],
  [0.31, 0.31],
  [0.5, 0.22],
  [0.69, 0.3],
  [0.76, 0.56],
  [0.56, 0.48],
  [0.37, 0.58],
  [0.16, 0.62],
  [0.33, 0.84],
  [0.6, 0.8],
];

export interface StageCtx {
  scene: THREE.Scene;
  quality: Quality;
  reducedMotion: boolean;
  own<T extends { dispose(): void }>(x: T): T;
  /** A small candle flame (billboard) at a world position. */
  addFlame(pos: THREE.Vector3, scale: number, seed: number): void;
}

export interface CameraShot {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

/** A stage beside the gate: where the camera goes for it, and how it follows the menu state. */
export interface Stage {
  shot(s: MenuState): CameraShot;
  /** The menu state changed (`prev`: the one before). */
  apply?(s: MenuState, prev: MenuState): void;
  update(dt: number, t: number): void;
  setReducedMotion?(v: boolean): void;
  dispose?(): void;
}

/** One mesh geometry out of `list` (position, normal and uv kept); the inputs are disposed. */
export const mergeAll = (list: THREE.BufferGeometry[]) => mergePlain(list.map((g) => plain(g)));
