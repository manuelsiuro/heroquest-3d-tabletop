import { DIFFICULTY_DEFS, difficultyOf, MAX_WOUNDS, rewardMultiplier, WOUND_HEAL_COST } from '../content/difficulty';
import { ITEMS } from '../content/items';
import { HEROES } from '../content/heroes';
import { QUESTS } from '../content/quests';
import { isDelve } from '../content/delve/spec';
import { carriedFinds } from './finds/carry';
import { carriedGrowth } from './growth';
import { addConsumable } from './party';
import { freshParty } from './state';
import { ConsumableId, Difficulty, GameState, HeroClass, ItemId, PartyHero, School, TrinketId, TrinketOffer } from './types';

export interface Campaign {
  v: 1;
  party: PartyHero[];
  /** Quest ids won, in order. */
  completed: string[];
  started: number;
  /** Difficulty mode (omitted for 'standard' so legacy saves stay unchanged). */
  difficulty?: Difficulty;
  /** Boss trinket offer waiting on Results so a reload never drops it. */
  pendingTrinket?: TrinketOffer;
}

export function newCampaign(schools?: Partial<Record<HeroClass, School[]>>, difficulty: Difficulty = 'standard'): Campaign {
  const party = freshParty();
  for (const p of party) if (schools?.[p.cls]) p.schools = schools[p.cls]!.slice();
  return { v: 1, party, completed: [], started: Date.now(), ...(difficulty !== 'standard' ? { difficulty } : {}) };
}

/**
 * Quest ids the player may start, in campaign order: every completed quest and the first one not
 * completed yet. (A save from before new quests were woven in keeps every quest it won playable.)
 */
export function unlockedQuests(c: Campaign): string[] {
  const next = QUESTS.find((q) => !c.completed.includes(q.id));
  return QUESTS.filter((q) => q === next || c.completed.includes(q.id)).map((q) => q.id);
}

/**
 * A trinket offer still waiting at the end of a won quest (a boss's often ends the quest at
 * once): the results screen asks for the choice and passes it to finishQuest. Null otherwise.
 */
export function pendingOffer(end: GameState): TrinketOffer | null {
  return end.phase === 'won' && end.offer ? end.offer : null;
}

/** Resolves a persisted boss trinket offer (equipping a valid choice or declining) and clears `pendingTrinket`. */
export function resolvePendingTrinket(c: Campaign, pick: TrinketId | null): Campaign {
  const offer = c.pendingTrinket;
  if (!offer) return c;
  const chosen = pick && offer.options.includes(pick) ? pick : null;
  const party = chosen
    ? c.party.map((h) => (h.cls === offer.hero ? { ...h, trinket: chosen } : h))
    : c.party;
  return { ...c, party, pendingTrinket: undefined };
}

/**
 * Folds a finished quest back into the campaign. A win keeps what the heroes
 * found plus the quest's reward (split between the heroes who survived);
 * a fallen hero returns for the next quest but loses the gold they carried.
 * Trinkets go with their heroes; `pick` answers an offer still pending (null
 * or absent: declined). A loss changes nothing: the party tries again as it set out.
 */
export function finishQuest(c: Campaign, end: GameState, reward: number, pick?: TrinketId | null): Campaign {
  if (end.phase !== 'won') return c;
  const offer = pendingOffer(end);
  const chosen = offer && pick && offer.options.includes(pick) ? pick : null;
  const effDiff = difficultyOf(end.difficulty ?? c.difficulty);
  const diffDef = DIFFICULTY_DEFS[effDiff];
  const mult = rewardMultiplier(effDiff, end.mutators);
  const scaledReward = mult === 1 ? reward : Math.round(reward * mult);
  const survivors = end.heroes.filter((h) => h.alive);
  const share = survivors.length ? Math.floor(scaledReward / survivors.length) : 0;
  const party: PartyHero[] = end.heroes.map((h) => {
    const prevWounds = h.wounds ?? 0;
    const wounds = diffDef.woundsOnFall && !h.alive ? Math.min(MAX_WOUNDS, prevWounds + 1) : prevWounds;
    return {
      cls: h.cls,
      gold: h.alive ? h.gold + share : 0,
      equipment: { ...h.equipment },
      draughts: h.draughts,
      holyWater: h.holyWater,
      trapKits: h.trapKits,
      belt: { ...h.belt },
      schools: h.schools.slice(),
      ...(chosen && offer!.hero === h.id ? { trinket: chosen } : h.trinket ? { trinket: h.trinket } : {}),
      ...(wounds > 0 ? { wounds } : {}),
      // a delve's experience goes down the stair with the hero (never into the campaign)
      ...withGrowth(end.questId, h),
    };
  });
  // a delve floor is not a campaign quest: its gold and finds stay, the campaign's chapters do not move
  const completed = isDelve(end.questId) || c.completed.includes(end.questId) ? c.completed : [...c.completed, end.questId];
  return { ...c, party, completed, pendingTrinket: undefined };
}

