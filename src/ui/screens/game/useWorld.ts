// The quest's 3D table and shared-context dice tray: built once when the game screen mounts,
// kept in step with the graphics settings, disposed when it leaves.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { visibleOf } from '../../../engine/queries';
import type { Weather } from '../../../content/world/weather';
import type { GameState } from '../../../engine/types';
import type { Settings } from '../../../game/settings';
import { audio } from '../../../game/audio';
import { DiceTray } from '../../../render/dice3d';
import { PickResult, World } from '../../../render/scene/world';

export function useWorld(o: {
  canvas: RefObject<HTMLCanvasElement | null>;
  tray: RefObject<HTMLDivElement | null>;
  /** The state the table is built from. */
  state: RefObject<GameState>;
  settings: Settings;
  weather?: Weather;
  onPick(p: PickResult, kind: 'hover' | 'click'): void;
  onContextLost?(lost: boolean): void;
}) {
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
      w.load(o.state.current, visibleOf(o.state.current));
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

  return { world, tray, failed };
}
