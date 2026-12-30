// What a hero can do now, as the buttons of the action bar.
import { HEROES } from '../../content/heroes';
import { regionOfQuest } from '../../content/world/regions';
import {
  adjacentDoors,
  attackTargets,
  bashTargets,
  beltCount,
  boardOfState,
  canAct,
  canDrink,
  canSearchTraps,
  canSearchTreasure,
  canUse,
  disarmable,
  foesInSight,
  holyWaterTargets,
  interactTargets,
  type InteractKind,
  type InteractTarget,
  pieceTargets,
  questOf,
} from '../../engine/queries';
import { guardBlock, guardShoots } from '../../engine/guard';
import { skillTargets } from '../../engine/skills';
import { heroSpells } from '../../engine/spells';
import { folkNear } from '../../engine/talk';
import { tradersNear } from '../../engine/trade';
import { BELT_ITEMS, type GameState, type HeroSkillId, type HeroState } from '../../engine/types';
import { TOOL_TYPES, type ToolType } from '../../engine/types';
import { t } from '../../i18n';
import { guardTip, interactTip, skillDesc } from '../contentText';
import type { IconName } from '../forge/icons';
import { guardMoment } from './Coach';
import { keyOf } from './keys';
import { manaLine } from './Mana';

/** The list open above the action row: the spellbook or the belt. */
export type Menu = null | 'spells' | 'belt';

/** The actions the bar asks the game to do (the spellbook and the belt open its own lists). */
export type ActId = 'roll' | 'attack' | 'skill' | 'guard' | 'undo' | 'door' | 'bash' | 'use' | 'trade' | 'talk' | 'depart' | 'treasure' | 'traps' | 'drink' | 'holy' | 'end';

export interface Btn {
  id: ActId | NonNullable<Menu>;
  icon: IconName;
  label: string;
  /** Shorter label for phones. */
  short?: string;
  tip: string;
  /** Its key (none for holy water). */
  code?: string;
  enabled: boolean;
  reason?: string | null;
  show: boolean;
  /** The one clear next step (nextStep). */
  primary?: boolean;
  /** A count in the corner (belt items carried). */
  badge?: number;
  /** The count is the hero's mana. */
  mana?: boolean;
}

export type UseKind = 'helpUp' | 'kindle' | 'pray' | 'interact' | 'chandelier' | 'lever' | 'statue' | 'bridge' | 'runestone' | 'sconce' | 'picklock' | ToolType;

/** What the Use action is called for each kind of thing the engine lets a hero use (interactTargets). */
const USE_OF: Record<InteractKind, UseKind> = {
  fallen: 'helpUp',
  chest: 'interact',
  altar: 'interact',
  shrine: 'pray',
  brazier: 'kindle',
  companion: 'interact',
  chandelier: 'chandelier',
  lever: 'lever',
  statue: 'statue',
  bridge: 'bridge',
  runestone: 'runestone',
  sconce: 'sconce',
  ...(Object.fromEntries(TOOL_TYPES.map((k) => [k, k])) as Record<ToolType, ToolType>),
};

/**
 * What the Use action does with a thing the hero can use (the first of interactTargets): kindle a
 * brazier, pray at a shrine, pick a strongbox's lock, bring down a chandelier, pull a lever, shove a
 * statue, cut a bridge, work a rune stone or a sconce, or the rest (a chest, an altar, the prisoner).
 */
export function interactKind(s: GameState, target: Pick<InteractTarget, 'id' | 'kind'> | undefined): UseKind {
  if (!target) return 'interact';
  if (target.kind === 'chest' && s.chests.some((c) => c.id === target.id && c.locked)) return 'picklock';
  return USE_OF[target.kind];
}

const USE_ICON: Record<UseKind, IconName> = { helpUp: 'hand', kindle: 'flame', pray: 'candle', interact: 'hand', chandelier: 'candle', lever: 'lock', statue: 'hand', bridge: 'swords', runestone: 'rune', sconce: 'flame', picklock: 'lock',
  gong: 'hand', oil_jar: 'flame', mirror: 'candle', spring: 'hand', mana_crystal: 'rune', valve: 'hand', bookstand: 'rune', grindstone: 'swords', beast_pen: 'lock', offering: 'candle', ballista: 'bow', coffin: 'hand', bell_rope: 'hand', ladder: 'boots' };

const SKILL_ICON: Record<HeroSkillId, IconName> = { battle_cry: 'flame', rune_aegis: 'shield', pinning_shot: 'bow', ash_step: 'boots' };

