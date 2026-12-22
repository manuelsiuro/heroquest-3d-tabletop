// What a class skill may be aimed at (content/skills.ts).

import { HEROES } from '../content/heroes';
import { SKILL } from '../content/skills';
import { leapTiles } from './leap';
import { canUseSkill, foesNear } from './queries';
import type { GameState, HeroSkillId, HeroState } from './types';

const TARGETS: Record<HeroSkillId, (s: GameState, h: HeroState) => string[]> = {
  battle_cry: (_s, h) => [h.id],
  rune_aegis: (_s, h) => [h.id],
  pinning_shot: (s, h) => foesNear(s, h.x, h.y, SKILL.pinRange).map((m) => m.id),
  ash_step: (s, h) => leapTiles(s, h, SKILL.stepRange).map(String),
};

/** Foe ids, tile indices, or the hero's own id; empty when the skill is spent or has no use here. */
export const skillTargets = (s: GameState, h: HeroState): string[] => (canUseSkill(s, h) ? TARGETS[HEROES[h.cls].skill](s, h) : []);
