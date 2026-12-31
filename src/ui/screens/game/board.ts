// What a quest is played on, as its screen knows it: the 3D table (useWorld.ts), or the flat plan of a phone
// beside a shared screen (ui/lan/pad/useFlat.ts).
import type { RefObject } from 'react';
import type { BoardWeather } from '../../../content/world/weather';
import type { GameState, StepResult } from '../../../engine/types';
import type { Settings } from '../../../game/settings';
import type { AnimHooks } from '../../../render/animator';
import type { DiceTray } from '../../../render/dice3d';
import type { PickResult, World } from '../../../render/scene/world';

export type Board = Pick<
  World,
  'alive' | 'sync' | 'wait' | 'focus' | 'pan' | 'rotate' | 'zoom' | 'setView' | 'setActive' | 'setHighlights' | 'setTargets' | 'setPlans' | 'setOmens' | 'tileOnScreen' | 'screenOf' | 'speechOf'
>;

export interface BoardOptions {
  canvas: RefObject<HTMLCanvasElement | null>;
  tray: RefObject<HTMLDivElement | null>;
  /** The state the board is built from. */
  start: GameState;
  settings: Settings;
  weather?: BoardWeather;
  onPick(p: PickResult, kind: 'hover' | 'click'): void;
  onContextLost?(lost: boolean): void;
}

export interface BoardMade {
  world: RefObject<Board | null>;
  tray: RefObject<DiceTray | null>;
  /** It cannot be drawn here. */
  failed: boolean;
  /** Plays a step's events (none: they are only told, at once). */
  play?(prev: GameState, res: StepResult, hooks: AnimHooks, o: { fast: boolean; reducedMotion: boolean }): Promise<void>;
}

/** Builds it, keeps it in step with the settings, and takes it down with the screen. The same one for as long as the screen is up. */
export type UseBoard = (o: BoardOptions) => BoardMade;
