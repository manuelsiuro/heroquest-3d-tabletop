// Text for content entries whose numbers come from the data (never hard-coded in a translation).
import { DREAD } from '../content/dread';
import { BELT_NUMBERS, DRAUGHT_HEAL } from '../content/items';
import { HEROES } from '../content/heroes';
import { SPELLS, SPELL_NUMBERS } from '../content/spells';
import { TRINKET } from '../content/trinkets';
import { ELITE } from '../content/elites';
import { BEHAVIOUR, PIECE } from '../content/pieces';
import type { BeltItem, EliteTrait, HeroClass, ItemId, MonsterType, Objective, PieceType, SpellId, TrinketId } from '../engine/types';
import { getLang, t, type Lang } from '../i18n';

export function spellDesc(id: SpellId): string {
  const s = SPELLS[id];
  const n =
    id === 'kindle'
      ? SPELL_NUMBERS.kindleDice
      : id === 'glacial_ward'
        ? SPELL_NUMBERS.wardDice
        : id === 'tailwind'
          ? SPELL_NUMBERS.tailwindSteps
          : id === 'gale'
            ? SPELL_NUMBERS.galePush
            : id === 'chain_lightning'
              ? SPELL_NUMBERS.chainJump
              : (s.heal ?? 0);
  return t(`spell.${id}.desc`, { dice: s.dice ?? 0, n });
}

export function itemDesc(id: ItemId): string {
  return t(`item.${id}.desc`, { n: DRAUGHT_HEAL });
}

/** A belt item's rule in one line, its numbers from BELT_NUMBERS. */
export function beltRule(id: BeltItem): string {
  const N = BELT_NUMBERS;
  if (id === 'fire_flask') return t('tip.belt.fire_flask', { range: N.flaskRange, n: N.flaskDamage, size: N.flaskRadius * 2 + 1 });
  if (id === 'smoke_bomb') return t('tip.belt.smoke_bomb', { n: N.smokeRadius });
  if (id === 'lantern_oil') return t('tip.belt.lantern_oil', { n: -DREAD.oil });
  return t('tip.belt.ember_scroll', { n: N.scrollDice });
}

/** Why a belt item cannot be used, worded for the item (lantern oil has no foe to miss: the tide is low). */
export function beltError(id: BeltItem, err: string): string {
  return id === 'lantern_oil' && err === 'err.noTarget' ? 'err.noTide' : err;
}

/** Dungeon event cards that help the company (the others hinder it, or do nothing). */
const GOOD_EVENTS: string[] = ['second_wind', 'merchant_gift', 'omen_of_light', 'lost_lantern'];
export const eventIsGood = (card: string) => GOOD_EVENTS.includes(card);

export function heroAbility(cls: HeroClass): string {
  return t(`hero.${cls}.ability`, { n: HEROES[cls].bow ?? 0 });
}

export function objectiveText(questId: string, _o: Objective): string {
  return t(`quest.${questId}.goal`);
}

/** A share as a percentage; French sets a narrow no-break space before %. */
export const percent = (p: number, lang: Lang = getLang()) => `${Math.round(p * 100)}${lang === 'fr' ? '\u202f' : ''}%`;

/** A trinket's rule in one line, its numbers from TRINKET. */
export function trinketRule(id: TrinketId): string {
  const T = TRINKET;
  const n: Record<TrinketId, number> = {
    wayfarer_buckle: T.buckleMove,
    bloodstone: T.bloodstoneHeal,
    owl_lens: T.owlRange,
    iron_knot: T.knotDice,
    cinder_ring: T.ringPierce,
    gamblers_coin: 0,
    ward_sigil: T.sigilBody,
    hunters_fang: T.fangDice,
    lantern_shard: -T.shardTide,
    quickdraw_glove: T.gloveDice,
  };
  return t(`tip.trinket.${id}`, { n: n[id], pct: percent(T.coinShare) });
}

/** An elite trait's rule, its number from ELITE. */
export function eliteRule(trait: EliteTrait): string {
  const n = { burning: ELITE.burningDamage, armoured: ELITE.armouredDef, swift: ELITE.swiftMove, vampiric: ELITE.vampiricHeal }[trait];
  return t(`tip.elite.${trait}`, { n });
}

/** What a thing in a room does, its numbers from PIECE. */
export function pieceRule(type: PieceType): string {
  if (type === 'barrel') return t('help.piece.barrel', { n: PIECE.barrelRadius, dmg: PIECE.barrelDamage });
  if (type === 'chandelier') return t('help.piece.chandelier', { n: PIECE.chandelierRange, dmg: PIECE.chandelierDamage });
  return t(`help.piece.${type}`);
}

/** Monsters with ways of their own (BEHAVIOUR's numbers); null for the others. */
export function foeBehaviour(type: MonsterType): string | null {
  if (type === 'skeleton') return t('help.foe.skeleton', { n: BEHAVIOUR.riseBody });
  if (type === 'ghoul') return t('help.foe.ghoul');
  if (type === 'hound') return t('help.foe.hound', { n: BEHAVIOUR.packDice });
  if (type === 'cultist') return t('help.foe.cultist', { n: BEHAVIOUR.ritualTide, pct: percent(BEHAVIOUR.ritualChance), max: BEHAVIOUR.ritualsMax });
  return null;
}
