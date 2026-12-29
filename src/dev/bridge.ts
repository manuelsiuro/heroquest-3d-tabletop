// Links the developer drawer (dev server only) to the running app and quest.
// The app and the game screen register here inside `import.meta.env.DEV` blocks,
// so the production build drops this module with them.

import { useSyncExternalStore } from 'react';
import type { RegionId } from '../content/world/region';
import type { Campaign } from '../engine/campaign';
import type { Ctx } from '../engine/ctx';
import type { GameState, HeroClass } from '../engine/types';
import type { PickResult, World } from '../render/scene/world';

export interface GameLink {
  state(): GameState;
  world(): World | null;
  busy(): boolean;
  /** Runs a cheat like an action (animation, chronicle, end of quest). Resolves to an error or null. */
  run(fn: (ctx: Ctx) => string | void): Promise<string | null>;
  /** Opens a delve hero's level-up choice (when one waits). */
  openLevelUp?(id: HeroClass): void;
}

export interface AppLink {
  screen(): string;
  campaign(): Campaign | null;
  setCampaign(c: Campaign): void;
  startQuest(id: string, seed?: number): void;
  /** A new company in a land (Harrow Vale when left out), as from the title. */
  newCampaign(region?: RegionId): void;
  /** To the camp, the land's map or the last choice, with this campaign. */
  go(to: 'camp' | 'vale' | 'ending', c?: Campaign): void;
}

let version = 0;
const listeners = new Set<() => void>();

export const devBridge = {
  game: null as GameLink | null,
  app: null as AppLink | null,
  /** A tap on the board goes here first while it is set (return true to swallow it). */
  pick: null as ((p: PickResult) => boolean) | null,
  /** The seed of the next quest started (then cleared). */
  nextSeed: null as number | null,
  takeSeed(): number | null {
    const s = this.nextSeed;
    this.nextSeed = null;
    return s;
  },
  changed() {
    version++;
    listeners.forEach((f) => f());
  },
};

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

/** Re-renders on any change the app or game reports. */
export function useDevBridge() {
  useSyncExternalStore(subscribe, () => version);
  return devBridge;
}
