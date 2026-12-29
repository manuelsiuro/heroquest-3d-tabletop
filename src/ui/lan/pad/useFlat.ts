// The flat board (flatBoard.ts) under the quest's screen. Its steps are told at once: the shared screen has just shown them.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardMade, UseBoard } from '../../screens/game/board';
import { FlatBoard } from './flatBoard';

export const useFlat: UseBoard = (o) => {
  const world = useRef<FlatBoard | null>(null);
  const tray = useRef(null);
  const [failed, setFailed] = useState(false);
  const onPick = useRef(o.onPick);
  onPick.current = o.onPick;
  const { reducedMotion } = o.settings;
  useEffect(() => {
    const cv = o.canvas.current!;
    if (!cv.getContext('2d')) return setFailed(true);
    const board = new FlatBoard(cv, o.start, { still: reducedMotion, onPick: (p, kind) => onPick.current(p, kind) });
    world.current = board;
    return () => {
      board.dispose();
      world.current = null;
    };
    // a board for the whole quest
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const play = useCallback<NonNullable<BoardMade['play']>>(async (_, res, hooks) => {
    for (const e of res.events) hooks.event?.(e);
    world.current?.sync(res.state);
  }, []);
  return { world, tray, failed, play };
};
