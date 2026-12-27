// The piece in hand: it follows the pointer over the map until it is put down or let go.

import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import type { QuestDef } from '../../src/engine/types';
import { mirroredPiece, turnedRight, type Fragment } from '../core/fragment';
import { mapSize } from '../core/grid';
import { misfit } from '../core/laying';
import type { Tile } from '../core/objects';
import type { BlueprintHandle } from './BlueprintCanvas';

interface Hand {
  fragment: Fragment;
  x: number;
  y: number;
  over: boolean;
  join: boolean;
}

export function useHeldPiece(quest: QuestDef, blueprint: RefObject<BlueprintHandle | null>) {
  const [hand, showHand] = useState<Hand | null>(null);
  // the truth between two renders: a quick click moves the piece and puts it down at once
  const now = useRef<Hand | null>(null);
  const setHand = useCallback((change: (was: Hand | null) => Hand | null) => {
    now.current = change(now.current);
    showHand(now.current);
  }, []);
  const held = useMemo(() => hand && { ...hand, misfit: misfit(quest, hand.fragment, hand.x, hand.y, hand.over) }, [hand, quest]);

  return {
    /** What is in hand as it is drawn, and why it cannot land there. */
    held,
    current: () => now.current,
    /** Takes a piece in hand, its middle over a tile: the one given, or the one under the pointer. */
    take: (fragment: Fragment, at?: Tile) => {
      const { w, h } = mapSize(fragment.quest);
      const [x, y] = at ?? blueprint.current?.here() ?? [0, 0];
      setHand((was) => ({ fragment, x: x - Math.floor(w / 2), y: y - Math.floor(h / 2), over: was?.over ?? false, join: was?.join ?? true }));
    },
    turn: (how: 'right' | 'mirror') => setHand((was) => {
      if (!was) return null;
      if (how === 'mirror') return { ...was, fragment: mirroredPiece(was.fragment) };
      const { w, h } = mapSize(was.fragment.quest);
      return { ...was, fragment: turnedRight(was.fragment), x: was.x + Math.floor((w - h) / 2), y: was.y + Math.floor((h - w) / 2) };
    }),
    moveTo: (x: number, y: number) => setHand((was) => (was && (was.x !== x || was.y !== y) ? { ...was, x, y } : was)),
    moveBy: (dx: number, dy: number) => setHand((was) => was && { ...was, x: was.x + dx, y: was.y + dy }),
    setOption: (p: { over?: boolean; join?: boolean }) => setHand((was) => was && { ...was, ...p }),
    letGo: () => setHand(() => null),
  };
}
