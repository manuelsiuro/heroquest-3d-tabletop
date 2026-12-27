// A hero's fighting stats, worked out of the class, the gear, the finds and what is at work on them.
// Asked in play and between two quests, so nothing here knows of a game under way.

import { TALENT } from '../content/growth';
import type { FindId } from '../content/finds/finds';
import type { SetId } from '../content/finds/sets';
import { activePowers, findHas } from '../content/finds/sum';
import { HEROES } from '../content/heroes';
import { ITEMS } from '../content/items';
import { SPELL_NUMBERS } from '../content/spells';
import { TRINKET } from '../content/trinkets';
import { hasTalent, raised, statPicks } from './growth';
import type { HeroState, ItemId, MonsterState, TalentId, TrinketId } from './types';

/** What the stats read: a hero in play, or a campaign hero between quests (never kindled or warded). */
type StatHero = Pick<HeroState, 'cls' | 'equipment' | 'trinket' | 'finds'> & Partial<Pick<HeroState, 'kindled' | 'ward' | 'might' | 'growth' | 'rises' | 'talents' | 'honed' | 'body' | 'maxBody' | 'ails'>>;

/**
 * Where a stat comes from: the class base, gear, spells, the trinket. A part with `when` counts
 * only in that case (against a foe at full Body, against ranged attacks) and is not in the sum.
 */
export type StatPart = { from: 'base' | 'bow' | 'kindled' | 'might' | 'ward' | 'floor' | 'level' | 'forge_rune' | 'ail.weak' | 'ail.sunder' | 'ail.slow' | ItemId | TrinketId | TalentId | FindId | SetId; n: number; when?: 'fullBody' | 'ranged' | 'wounded' };

/** Runes on the find worn in a slot (honed for this hero's hand: engine/gear.ts). */
const honedOn = (h: Pick<StatHero, 'finds' | 'honed'>, slot: 'weapon' | 'armour'): number => (h.finds.worn[slot] && h.honed?.[h.finds.worn[slot]]) || 0;

/**
 * Each fighting stat split into its sources: the one place the stats are worked out (heroAtk,
 * heroDef, heroSpeed and heroRanged add the parts up; the inventory panel lists them). Gear counts
 * through its ItemDef ('floor' covers the minimum movement of 1).
 */
export function heroStatParts(h: StatHero): Record<'attack' | 'defence' | 'speed' | 'ranged', StatPart[]> {
  const base = HEROES[h.cls];
  // a find worn in a slot stands in for the plain piece there
  const slots = h.finds.worn;
  const w = slots.weapon ? undefined : h.equipment.weapon;
  const body = slots.armour ? undefined : h.equipment.body;
  const finds = activePowers(h);
  const add = (to: StatPart[], key: 'atk' | 'def' | 'move' | 'aim' | 'fresh' | 'guard' | 'brace', when?: StatPart['when']) => {
    for (const f of finds) if (f.powers[key]) to.push({ from: f.id, n: f.powers[key]!, ...(when ? { when } : {}) });
  };
  const attack: StatPart[] = [{ from: 'base', n: base.atk }];
  if (w && ITEMS[w].atk) attack.push({ from: w, n: ITEMS[w].atk! });
  if (w && h.equipment.weaponRune) attack.push({ from: 'forge_rune', n: h.equipment.weaponRune });
  const edge = honedOn(h, 'weapon');
  if (edge) attack.push({ from: 'forge_rune', n: edge });
  if (h.kindled) attack.push({ from: 'kindled', n: SPELL_NUMBERS.kindleDice });
  if (h.trinket === 'hunters_fang') attack.push({ from: 'hunters_fang', n: TRINKET.fangDice, when: 'fullBody' });
  if (h.might) attack.push({ from: 'might', n: h.might });
  // a delve hero's levels (none elsewhere)
  const g = h.growth;
  const atkUp = statPicks(g, 'atk');
  if (atkUp) attack.push({ from: 'level', n: atkUp });
  const first: StatPart[] = hasTalent(h, 'first_blood') ? [{ from: 'first_blood', n: TALENT.firstDice, when: 'fullBody' }] : [];
  attack.push(...first);
  add(attack, 'atk');
  add(attack, 'fresh', 'fullBody');

  // a weakened hero (a creature's doing) keeps at least one die
  ailPart(attack, h, 'weak', 1);

  // the helm and the buckler are the only items of their slots (Equipment keeps a flag for each)
  const defence: StatPart[] = [{ from: 'base', n: base.def }];
  if (h.equipment.helm) defence.push({ from: 'helm', n: ITEMS.helm.def! });
  if (h.equipment.shield && !slots.offhand) defence.push({ from: 'buckler', n: ITEMS.buckler.def! });
  if (body) defence.push({ from: body, n: ITEMS[body].def! });
  if (body && h.equipment.armorRune) defence.push({ from: 'forge_rune', n: h.equipment.armorRune });
  const plates = honedOn(h, 'armour');
  if (plates) defence.push({ from: 'forge_rune', n: plates });
  if (h.ward) defence.push({ from: 'ward', n: h.ward });
  if (h.trinket === 'iron_knot') defence.push({ from: 'iron_knot', n: TRINKET.knotDice, when: 'ranged' });
  const defUp = statPicks(g, 'def');
  if (defUp) defence.push({ from: 'level', n: defUp });
  if (hasTalent(h, 'ash_robe')) defence.push({ from: 'ash_robe', n: TALENT.robeDice });
  if (hasTalent(h, 'iron_hide')) defence.push({ from: 'iron_hide', n: TALENT.hideDice, when: 'wounded' });

  add(defence, 'def');
  add(defence, 'guard', 'ranged');
  add(defence, 'brace', 'wounded');
  ailPart(defence, h, 'sunder', 0);

  const speed: StatPart[] = [{ from: 'base', n: base.speed }];
  if (body && ITEMS[body].move) speed.push({ from: body, n: ITEMS[body].move! });
  const moveUp = raised(h, 'move');
  if (moveUp) speed.push({ from: 'level', n: moveUp });
  add(speed, 'move');
  ailPart(speed, h, 'slow', 1);
  const sum = speed.reduce((a, p) => a + p.n, 0);
  if (sum < 1) speed.push({ from: 'floor', n: 1 - sum });
  if (h.trinket === 'wayfarer_buckle') speed.push({ from: 'wayfarer_buckle', n: TRINKET.buckleMove });

  // the Ranger's bow or a ranged weapon, whichever is better
  const ranged: StatPart[] = [];
  const bow = base.bow ?? 0;
  const shot = w ? (ITEMS[w].ranged ?? 0) : 0;
  const found = finds.find((f) => (f.powers.shot ?? 0) > Math.max(bow, shot));
  if (bow || shot || found) {
    ranged.push(found ? { from: found.id, n: found.powers.shot! } : shot > bow ? { from: w!, n: shot } : { from: 'bow', n: bow });
    if (!found && shot > bow && h.equipment.weaponRune) ranged.push({ from: 'forge_rune', n: h.equipment.weaponRune });
    // a find's runes count for its own shots, not for another bow's
    if (edge && found && found.id === h.finds?.worn.weapon) ranged.push({ from: 'forge_rune', n: edge });
    if (h.kindled) ranged.push({ from: 'kindled', n: SPELL_NUMBERS.kindleDice });
    if (h.trinket === 'quickdraw_glove') ranged.push({ from: 'quickdraw_glove', n: TRINKET.gloveDice });
    if (h.trinket === 'hunters_fang') ranged.push({ from: 'hunters_fang', n: TRINKET.fangDice, when: 'fullBody' });
    if (h.might) ranged.push({ from: 'might', n: h.might });
    if (atkUp) ranged.push({ from: 'level', n: atkUp });
    if (hasTalent(h, 'keen_eye')) ranged.push({ from: 'keen_eye', n: TALENT.eyeDice });
    ranged.push(...first);
    add(ranged, 'aim');
    add(ranged, 'fresh', 'fullBody');
    ailPart(ranged, h, 'weak', 1);
  }
  return { attack, defence, speed, ranged };
}