const withGrowth = (questId: string, h: PartyHero) => {
  const growth = carriedGrowth(questId, h);
  const finds = carriedFinds(questId, h);
  return { ...(growth ? { growth } : {}), ...(finds ? { finds } : {}) };
};

/** Gold cost to forge a +1 rune onto equipped weapon or body armour. */
export const RUNE_FORGE_COST = 400;
/** Gold cost to forge a caster's arcane focus (+1 attack spell die). */
export const FOCUS_FORGE_COST = 350;
export type ForgeKind = 'weaponRune' | 'armorRune' | 'focus';

/** Gold refunded (50%) when replacing gear or dropping a buckler for a two-handed weapon (including forged runes). */
export function tradeInRefund(p: PartyHero, item: ItemId): number {
  const def = ITEMS[item];
  const e = p.equipment;
  let refund = 0;
  if (def.slot === 'weapon') {
    if (e.weapon) refund += Math.floor(ITEMS[e.weapon].price / 2);
    if (e.weaponRune) refund += Math.floor((e.weaponRune * RUNE_FORGE_COST) / 2);
    if (def.twoHanded && e.shield) refund += Math.floor(ITEMS.buckler.price / 2);
  } else if (def.slot === 'body' && e.body) {
    refund += Math.floor(ITEMS[e.body].price / 2);
    if (e.armorRune) refund += Math.floor((e.armorRune * RUNE_FORGE_COST) / 2);
  }
  return refund;
}

/** Checks whether a hero may purchase a +1 weapon/armour rune or caster arcane focus. */
export function canForge(p: PartyHero, kind: ForgeKind): string | null {
  const e = p.equipment;
  if (kind === 'weaponRune') {
    if (!e.weapon) return 'shop.needWeapon';
    if (e.weaponRune) return 'shop.owned';
    return p.gold < RUNE_FORGE_COST ? 'shop.tooPoor' : null;
  }
  if (kind === 'armorRune') {
    if (!e.body) return 'shop.needArmor';
    if (e.armorRune) return 'shop.owned';
    return p.gold < RUNE_FORGE_COST ? 'shop.tooPoor' : null;
  }
  if (HEROES[p.cls].schools <= 0) return 'shop.forbidden';
  if (e.focus) return 'shop.owned';
  return p.gold < FOCUS_FORGE_COST ? 'shop.tooPoor' : null;
}

/** Purchases a forged rune or arcane focus for a hero in the campaign. */
export function forgeUpgrade(c: Campaign, cls: HeroClass, kind: ForgeKind): Campaign {
  const hero = c.party.find((h) => h.cls === cls);
  if (!hero || canForge(hero, kind)) return c;
  const cost = kind === 'focus' ? FOCUS_FORGE_COST : RUNE_FORGE_COST;
  const party = c.party.map((h) =>
    h.cls !== cls ? h : { ...h, gold: h.gold - cost, equipment: { ...h.equipment, [kind]: 1 } }
  );
  return { ...c, party };
}

export function canBuy(p: PartyHero, item: ItemId): string | null {
  const def = ITEMS[item];
  if (def.forbidden?.includes(p.cls)) return 'shop.forbidden';
  if (item === 'trap_kit' && HEROES[p.cls].runecraft) return 'shop.forbidden';
  const e = p.equipment;
  if (def.slot === 'weapon' && e.weapon === item) return 'shop.owned';
  if (def.slot === 'helm' && e.helm) return 'shop.owned';
  if (def.slot === 'shield' && e.shield) return 'shop.owned';
  if (def.slot === 'body' && e.body === item) return 'shop.owned';
  if (def.slot === 'body' && e.body === 'plate' && item === 'chain_mail') return 'shop.better';
  if (def.slot === 'shield' && e.weapon && ITEMS[e.weapon].twoHanded) return 'shop.twoHanded';
  const netCost = Math.max(0, def.price - tradeInRefund(p, item));
  if (p.gold < netCost) return 'shop.tooPoor';
  return null;
}

