// The bridge between the menu screens and the 3D menu scene (render/title.ts). Screens say
// what they want shown; the scene, when it exists, follows. The state outlives the scene, so
// a scene created later (or rebuilt for a new quality) starts on the right shot.
import { useEffect } from 'react';
import type { RegionId } from '../../content/world/region';
import type { HeroClass } from '../../engine/types';
import { INITIAL_MENU_STATE, type MenuStage, type MenuState, type QuestMark } from '../../render/menuState';
import type { TitleScene } from '../../render/title';
import type { RigAnim } from '../../render/types';
import { useViewport } from '../components/hooks';

let scene: TitleScene | null = null;
let state: MenuState = INITIAL_MENU_STATE;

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
const useTall = () => useViewport((w, h) => w / Math.max(1, h) < 0.9);

/** Short screens (phones on their side): less chrome around the scene. */
export const useShort = () => useViewport((_, h) => h < 520);

/** Show a stage while the calling screen is up. `wide`/`tall`: where the subject sits for each layout; `land`: the company's, whose map lies on the war table and behind the heroes (left out: Harrow Vale and its hall). */
export function useMenuStage(
  stage: MenuStage,
  opts: { hero?: HeroClass | null; quest?: number | null; marks?: QuestMark[]; land?: RegionId; wide?: [number, number]; tall?: [number, number] } = {}
) {
  const tall = useTall();
  const shift = (tall ? opts.tall : opts.wide) ?? [0, 0];
  const marks = opts.marks ?? [];
  // (the title's own view has no land: the one before it stays, or its map would be drawn again for nothing)
  const land = opts.land ?? (stage === 'gate' ? undefined : 'vale');
  const key = `${stage}|${opts.hero ?? ''}|${opts.quest ?? ''}|${marks.join(',')}|${land ?? ''}|${shift.join(',')}`;
  useEffect(() => {
    menuStage.set({ stage, hero: opts.hero ?? null, quest: opts.quest ?? null, marks, ...(land && { land }), shift });
    // the key holds every input
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return tall;
}

// dev pages and browser checks drive the stage by hand
if (import.meta.env.DEV) (window as unknown as { __menuStage?: typeof menuStage }).__menuStage = menuStage;