/** The actions shown in a peaceful place. */
const CALM: ReadonlySet<Btn['id']> = new Set(['talk', 'trade', 'use', 'depart']);

/** Things in a room that are a matter of tactics: never pointed at. */
const TACTICAL: ReadonlySet<UseKind> = new Set<UseKind>(['chandelier', 'statue', 'bridge', ...TOOL_TYPES]);

/**
 * The one button that is lit: what most players would do next, a friend on the ground first. A step
 * that costs nothing (the roll) comes before the door, the chest and the trader beside the hero.
 */
function nextStep(s: GameState, h: HeroState, use: UseKind, shown: readonly Btn[]): Btn['id'] | undefined {
  const { rolled, moveLeft } = h.turn;
  const can = (id: Btn['id']) => shown.some((b) => b.id === id && b.enabled);
  if (use === 'helpUp' && can('use')) return 'use';
  if (can('attack')) return 'attack';
  if (guardMoment(s) && can('guard')) return 'guard';
  if (can('roll')) return 'roll';
  if (can('use') && !TACTICAL.has(use)) return 'use';
  const beside = (['door', 'trade', 'talk'] as const).find(can);
  return beside ?? (rolled != null && moveLeft === 0 && !canAct(s, h) ? 'end' : undefined);
}

/** The buttons shown for this hero, in their order. */
export function heroButtons(s: GameState, h: HeroState, canUndo: boolean): Btn[] {
  const acting = canAct(s, h);
  // belt items carried, and whether the hero may still use one this turn (the rows say why not)
  const belt = BELT_ITEMS.filter((it) => beltCount(h, it) > 0);
  const beltTotal = belt.reduce((a, it) => a + beltCount(h, it), 0);
  const beltErr = belt.map((it) => canUse(s, h, it)).every((e) => e === 'err.acted') ? 'err.acted' : null;
  // the Use action names what it does to the first thing within reach, one at hand before a chandelier farther off
  const inter = interactTargets(s, h);
  const use = interactKind(s, inter.find((o) => o.kind !== 'chandelier') ?? inter[0]);
  // foes and the powder barrels the hero could strike or shoot
  const strikes = attackTargets(s, h).length + pieceTargets(s, h).length;
  // a door next to the hero: unlocked with a key carried, or one to break down
  const doorsNear = adjacentDoors(s, h);
  const unlock = doorsNear.length > 0 && s.doors.some((d) => d.id === doorsNear[0] && d.lock !== undefined);
  const bash = bashTargets(s, h);
  const skill = HEROES[h.cls].skill;
  const skillReady = skillTargets(s, h).length > 0;
  const hasSpells = heroSpells(h).length > 0;
  const btns: Btn[] = [
    {
      id: 'roll',
      icon: 'dice',
      label: t('act.roll'),
      tip: t('tip.roll'),
      code: keyOf('roll'),
      enabled: h.turn.rolled == null && !h.turn.done,
      reason: 'err.rolled',
      // a step that can be taken back takes this place: the other actions stay where they are
      show: !canUndo,
    },
    {
      id: 'undo',
      icon: 'back',
      label: t('act.undo'),
      short: t('act.undo'),
      tip: t('tip.undo'),
      code: keyOf('undo'),
      enabled: canUndo,
      show: canUndo,
    },
    {
      id: 'attack',
      icon: 'swords',
      label: t('act.attack'),
      tip: t('tip.attack'),
      code: keyOf('attack'),
      enabled: acting && strikes > 0,
      reason: !acting ? 'err.acted' : 'err.noTarget',
      show: true,
    },
    ...(skill
      ? [
          {
            id: 'skill' as const,
            icon: SKILL_ICON[skill],
            label: t(`skill.${skill}.name`),
            short: t(`skill.${skill}.name`),
            tip: skillDesc(skill),
            code: keyOf('skill'),
            enabled: skillReady,
            reason: h.usedSkill ? 'err.skillUsed' : 'err.noTarget',
            show: true,
          },
        ]
      : []),
    {
      id: 'guard',
      icon: 'guard',
      label: t('act.guard'),
      short: t('act.short.guard'),
      tip: guardTip(guardShoots(h)),
      code: keyOf('guard'),
      enabled: guardBlock(s, h) == null,
      reason: guardBlock(s, h),
      // a story's first quest keeps it for its first foe: one new thing at a time
      show: regionOfQuest(s.questId)?.chapters[0].id !== s.questId || foesInSight(s) || s.monsters.some((m) => !m.alive),
    },
    {
      id: 'spells',
      icon: 'rune',
      label: t('act.spells'),
      tip: `${t('tip.spells')} ${manaLine(h)}`,
      code: keyOf('spells'),
      // always open to read: each spell says why it cannot be cast
      enabled: hasSpells,
      show: hasSpells,
      badge: h.mana,
      mana: true,
    },
    {
      id: 'door',
      icon: 'door',
      label: unlock ? t('act.unlock') : t('act.door'),
      short: unlock ? t('act.short.unlock') : t('act.short.door'),
      tip: unlock ? t('tip.unlock') : t('tip.door'),
      code: keyOf('door'),
      enabled: doorsNear.length > 0,
      show: doorsNear.length > 0,
    },
    {
      id: 'bash',
      icon: 'boots',
      label: t('act.bash'),
      tip: t('tip.bash'),
      code: keyOf('bash'),
      enabled: bash.length > 0,
      show: bash.length > 0,
    },
    {
      id: 'use',
      icon: !inter.length ? 'hand' : USE_ICON[use],
      label: !inter.length ? t('act.disarm') : t(`act.${use}`),
      short: !inter.length ? t('act.short.disarm') : use === 'lever' || use === 'bridge' ? t(`act.short.${use}`) : undefined,
      tip: !inter.length ? t('tip.disarm') : interactTip(use),
      code: keyOf('use'),
      enabled: acting && (inter.length > 0 || disarmable(s, h).length > 0),
      show: inter.length > 0 || disarmable(s, h).length > 0,
    },
    {
      id: 'trade',
      icon: 'coin',
      label: t('act.trade'),
      short: t('act.short.trade'),
      tip: t('tip.trade'),
      code: keyOf('trade'),
      enabled: true,
      show: tradersNear(s, boardOfState(s), h).length > 0,
    },
    {
      id: 'talk',
      icon: 'speech',
      label: t('act.talk'),
      tip: t('tip.talk'),
      code: keyOf('talk'),
      enabled: true,
      show: folkNear(s, boardOfState(s), h).length > 0,
    },
    {
      id: 'treasure',
      icon: 'chest',
      label: t('act.treasure'),
      short: t('act.short.treasure'),
      tip: t('tip.treasure'),
      code: keyOf('treasure'),
      enabled: canSearchTreasure(s, h) == null,
      reason: canSearchTreasure(s, h),
      show: true,
    },
    {
      id: 'traps',
      icon: 'search',
      label: t('act.traps'),
      short: t('act.short.traps'),
      tip: t('tip.traps'),
      code: keyOf('traps'),
      enabled: canSearchTraps(s, h) == null,
      reason: canSearchTraps(s, h),
      show: true,
    },
    {
      id: 'drink',
      icon: 'flask',
      label: `${t('act.drink')} ×${h.draughts}`,
      tip: t('tip.drink'),
      code: keyOf('drink'),
      enabled: canDrink(s, h),
      reason: h.draughts <= 0 ? 'err.noDraught' : 'err.fullBody',
      show: h.draughts > 0,
    },
    {
      id: 'holy',
      icon: 'droplet',
      label: `${t('act.holyWater')} ×${h.holyWater}`,
      short: `${t('act.short.holy')} ×${h.holyWater}`,
      tip: t('tip.holyWater'),
      enabled: acting && holyWaterTargets(s, h).length > 0,
      show: h.holyWater > 0 && holyWaterTargets(s, h).length > 0,
    },
    {
      id: 'belt',
      icon: 'belt',
      label: t('act.belt'),
      tip: t('tip.belt'),
      code: keyOf('belt'),
      enabled: beltErr == null,
      reason: beltErr,
      show: beltTotal > 0,
      badge: beltTotal,
    },
    {
      id: 'end',
      icon: 'hourglass',
      label: t('act.end'),
      short: t('act.short.end'),
      tip: t('tip.end'),
      code: keyOf('end'),
      enabled: true,
      show: true,
    },
  ];
  // in a peaceful place there is nobody to fight and nothing to search: only what one does in a village
  const calm = questOf(s).peaceful;
  if (calm) btns.push({ id: 'depart', icon: 'boots', label: t('act.depart'), tip: t(questOf(s).world ? 'tip.depart' : 'tip.departOn'), enabled: true, show: true });
  const shown = btns.filter((b) => b.show && (!calm || CALM.has(b.id)));
  const next = nextStep(s, h, use, shown);
  return shown.map((b) => (b.id === next ? { ...b, primary: true } : b));
}
