// The drawer's viewing tools: no fog, x-ray, the room shapes' tint. They change nothing of the game.
import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../engine/types';
import type { World } from '../render/scene/world';
import { ShapeTint } from './roomsSection';
import type { State } from './sections';
import { XRay } from './xray';

/** Kept by the drawer itself, as its sections unmount when it closes. */
export function useViewingTools(world: World | null, s: GameState | null): { reveal: State<boolean>; xray: State<boolean>; tint: State<boolean> } {
  const [reveal, setReveal] = useState(false);
  const [xray, setXray] = useState(false);
  const [tint, setTint] = useState(false);
  const xrayRef = useRef<XRay | null>(null);

  // they follow the quest's 3D world: they are off when a new quest starts
  useEffect(() => {
    if (world) return;
    setReveal(false);
    setXray(false);
  }, [world]);
  useEffect(() => {
    world?.setReveal(reveal);
  }, [world, reveal]);
  useEffect(() => {
    if (!world || !xray) return;
    const x = new XRay(world);
    xrayRef.current = x;
    return () => {
      x.dispose();
      xrayRef.current = null;
    };
  }, [world, xray]);
  useEffect(() => {
    if (s) xrayRef.current?.update(s);
  }, [s, xray, world]);
  const questId = s?.questId;
  useEffect(() => {
    if (!world || !tint || !s) return;
    const shapes = new ShapeTint(world, s);
    return () => shapes.dispose();
    // the tint follows the floor, not every move
  }, [world, tint, questId]);

  return { reveal: [reveal, setReveal], xray: [xray, setXray], tint: [tint, setTint] };
}
