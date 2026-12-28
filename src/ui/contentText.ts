// Text for content entries whose numbers come from the data (never hard-coded in a translation).
import { signatureText, traitLines } from './creatureText';
import { DREAD } from '../content/dread';
import { BELT_NUMBERS, DRAUGHT_HEAL, HOLY_WATER_BOSS_DAMAGE } from '../content/items';
import { HEROES } from '../content/heroes';
import { BEHAVIOUR, MONSTERS } from '../content/monsters';
import { SPELLS, SPELL_NUMBERS } from '../content/spells';
import { SKILL } from '../content/skills';
import { DOWNED } from '../content/downed';
import { TRINKET } from '../content/trinkets';
import { LOCK } from '../content/chests';
import { TALENT } from '../content/growth';
import { GUARD } from '../content/guard';
import { ELITE } from '../content/elites';
import { PIECE, TOOL } from '../content/pieces';
import { TRAP, TRAPS } from '../content/traps';
import { COLLAPSE } from '../content/collapse';
import { QUESTS } from '../content/quests';
import { EVENT_CARDS, EVENTS, ROOM, ROOM_WEIGHTS, type EventCardId } from '../content/events';
import { DIFFICULTY_DEFS } from '../content/difficulty';
import { TERRAIN } from '../content/terrain';
import { TALENTS, TOOL_TYPES, type ToolType, type TrapType, type BeltItem, type Biome, type Difficulty, type EliteTrait, type Gain, type HeroClass, type HeroSkillId, type ItemId, type MonsterType, type PieceType, type RiseStat, type RoomKind, type SpellId, type TalentId, type Terrain, type TrinketId } from '../engine/types';
import { getLang, hasKey, t, type Lang } from '../i18n';
import type { FolkId } from '../content/world/folk';
import type { Tone } from './chronicle';
import type { UseKind } from './hud/heroButtons';

/** The number a spell's text quotes, when it is neither its dice nor what it heals. */
const SPELL_N: Partial<Record<SpellId, number>> = {
  kindle: SPELL_NUMBERS.kindleDice,
  glacial_ward: SPELL_NUMBERS.wardDice,
  tailwind: SPELL_NUMBERS.tailwindSteps,
  gale: SPELL_NUMBERS.galePush,
  chain_lightning: SPELL_NUMBERS.chainJump,
  verdant_veil: SPELL_NUMBERS.veilWard,
  coalfield: TERRAIN.embersDamage,
  rallying_blaze: SPELL_NUMBERS.rallyDice,
};

export function spellDesc(id: SpellId): string {
  const s = SPELLS[id];
  return t(`spell.${id}.desc`, { dice: s.dice ?? 0, n: SPELL_N[id] ?? s.heal ?? s.hurt ?? s.rend ?? s.leap ?? s.radius ?? 0, reach: s.radius ?? 0 });
}

/** What a difficulty changes, in plain words. */
export function difficultyDesc(d: Difficulty): string {
  const r = DIFFICULTY_DEFS[d];
  const pay = Math.round((r.rewardMult - 1) * 100);
  return t(`difficulty.${d}.desc`, { body: r.heroBodyBonus, down: r.downRounds, dread: r.startDread, less: -pay, more: pay, foes: Math.round((1 - r.foeShare) * 100) });
}

export function itemDesc(id: ItemId): string {
  return t(`item.${id}.desc`, { n: DRAUGHT_HEAL, boss: HOLY_WATER_BOSS_DAMAGE });
}

