// How scenery moves, burns and shines.

import type { FlameSpec, FlameStyle } from '../flame';

/** How a moving part goes: round and round an axis, to and fro about it, or along the floor and back (a saw). */
export type Motion =
  | { turn: 'x' | 'y' | 'z'; speed: number }
  | { swing: 'x' | 'z'; reach: number; period: number }
  | { slide: number; period: number; spin: number }
  /** Up and down where it hangs or floats. */
  | { bob: number; period: number }
  /** When the piece is opened (a door): how far it turns (default about y)… */
  | { opens: number; axis?: 'x' | 'y' | 'z' }
  /** …or where it slides to. */
  | { shifts: [number, number, number] };

export interface Lively {
  /** By moving part (the `move` of blender/lib/piece.py). */
  moves?: Record<string, Motion>;
  flames?: FlameSpec[];
  flameStyle?: FlameStyle;
  /** A pit in the floor: the opening's width and depth, in tiles. The model goes below the floor. */
  hole?: [number, number];
  light?: { at: [number, number, number]; color: number; intensity: number; flicker: number };
}

/** The wick of a candle at x, y, z. */
export const wick = (x: number, y: number, z: number): FlameSpec => ({ x, y, z, w: 0.035, h: 0.075, seed: x * 7 + z * 3 });
/** How far a door's leaf opens. */
export const AJAR = (85 * Math.PI) / 180;
