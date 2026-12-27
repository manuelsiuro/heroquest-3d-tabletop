// Fingers on the blueprint: one works the tool, two slide and zoom the plan, one held still asks for the menu.
// The tool waits for the finger to move or lift, so that the first of two leaves nothing on the map.

import { useEffect, useRef, useState, type PointerEvent } from 'react';

type Press = PointerEvent<HTMLCanvasElement>;
interface Point {
  x: number;
  y: number;
}

interface FingerDeps {
  /** The one finger works the tool from here on. */
  onPress(first: Press): void;
  /** A second finger came: what the first began is broken off. */
  onBreak(): void;
  /** The middle of two fingers went from one point of the window to another, and their distance grew by `factor`. */
  onPinch(from: Point, to: Point, factor: number): void;
  onHold(at: Press): void;
  /** Whether a finger held still has a menu to open. */
  canHold: boolean;
}

/** How long a finger rests on the map for its menu. */
const HOLD_MS = 500;
/** A finger trembles this many pixels without moving. */
const STILL_PX = 8;

class Fingers {
  private down = new Map<number, Point>();
  private waiting: Press | null = null;
  private pair: (Point & { apart: number }) | null = null;
  private timer = 0;
  /** The menu is open under a finger that has not lifted. */
  held = false;

  constructor(private deps: () => FingerDeps) {}

  stopWaiting = (): Press | null => {
    const first = this.waiting;
    clearTimeout(this.timer);
    this.waiting = null;
    return first;
  };

  private begin() {
    const first = this.stopWaiting();
    if (first) this.deps().onPress(first);
  }

  private middle() {
    const [a, b] = [...this.down.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  }

  press(e: Press) {
    this.down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.down.size > 1) {
      this.stopWaiting();
      this.deps().onBreak();
      this.pair = this.middle();
      return;
    }
    this.waiting = e;
    if (!this.deps().canHold) return;
    this.timer = window.setTimeout(() => {
      this.waiting = null;
      this.held = true;
      this.deps().onHold(e);
    }, HOLD_MS);
  }

  /** True when the move is dealt with here, and is not the tool's. */
  move(e: Press): boolean {
    const from = this.down.get(e.pointerId);
    if (!from) return false;
    if (this.pair) {
      // (the one finger left of two does nothing more)
      if (this.down.size < 2) return true;
      const was = this.pair;
      this.down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.pair = this.middle();
      this.deps().onPinch(was, this.pair, this.pair.apart / was.apart);
      return true;
    }
    if (this.waiting) {
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < STILL_PX) return true;
      this.begin();
    }
    return false;
  }

  lift(e: Press, commit: boolean) {
    if (!this.down.delete(e.pointerId)) return;
    // a tap: the press the tool was waiting for
    if (commit) this.begin();
    this.stopWaiting();
    if (!this.down.size) this.pair = null;
  }
}

export function useFingers(deps: FingerDeps): Fingers {
  const live = useRef(deps);
  live.current = deps;
  const [fingers] = useState(() => new Fingers(() => live.current));
  useEffect(() => () => void fingers.stopWaiting(), [fingers]);
  return fingers;
}