interface BeltUi {
  /** The inventory button's verb. */
  verb: 'inv.throw' | 'inv.read' | 'inv.burn' | 'inv.apply' | 'inv.drink' | 'inv.scatter' | 'inv.light';
  /** What it is used on: the hero (at once), a foe or an ally (a lone one is taken at once) or a tile picked on the board. */
  aim: 'self' | 'foe' | 'ally' | 'tile';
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
  // the rarer ones
  poultice: { verb: 'inv.apply', aim: 'self', tone: 'treasure', rule: () => t('tip.belt.poultice', { n: BELT_NUMBERS.poulticeHeal }), noTarget: 'err.noWounded' },
  glare_powder: { verb: 'inv.throw', aim: 'self', tone: 'magic', rule: () => t('tip.belt.glare_powder'), noTarget: 'err.noFoeNear' },
  warding_salt: { verb: 'inv.scatter', aim: 'self', tone: 'magic', rule: () => t('tip.belt.warding_salt', { n: BELT_NUMBERS.saltWard }) },
  cave_flare: { verb: 'inv.light', aim: 'self', tone: 'info', rule: () => t('tip.belt.cave_flare', { n: BELT_NUMBERS.flareReach }) },
  snare_net: { verb: 'inv.throw', aim: 'foe', tone: 'combat', rule: () => t('tip.belt.snare_net', { n: BELT_NUMBERS.netRange }) },
  bull_tonic: { verb: 'inv.drink', aim: 'self', tone: 'combat', rule: () => t('tip.belt.bull_tonic', { n: BELT_NUMBERS.tonicDice }), noTarget: 'err.tonicTaken' },
  mana_vial: { verb: 'inv.drink', aim: 'ally', tone: 'magic', rule: () => t('tip.belt.mana_vial', { n: BELT_NUMBERS.vialMana }), noTarget: 'err.manaFull' },
  mana_elixir: { verb: 'inv.drink', aim: 'ally', tone: 'magic', rule: () => t('tip.belt.mana_elixir'), noTarget: 'err.manaFull' },
};

export const beltRule = (id: BeltItem) => BELT_UI[id].rule();

/** Why a belt item cannot be used, worded for the item. */
export function beltError(id: BeltItem, err: string): string {
  return err === 'err.noTarget' ? (BELT_UI[id].noTarget ?? err) : err;
}

/** The numbers each event card's text shows, from content/events.ts (a card with none is left out). */
const EVENT_NUMBERS: Partial<Record<EventCardId, Record<string, number>>> = {
  gust: { n: EVENTS.gust },
  tremor: { n: EVENTS.tremor },
  second_wind: { n: EVENTS.secondWind },
  omen_of_light: { n: -EVENTS.omen },
  collapse: { n: EVENTS.collapse },
  sentries: { n: EVENTS.sentries },
  whispers: { n: EVENTS.whispers },
  lights_out: { n: EVENTS.lightsOut },
  mine_cart: { n: EVENTS.cartDamage },
  vent_rumble: { n: EVENTS.vents, dmg: EVENTS.ventDamage },
  bellows: { n: EVENTS.bellowsDread, tiles: EVENTS.bellows },
  rising_water: { n: EVENTS.risingWater },
  cold_water: { n: EVENTS.coldWater },
  kings_voice: { n: EVENTS.kingsVoice },
  hollow_procession: { n: EVENTS.procession },
  grave_mist: { n: EVENTS.graveMist },
  restless_graves: { n: EVENTS.restlessGraves },
  rockfall: { n: EVENTS.rockfall },
  echoes: { n: EVENTS.echoes },
  swell: { n: EVENTS.swell },
  undertow: { n: EVENTS.undertow },
  quake: { n: EVENTS.quake },
  falling_masonry: { n: EVENTS.masonry, dmg: EVENTS.masonryDamage },
};
export const eventDescParams = (card: EventCardId) => EVENT_NUMBERS[card];
/** An event card's text, its numbers filled in. */
export const eventDesc = (card: EventCardId) => t(`event.${card}.desc`, EVENT_NUMBERS[card]);

const toneOf = (card: EventCardId) => EVENT_CARDS.find((c) => c.id === card)?.tone;
export const eventIsGood = (card: EventCardId) => toneOf(card) === 'good';
export const eventIsQuiet = (card: EventCardId) => toneOf(card) === 'quiet';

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
    magpie_charm: 0,
    picklock_ring: LOCK.ringBonus,
    herb_pouch: T.herbHeal,
    thorn_band: T.thornDamage,
  };
  return t(`tip.trinket.${id}`, { n: n[id], pct: percent(id === 'magpie_charm' ? T.magpieShare : T.coinShare) });
}

