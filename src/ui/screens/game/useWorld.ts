// The quest's 3D table and shared-context dice tray: built once when the game screen mounts,
// kept in step with the graphics settings, disposed when it leaves.
import { useCallback, useEffect, useRef, useState } from 'react';
import { visibleOf } from '../../../engine/queries';
import { audio } from '../../../game/audio';
import { animate } from '../../../render/animator';
import { DiceTray } from '../../../render/dice3d';
import { World } from '../../../render/scene/world';
import type { BoardMade, UseBoard } from './board';

export const useWorld: UseBoard = (o) => {
  const world = useRef<World | null>(null);
  const tray = useRef<DiceTray | null>(null);
  const [failed, setFailed] = useState(false);
  const onPick = useRef(o.onPick);
  onPick.current = o.onPick;
  const onContextLost = useRef(o.onContextLost);
  onContextLost.current = o.onContextLost;
  const { settings } = o;

  useEffect(() => {
    let w: World | undefined;
    try {
      w = new World(o.canvas.current!, {
        quality: settings.quality,
        reducedMotion: settings.reducedMotion,
        shake: settings.shake,
        colorblind: settings.shapes,
        weather: o.weather,
        onPick: (p, k) => onPick.current(p, k),
        onContextLost: (lost) => onContextLost.current?.(lost),
      });
      w.load(o.start, visibleOf(o.start));
    } catch (e) {
      console.error(e);
      w?.dispose();
      setFailed(true);
      return;
    }
    world.current = w;
    let trayObs: ResizeObserver | null = null;
    if (o.tray.current) {
      tray.current = w.attachDiceTray(() => o.tray.current?.getBoundingClientRect() ?? null, {
        onBounce: (intensity, pan, kind) => audio.playDiceClack(intensity, pan, kind),
      });
      trayObs = new ResizeObserver(() => {
        w.resize();
        tray.current?.resize();
      });
      trayObs.observe(o.tray.current);
    }
    return () => {
      trayObs?.disconnect();
      tray.current?.dispose();
      tray.current = null;
      w.dispose();
      world.current = null;
    };
    // created once per quest
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    world.current?.setOptions({ reducedMotion: settings.reducedMotion, shake: settings.shake, colorblind: settings.shapes });
  }, [settings.reducedMotion, settings.shake, settings.shapes]);
  useEffect(() => {
    world.current?.setQuality(settings.quality);
  }, [settings.quality]);

  const play = useCallback<NonNullable<BoardMade['play']>>(async (prev, res, hooks, st) => {
    const board = world.current;
    // (left in the middle of a step, the board may lack what the step still wants to show)
    if (board) await animate(board, prev, res.state, res.events, hooks, st).catch((e: unknown) => {
      if (board.alive) throw e;
    });
    else for (const e of res.events) hooks.event?.(e);
  }, []);

  return { world, tray, failed, play };
};
