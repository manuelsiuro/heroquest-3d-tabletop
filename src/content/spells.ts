import type { PartyHero, School, SpellDef, SpellId } from '../engine/types';

export const SPELLS: Record<SpellId, SpellDef> = {
  // Ember: fire and fury
  cinder_bolt: { id: 'cinder_bolt', school: 'ember', mana: 3, target: 'foe', dice: 4, fire: true },
  ember_burst: { id: 'ember_burst', school: 'ember', mana: 3, target: 'tile', dice: 2, radius: 1, fire: true },
  kindle: { id: 'kindle', school: 'ember', mana: 2, target: 'ally' },
  coalfield: { id: 'coalfield', school: 'ember', mana: 3, target: 'tile', radius: 1, fire: true, ground: true },
  rallying_blaze: { id: 'rallying_blaze', school: 'ember', mana: 3, target: 'self' },
  // Frost: control and protection
  rime_lance: { id: 'rime_lance', school: 'frost', mana: 3, target: 'foe', dice: 3, pierce: 1 },
  frostbind: { id: 'frostbind', school: 'frost', mana: 3, target: 'foe', mindSave: true, holds: true },
  glacial_ward: { id: 'glacial_ward', school: 'frost', mana: 2, target: 'ally' },
  frost_wave: { id: 'frost_wave', school: 'frost', mana: 4, target: 'self', radius: 2, mindSave: true },
  brittle: { id: 'brittle', school: 'frost', mana: 2, target: 'foe', rend: 2 },
  // Storm: reach and speed
  chain_lightning: { id: 'chain_lightning', school: 'storm', mana: 3, target: 'foe', dice: 2 },
  gale: { id: 'gale', school: 'storm', mana: 3, target: 'foe', mindSave: true },
  tailwind: { id: 'tailwind', school: 'storm', mana: 2, target: 'ally', needsTurn: true },
  tempest: { id: 'tempest', school: 'storm', mana: 4, target: 'self', radius: 3, hurt: 1 },
  stormstep: { id: 'stormstep', school: 'storm', mana: 3, target: 'tile', leap: 6 },
  // Grove: healing and passage
  mending_bloom: { id: 'mending_bloom', school: 'grove', mana: 4, target: 'ally', heal: 4 },
  verdant_veil: { id: 'verdant_veil', school: 'grove', mana: 2, target: 'self' },
  renewal: { id: 'renewal', school: 'grove', mana: 4, target: 'self', heal: 2 },
  bramble_lash: { id: 'bramble_lash', school: 'grove', mana: 2, target: 'foe', dice: 2 },
  purify: { id: 'purify', school: 'grove', mana: 3, target: 'ally', heal: 2, cures: true },
};

export const SCHOOLS: School[] = ['ember', 'frost', 'storm', 'grove'];

export const spellsOfSchool = (s: School): SpellDef[] =>
  Object.values(SPELLS).filter((sp) => sp.school === s);

/** Mana (engine/mana.ts): the pool is the hero's Mind; each spell's cost is in SPELLS. */
export const MANA = {
  /** Comes back to each caster at the start of every round. */
  perRound: 1,
};

/** How many spells of each of their schools a hero carries on a quest. */
export const SPELLS_CARRIED = 3;

/** The spells of a school a hero carries: the player's choice, else the school's first ones. */
export function carriedSpells(h: Pick<PartyHero, 'spells'>, school: School): SpellDef[] {
  const all = spellsOfSchool(school);
  const chosen = all.filter((sp) => h.spells?.[school]?.includes(sp.id));
  return chosen.length === SPELLS_CARRIED ? chosen : all.slice(0, SPELLS_CARRIED);
}

/** Numbers quoted by the help and spell texts come from here. */
export const SPELL_NUMBERS = {
  kindleDice: 2,
  wardDice: 2,
  /** verdant_veil: the ward dice it also gives (at least). */
  veilWard: 1,
  tailwindSteps: 5,
  galePush: 3,
  chainJump: 3,
  rallyDice: 1,
  /** coalfield: rounds it burns beyond the one it is cast in. */
  coalRounds: 1,
};