/** A talent's number (0: it has none), from TALENT. */
const TALENT_N: Record<TalentId, number> = {
  blood_rush: TALENT.rushHeal,
  iron_hide: TALENT.hideDice,
  rune_breaker: TALENT.breakerDice,
  stoneward: TALENT.stoneWard,
  keen_eye: TALENT.eyeDice,
  fleetfoot: 0,
  deep_well: TALENT.wellDice,
  echo: 0,
  last_stand: TALENT.standBody,
  vanguard: TALENT.vanguardWard,
  field_medic: TALENT.medicBody,
  wide_aegis: TALENT.aegisReach,
  pathfinder: TALENT.pathRange,
  barbed_shot: TALENT.barbDamage,
  ash_robe: TALENT.robeDice,
  cinder_step: TALENT.cinderDamage,
  first_blood: TALENT.firstDice,
  hard_edge: TALENT.pierce,
  reaping: 0,
  hold_the_line: 0,
  living_wall: TALENT.stoneWard,
  grudge: TALENT.grudgeDice,
  cracked_plate: TALENT.crackDice,
  aftershock: TALENT.shockDamage,
  steady_aim: TALENT.steadyDice,
  needle_point: TALENT.pierce,
  second_arrow: 0,
  hobble: 0,
  afterburn: TALENT.burnDamage,
  wildfire: TALENT.wildDamage,
  heavy_words: TALENT.wordsDice,
  ash_walker: TALENT.walkRounds,
};

export const isTalent = (g: Gain | RiseStat): g is TalentId => (TALENTS as readonly string[]).includes(g);

/** A level gain's name key: `talent.<id>` or `gain.<id>`. */
export const gainKey = (g: Gain): string => (isTalent(g) ? `talent.${g}` : `gain.${g}`);

/** A level gain's name: "+1 attack die", "Blood Rush". */
export const gainName = (g: Gain): string => t(gainKey(g));

/** A level gain's rule in one line (a talent's numbers from TALENT). */
export const gainRule = (g: Gain): string => (isTalent(g) ? t(`talent.${g}.desc`, { n: TALENT_N[g] }) : t(`gain.${g}.desc`));

/** An elite trait's rule, its number from ELITE. */
export function eliteRule(trait: EliteTrait): string {
  const n = { burning: ELITE.burningDamage, armoured: ELITE.armouredDef, swift: ELITE.swiftMove, vampiric: ELITE.vampiricHeal }[trait];
  return t(`tip.elite.${trait}`, { n });
}

/** What a trap does, its numbers from TRAPS and TRAP. */
export function trapRule(type: TrapType): string {
  const { damage = 0, dice = 0, ail } = TRAPS[type];
  const more: Partial<Record<TrapType, Record<string, number>>> = {
    alarm: { r: TRAP.alarmRange },
    boulder: { r: TRAP.boulderRoll },
    drain: { n: TRAP.drainMana, dmg: TRAP.drainHurt },
    lodestone: { r: TRAP.pull },
  };
  return t(`help.trap.${type}`, { n: damage || dice || (ail?.[2] ?? 0), ...more[type] });
}

const isTool = (k: string): k is ToolType => (TOOL_TYPES as readonly string[]).includes(k);

/** The numbers a tool's rule quotes, from TOOL. */
const toolNumbers = (k: ToolType): Record<string, number | string> =>
  ({
    gong: { r: TOOL.gongRange },
    oil_jar: { n: TOOL.oilTiles, dmg: TERRAIN.oilDamage },
    mirror: {},
    spring: { n: TOOL.springHeal },
    mana_crystal: { n: TOOL.crystalMana },
    valve: { r: TOOL.steamReach, dmg: TOOL.steamDamage },
    bookstand: { r: TOOL.bookReach, n: TOOL.bookTide },
    grindstone: { n: TOOL.whetDice },
    beast_pen: {},
    offering: { gold: TOOL.offeringGold, n: TOOL.offeringWard },
    ballista: { n: TOOL.ballistaDice, r: TOOL.ballistaRange },
    coffin: { gold: TOOL.coffinGold, pct: percent(TOOL.coffinLuck) },
    bell_rope: {},
    ladder: {},
  })[k];

/** What a thing in a room does, its numbers from PIECE. */
export function pieceRule(type: PieceType): string {
  if (type === 'barrel') return t('help.piece.barrel', { n: PIECE.barrelRadius, dmg: PIECE.barrelDamage });
  if (type === 'chandelier') return t('help.piece.chandelier', { n: PIECE.chandelierRange, dmg: PIECE.chandelierDamage });
  if (isTool(type)) return t(`tool.${type}`, toolNumbers(type));
  return t(`help.piece.${type}`);
}

