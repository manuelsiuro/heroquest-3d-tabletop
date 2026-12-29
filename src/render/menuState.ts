// What the menu screens and the menu scene (title.ts) say to each other: plain data, for screens without the scene too.
import type { RegionId } from '../content/world/region';
import type { HeroClass } from '../engine/types';

/** `gate`: the title's own view, over the gulf at the city. */
export type MenuStage = 'gate' | 'company' | 'map';
export type QuestMark = 'locked' | 'open' | 'done';

/** What the menu screens ask the scene to show. */
export interface MenuState {
  stage: MenuStage;
  /** The hero the company shot is on (null: the whole company). */
  hero: HeroClass | null;
  /** The quest marker the war table shot leans to (index in campaign order). */
  quest: number | null;
  /** One mark per quest, in campaign order. */
  marks: QuestMark[];
  /** The land whose map lies on the war table, and where the company stands. */
  land: RegionId;
  /** Where the subject sits on screen, as a fraction from the centre (x right, y down). */
  shift: [number, number];
}

export const INITIAL_MENU_STATE: MenuState = { stage: 'gate', hero: null, quest: null, marks: [], land: 'vale', shift: [0, 0] };
