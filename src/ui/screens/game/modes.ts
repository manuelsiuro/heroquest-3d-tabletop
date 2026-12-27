// Target modes: the player chose an action that needs a pick on the board (a foe to strike, a
// tile to burn…). One table says, for each mode, what can be picked, whether a tap picks the tile
// under it or a figure, and the action a pick makes; the highlights, the taps and the action
// bar's prompt all read it.
import type { FindId } from '../../../content/finds/finds';
import { findTargets, onlyHolds, useRule } from '../../../engine/finds/targets';
import { HEROES } from '../../../content/heroes';
import { SKILLS } from '../../../content/skills';
import { SPELLS } from '../../../content/spells';
import { attackTargets, beltTargets, holyWaterTargets, pieceTargets } from '../../../engine/queries';
import { skillTargets } from '../../../engine/skills';
import { spellTargets } from '../../../engine/spells';
import type { Action, BeltItem, GameState, HeroSkillId, HeroState, SpellId } from '../../../engine/types';
import { BELT_UI } from '../../contentText';

export type Mode = null | { kind: 'attack' } | { kind: 'spell'; spell: SpellId } | { kind: 'holy' } | { kind: 'belt'; item: BeltItem } | { kind: 'find'; find: FindId } | { kind: 'skill'; skill: HeroSkillId };
type Picking = NonNullable<Mode>;
type ModeOf<K extends Picking['kind']> = Extract<Picking, { kind: K }>;

/** Targets are figure ids, or board tiles written as their index. */
export const isTileTarget = (id: string) => /^\d+$/.test(id);

/** A tile target's square on a board `w` wide. */
const tileXY = (id: string, w: number) => ({ x: Number(id) % w, y: Math.floor(Number(id) / w) });

interface ModeRule<M extends Picking> {
  /** What the hero can pick. */
  targets(s: GameState, h: HeroState, m: M): string[];
  /** A tap picks the tile under it (else the figure tapped). */
  tile(m: M): boolean;
  /** The action a pick makes; `w` is the board's width. */
  action(m: M, target: string, w: number): Action;
}

const MODES: { [K in Picking['kind']]: ModeRule<ModeOf<K>> } = {
  // foes, and the powder barrels the hero could strike or shoot (a barrel is picked by its tile, see pick.ts)
  attack: {
    targets: (s, h) => [...attackTargets(s, h).map((m) => m.id), ...pieceTargets(s, h)],
    tile: () => false,
    action: (_, target) => ({ a: 'attack', target }),
  },
  holy: {
    targets: (s, h) => holyWaterTargets(s, h),
    tile: () => false,
    action: (_, target) => ({ a: 'holyWater', target }),
  },
  spell: {
    targets: (s, h, m) => spellTargets(s, h, m.spell),
    tile: (m) => SPELLS[m.spell].target === 'tile',
    action: (m, target, w) => (isTileTarget(target) ? { a: 'cast', spell: m.spell, ...tileXY(target, w) } : { a: 'cast', spell: m.spell, target }),
  },
  skill: {
    targets: (s, h, m) => (HEROES[h.cls].skill === m.skill ? skillTargets(s, h) : []),
    tile: (m) => SKILLS[m.skill].target === 'tile',
    action: (_, target, w) => (isTileTarget(target) ? { a: 'skill', ...tileXY(target, w) } : { a: 'skill', target }),
  },
  belt: {
    targets: (s, h, m) => beltTargets(s, h, m.item),
    tile: (m) => BELT_UI[m.item].aim === 'tile',
    action: (m, target, w) => (isTileTarget(target) ? { a: 'use', item: m.item, ...tileXY(target, w) } : { a: 'use', item: m.item, target }),
  },
  find: {
    targets: (s, h, m) => findTargets(s, h, m.find),
    tile: (m) => useRule(m.find)?.aim === 'tile',
    action: (m, target, w) => (isTileTarget(target) ? { a: 'useFind', find: m.find, ...tileXY(target, w) } : { a: 'useFind', find: m.find, target }),
  },
};

/** What was picked only holds its target: a boss that shakes holds off is none. */
export const modeHolds = (m: Picking): boolean =>
  (m.kind === 'spell' && Boolean(SPELLS[m.spell].holds)) || (m.kind === 'belt' && m.item === 'snare_net') || (m.kind === 'find' && onlyHolds(useRule(m.find)!));

const rule = (m: Picking) => MODES[m.kind] as ModeRule<Picking>;

export const modeTargets = (s: GameState, h: HeroState, m: Picking) => rule(m).targets(s, h, m);
export const modePicksTile = (m: Picking) => rule(m).tile(m);
export const modeAction = (m: Picking, target: string, w: number) => rule(m).action(m, target, w);