/** Monsters with ways of their own (BEHAVIOUR's numbers); null for the others. `move`: with a lord's own move (a boss's is told apart: it changes). */
export function foeBehaviour(type: MonsterType, move = true): string | null {
  const m = MONSTERS[type];
  const rules = [
    m.rises && t('help.foe.rises', { n: BEHAVIOUR.riseBody }),
    m.lurks && t('help.foe.lurks'),
    m.pack && t('help.foe.pack', { n: BEHAVIOUR.packDice }),
    m.ritual && t('help.foe.ritual', { n: BEHAVIOUR.ritualTide, pct: percent(BEHAVIOUR.ritualChance), max: BEHAVIOUR.ritualsMax }),
    // the later monsters'
    m.webs && t('help.foe.webs', { n: BEHAVIOUR.webRange, every: BEHAVIOUR.webEvery }),
    m.phases && t('help.foe.phases'),
    m.chills && t('help.foe.chills', { n: BEHAVIOUR.chillMind, min: BEHAVIOUR.chillFloor }),
    m.knocks && t('help.foe.knocks', { n: BEHAVIOUR.slamDamage }),
    m.heavy && t('help.foe.heavy', { n: BEHAVIOUR.heavyDamage }),
    m.leads && t('help.foe.leads', { n: BEHAVIOUR.alphaDice, r: BEHAVIOUR.alphaRange }),
    // a catalogue creature's traits, and a lord's own move
    ...(m.traits ? traitLines(m.traits) : []),
    move && m.signature && signatureText(m.signature),
  ].filter(Boolean);
  return rules.length ? rules.join(' ') : null;
}

/** A class skill's rule, its numbers from SKILL. */
export function skillDesc(id: HeroSkillId): string {
  const n: Record<HeroSkillId, Record<string, number>> = {
    battle_cry: { n: SPELL_NUMBERS.kindleDice, ward: SKILL.cryWard },
    rune_aegis: { ward: SKILL.aegisWard },
    pinning_shot: { n: SKILL.pinDamage, r: SKILL.pinRange, rounds: SKILL.pinRounds },
    ash_step: { r: SKILL.stepRange, ward: SKILL.stepWard },
  };
  return t(`skill.${id}.desc`, n[id]);
}

/** What standing guard does, with a blade or (`shoots`) a bow. */
export const guardTip = (shoots: boolean): string => (shoots ? t('tip.guard.shoot', { n: GUARD.range }) : t('tip.guard'));

/** The Use button's rule for what it would do. */
export function interactTip(use: UseKind): string {
  if (use === 'kindle') return t('tip.kindle', { n: -DREAD.kindle, r: DREAD.kindleLight });
  if (use === 'pray') return t('tip.pray', { heal: ROOM.shrineHeal, n: -DREAD.shrine });
  if (use === 'helpUp') return t('tip.helpUp', { n: DOWNED.body });
  if (use === 'chandelier') return t('tip.chandelier', { n: PIECE.chandelierDamage });
  if (use === 'interact') return t('tip.interact');
  if (isTool(use)) return pieceRule(use);
  if (use === 'picklock') return t('tip.picklock', { need: LOCK.need });
  return t(`tip.${use}`);
}

/** A terrain's rule, its numbers from content/terrain.ts and content/dread.ts. */
export function terrainRule(k: Terrain): string {
  if (k === 'water' || k === 'rubble' || k === 'mud') return t('help.terrain.rough', { n: TERRAIN.roughCost });
  if (k === 'embers') return t('help.terrain.embers', { n: TERRAIN.embersDamage });
  if (k === 'dark') return t('help.terrain.dark', { n: TERRAIN.darkSight, r: DREAD.kindleLight });
  if (k === 'acid') return t('help.terrain.acid', { n: TERRAIN.acidDamage });
  if (k === 'bones') return t('help.terrain.bones', { n: TERRAIN.boneNoise });
  if (k === 'grass') return t('help.terrain.grass', { n: TERRAIN.darkSight });
  if (k === 'oil') return t('help.terrain.oil', { n: TERRAIN.oilDamage });
  if (k === 'ice' || k === 'brambles' || k === 'web') return t(`help.terrain.${k}`);
  return t(k === 'bridge' ? 'terrain.bridge.desc' : 'help.terrain.chasm');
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

/** What the company may answer a villager: words of its own, or those of an answer given in many places. */
export function replyText(folk: FolkId, node: string, reply: string, l?: Lang): string {
  const own = `talk.${folk}.${node}.${reply}`;
  return t(hasKey(own) ? own : `talk.any.${reply}`, undefined, l);
}