/** Buys an item. Replacing weapon/body armour (or dropping a buckler for a two-handed weapon) refunds 50% trade-in gold. */
export function buy(p: PartyHero, item: ItemId): PartyHero {
  if (canBuy(p, item)) return p;
  const def = ITEMS[item];
  const refund = tradeInRefund(p, item);
  const n: PartyHero = structuredClone(p);
  n.gold = n.gold - def.price + refund;
  if (def.slot === 'weapon') {
    n.equipment.weapon = item as PartyHero['equipment']['weapon'];
    delete n.equipment.weaponRune;
    if (def.twoHanded) n.equipment.shield = false;
  } else if (def.slot === 'helm') n.equipment.helm = true;
  else if (def.slot === 'shield') n.equipment.shield = true;
  else if (def.slot === 'body') {
    n.equipment.body = item as 'chain_mail' | 'plate';
    delete n.equipment.armorRune;
  } else if (def.slot === 'consumable') addConsumable(n, item as ConsumableId);
  return n;
}

/** Checks whether a hero can pay to tend one Grimdark wound in the Armory. */
export function canHealWound(p: PartyHero): string | null {
  if ((p.wounds ?? 0) <= 0) return 'shop.noWounds';
  if (p.gold < WOUND_HEAL_COST) return 'shop.tooPoor';
  return null;
}

/** Spends WOUND_HEAL_COST gold from the hero to remove one Grimdark wound. */
export function healWound(c: Campaign, cls: HeroClass): Campaign {
  const hero = c.party.find((h) => h.cls === cls);
  if (!hero || canHealWound(hero)) return c;
  const nextWounds = (hero.wounds ?? 0) - 1;
  const party = c.party.map((h) => {
    if (h.cls !== cls) return h;
    const copy: PartyHero = { ...h, gold: h.gold - WOUND_HEAL_COST };
    if (nextWounds > 0) copy.wounds = nextWounds;
    else delete copy.wounds;
    return copy;
  });
  return { ...c, party };
}

/** Transfers gold between two heroes in the company (capped to sender's purse). */
export function transferGold(c: Campaign, from: HeroClass, to: HeroClass, amount: number): Campaign {
  if (from === to || amount <= 0) return c;
  const src = c.party.find((h) => h.cls === from);
  const dst = c.party.find((h) => h.cls === to);
  if (!src || !dst) return c;
  const moved = Math.min(src.gold, Math.floor(amount));
  if (moved <= 0) return c;
  const party = c.party.map((h) => (h.cls === from ? { ...h, gold: h.gold - moved } : h.cls === to ? { ...h, gold: h.gold + moved } : h));
  return { ...c, party };
}

/** Updates a caster's chosen spell schools between quests. */
export function setHeroSchools(c: Campaign, cls: HeroClass, schools: School[]): Campaign {
  const limit = HEROES[cls].schools;
  if (limit <= 0) return c;
  const unique = [...new Set(schools)].slice(0, limit);
  if (unique.length !== limit) return c;
  const party = c.party.map((h) => (h.cls === cls ? { ...h, schools: unique } : h));
  return { ...c, party };
}

export type GearSlot = 'weapon' | 'helm' | 'shield' | 'body';

/** A copy of the hero with nothing in `slot`. */
export function unequip<T extends PartyHero>(h: T, slot: GearSlot): T {
  const n = structuredClone(h);
  if (slot === 'weapon') {
    n.equipment.weapon = undefined;
    delete n.equipment.weaponRune;
  }
  if (slot === 'helm') n.equipment.helm = false;
  if (slot === 'shield') n.equipment.shield = false;
  if (slot === 'body') {
    n.equipment.body = undefined;
    delete n.equipment.armorRune;
  }
  return n;
}

/**
 * A copy of the hero wearing `item` for free (found gear, the developer tool), with the Armory's
 * rules: it replaces what the slot held (even a better body armour); a two-handed weapon drops
 * the buckler, a buckler drops a two-handed weapon. The caller checks the class may wear it.
 */
export function wearFree<T extends PartyHero>(h: T, item: ItemId): T {
  const def = ITEMS[item];
  const clean = def.slot === 'consumable' ? h : unequip(h, def.slot);
  if (def.slot === 'shield' && clean.equipment.weapon && ITEMS[clean.equipment.weapon].twoHanded) clean.equipment.weapon = undefined;
  const bought = buy({ ...clean, gold: def.price }, item);
  return { ...bought, gold: h.gold } as T;
}