/** An ailment's share of a stat: it never takes the parts that always count below `floor`. */
function ailPart(parts: StatPart[], h: StatHero, ail: 'weak' | 'sunder' | 'slow', floor: number) {
  const a = h.ails?.[ail];
  if (!a) return;
  const sum = parts.reduce((t, p) => t + (p.when ? 0 : p.n), 0);
  const n = Math.min(a.n, sum - floor);
  if (n > 0) parts.push({ from: `ail.${ail}`, n: -n });
}

/** Adds up a stat's parts: those without `when`, and those whose case holds. */
const sumParts = (parts: StatPart[], holds: (when: NonNullable<StatPart['when']>) => boolean) =>
  parts.reduce((a, p) => a + (!p.when || holds(p.when) ? p.n : 0), 0);

/** The cases a part may count in, against `foe` (the hunter's fang: a foe still at full Body). */
const against = (foe?: MonsterState) => (when: NonNullable<StatPart['when']>) => when === 'fullBody' && foe !== undefined && foe.body >= foe.maxBody;

/** Melee attack dice; with `foe`, against that foe (the hunter's fang counts). */
export const heroAtk = (h: StatHero, foe?: MonsterState): number => sumParts(heroStatParts(h).attack, against(foe));

/** Defence dice; `ranged`: against an arrow or a bolt (the iron knot counts); a wounded delve hero's Iron Hide counts. */
export const heroDef = (h: StatHero, ranged = false): number =>
  sumParts(heroStatParts(h).defence, (when) => (ranged && when === 'ranged') || (when === 'wounded' && wounded(h)));

/** At half Body or less. */
const wounded = (h: StatHero) => h.body !== undefined && h.maxBody !== undefined && h.body * 2 <= h.maxBody;

export const heroSpeed = (h: StatHero): number => sumParts(heroStatParts(h).speed, () => false);

/** Ranged dice: the Ranger's bow or a ranged weapon, whichever is better (0 = none); with `foe`, against it. */
export const heroRanged = (h: StatHero, foe?: MonsterState): number => sumParts(heroStatParts(h).ranged, against(foe));

/** Whether the hero strikes diagonally too (a staff). */
export const heroReach = (h: StatHero) => findHas(h, 'reach') || Boolean(!h.finds.worn.weapon && h.equipment.weapon && ITEMS[h.equipment.weapon].reach);
