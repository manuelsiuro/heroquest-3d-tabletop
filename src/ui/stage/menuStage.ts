// The bridge between the menu screens and the 3D menu scene (render/title.ts). Screens say
// what they want shown; the scene, when it exists, follows. The state outlives the scene, so
// a scene created later (or rebuilt for a new quality) starts on the right shot.
import { useEffect, useState } from 'react';
import type { HeroClass } from '../../engine/types';
import type { MenuStage, MenuState, QuestMark, TitleScene } from '../../render/title';
import type { RigAnim } from '../../render/types';

let scene: TitleScene | null = null;
let state: MenuState = { stage: 'gate', hero: null, quest: null, marks: [], shift: [0, 0] };

export const menuStage = {
  attach(s: TitleScene) {
    scene = s;
    s.apply(state);
  },
  detach(s: TitleScene) {
    if (scene === s) scene = null;
  },
  set(p: Partial<MenuState>) {
    state = { ...state, ...p };
    scene?.apply(state);
  },
  play(cls: HeroClass, anim: RigAnim) {
    scene?.play(cls, anim);
  },
};

/** Portrait screens (phones held upright) put panels below the subject, not beside it. */
export function useTall(): boolean {
  const get = () => typeof window !== 'undefined' && window.innerWidth / Math.max(1, window.innerHeight) < 0.9;
  const [tall, setTall] = useState(get);
  useEffect(() => {
    const on = () => setTall(get());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return tall;
}

/** Short screens (phones on their side): less chrome around the scene. */
export function useShort(): boolean {
  const get = () => typeof window !== 'undefined' && window.innerHeight < 520;
  const [short, setShort] = useState(get);
  useEffect(() => {
    const on = () => setShort(get());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return short;
}

/** Show a stage while the calling screen is up. `wide`/`tall`: where the subject sits for each layout. */
export function useMenuStage(
  stage: MenuStage,
  opts: { hero?: HeroClass | null; quest?: number | null; marks?: QuestMark[]; wide?: [number, number]; tall?: [number, number] } = {}
) {
  const tall = useTall();
  const shift = (tall ? opts.tall : opts.wide) ?? [0, 0];
  const marks = opts.marks ?? [];
  const key = `${stage}|${opts.hero ?? ''}|${opts.quest ?? ''}|${marks.join(',')}|${shift.join(',')}`;
  useEffect(() => {
    menuStage.set({ stage, hero: opts.hero ?? null, quest: opts.quest ?? null, marks, shift });
    // the key holds every input
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return tall;
}

// dev pages and browser checks drive the stage by hand
if (import.meta.env.DEV) (window as unknown as { __menuStage?: typeof menuStage }).__menuStage = menuStage;
