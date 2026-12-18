// Text for content entries whose numbers come from the data (never hard-coded in a translation).
import { DREAD } from '../content/dread';
import { BELT_NUMBERS, DRAUGHT_HEAL } from '../content/items';
import { HEROES } from '../content/heroes';
import { SPELLS, SPELL_NUMBERS } from '../content/spells';
import { TRINKET } from '../content/trinkets';
import { ELITE } from '../content/elites';
import { BEHAVIOUR, PIECE } from '../content/pieces';
import { COLLAPSE } from '../content/collapse';
import { QUESTS } from '../content/quests';
import { ROOM, ROOM_WEIGHTS, type EventCardId } from '../content/events';
import { TERRAIN } from '../content/terrain';
import type { BeltItem, Biome, EliteTrait, HeroClass, ItemId, MonsterType, PieceType, RoomKind, SpellId, Terrain, TrinketId } from '../engine/types';
import { getLang, t, type Lang } from '../i18n';
import type { Tone } from './chronicle';
import type { UseKind } from './hud/ActionBar';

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

interface BeltUi {
  /** The inventory button's verb. */
  verb: 'inv.throw' | 'inv.read' | 'inv.burn';
  /** What it is used on: the hero (at once), a foe (a lone one is taken at once) or a tile picked on the board. */
  aim: 'self' | 'foe' | 'tile';
  /** The chronicle's colour for its use. */
  tone: Tone;
  /** Its rule in one line, its numbers from BELT_NUMBERS. */
  rule(): string;
  /** The words for "nothing to use it on", when the item has its own. */
  noTarget?: string;
}

/** How the interface shows and aims each belt item (a new item must say). */
export const BELT_UI: Record<BeltItem, BeltUi> = {
  fire_flask: {
    verb: 'inv.throw',
    aim: 'tile',
    tone: 'combat',
    rule: () => t('tip.belt.fire_flask', { range: BELT_NUMBERS.flaskRange, n: BELT_NUMBERS.flaskDamage, size: BELT_NUMBERS.flaskRadius * 2 + 1 }),
  },
  smoke_bomb: { verb: 'inv.throw', aim: 'self', tone: 'info', rule: () => t('tip.belt.smoke_bomb', { n: BELT_NUMBERS.smokeRadius }) },
  // lantern oil has no foe to miss: the tide is low
  lantern_oil: { verb: 'inv.burn', aim: 'self', tone: 'magic', rule: () => t('tip.belt.lantern_oil', { n: -DREAD.oil }), noTarget: 'err.noTide' },
  ember_scroll: { verb: 'inv.read', aim: 'foe', tone: 'magic', rule: () => t('tip.belt.ember_scroll', { n: BELT_NUMBERS.scrollDice }) },
};

export const beltRule = (id: BeltItem) => BELT_UI[id].rule();

/** Why a belt item cannot be used, worded for the item. */
export function beltError(id: BeltItem, err: string): string {
  return err === 'err.noTarget' ? (BELT_UI[id].noTarget ?? err) : err;
}

/** Whether each dungeon event card helps the company, hinders it, or does nothing (a new card must say). */
const EVENT_TONE: Record<EventCardId, 'good' | 'bad' | 'quiet'> = {
  quiet: 'quiet',
  gust: 'bad',
  tremor: 'bad',
  second_wind: 'good',
  merchant_gift: 'good',
  omen_of_light: 'good',
  restless_dead: 'bad',
  collapse: 'bad',
  sentries: 'bad',
  whispers: 'bad',
  lights_out: 'bad',
  mine_cart: 'bad',
  lost_lantern: 'good',
  vent_rumble: 'bad',
  bellows: 'bad',
  rising_water: 'bad',
  cold_water: 'bad',
  kings_voice: 'bad',
  hollow_procession: 'bad',
  grave_mist: 'bad',
  restless_graves: 'bad',
  rockfall: 'bad',
  echoes: 'bad',
  swell: 'bad',
  undertow: 'bad',
  quake: 'bad',
  falling_masonry: 'bad',
};
export const eventIsGood = (card: EventCardId) => EVENT_TONE[card] === 'good';
export const eventIsQuiet = (card: EventCardId) => EVENT_TONE[card] === 'quiet';

/** Event cards the chronicle tells with their description: no other line tells their effect. */
export const EVENT_TOLD_BY_DESC: ReadonlySet<EventCardId> = new Set<EventCardId>(['quiet', 'kings_voice', 'whispers', 'cold_water', 'undertow']);

/** Whether each kind of room surprise helps the company (a new kind must say). */
const ROOM_GOOD: Record<RoomKind, boolean> = { ambush: false, omen: false, shrine: true, cache: true, reliquary: true };
export const roomIsGood = (kind: RoomKind) => ROOM_GOOD[kind];

export function heroAbility(cls: HeroClass): string {
  return t(`hero.${cls}.ability`, { n: HEROES[cls].bow ?? 0 });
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

/** The Use button's rule for what it would do. */
export function interactTip(use: UseKind): string {
  if (use === 'kindle') return t('tip.kindle', { n: -DREAD.kindle, r: DREAD.kindleLight });
  if (use === 'pray') return t('tip.pray', { heal: ROOM.shrineHeal, n: -DREAD.shrine });
  if (use === 'chandelier') return t('tip.chandelier', { n: PIECE.chandelierDamage });
  if (use === 'interact') return t('tip.interact');
  return t(`tip.${use}`);
}

/** A terrain's rule, its numbers from content/terrain.ts and content/dread.ts. */
export function terrainRule(k: Terrain): string {
  if (k === 'water' || k === 'rubble') return t('help.terrain.rough', { n: TERRAIN.roughCost });
  if (k === 'embers') return t('help.terrain.embers', { n: TERRAIN.embersDamage });
  if (k === 'dark') return t('help.terrain.dark', { n: TERRAIN.darkSight, r: DREAD.kindleLight });
  return t('help.terrain.chasm');
}

/** A room surprise's outcome, its numbers from content/events.ts and content/dread.ts. */
export function roomRule(k: (typeof ROOM_WEIGHTS)[number][0]): string {
  if (k === 'omen') return t('help.rooms.omen', { n: ROOM.omen });
  if (k === 'shrine') return t('help.rooms.shrine', { heal: ROOM.shrineHeal, n: -DREAD.shrine });
  if (k === 'cache') return t('help.rooms.cache', { min: ROOM.cacheMin, max: ROOM.cacheMin + ROOM.cacheStep * ROOM.cacheSteps });
  if (k === 'reliquary') return t('help.rooms.reliquary', { n: TRINKET.offer });
  return t(`help.rooms.${k}`);
}

/** A place's rule, its numbers from the content (the drowned quarter's rising water, the collapse). */
export function placeRule(k: Biome): string {
  if (k === 'sunken') {
    const rise = QUESTS.find((q) => q.biome === 'sunken')?.triggers?.find((x) => x.flood && x.when.kind === 'every');
    const every = rise?.when.kind === 'every' ? rise.when : null;
    return t('help.place.sunken.body', {
      every: every?.n ?? 0,
      from: every?.from ?? every?.n ?? 0,
      spread: rise?.flood?.spread ?? 0,
      n: rise?.flood?.chill ?? 0,
      cost: TERRAIN.roughCost,
    });
  }
  if (k === 'ruin') return t('help.place.ruin.body', { band: COLLAPSE.band, safe: COLLAPSE.safe, n: COLLAPSE.tumbleDamage });
  return t(`help.place.${k}.body`);
}
