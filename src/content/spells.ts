import type { PartyHero, School, SpellDef, SpellId } from '../engine/types';

export const SPELLS: Record<SpellId, SpellDef> = {
  // Ember: fire and fury
  cinder_bolt: { id: 'cinder_bolt', school: 'ember', target: 'foe', dice: 4, fire: true },
  ember_burst: { id: 'ember_burst', school: 'ember', target: 'tile', dice: 2, radius: 1, fire: true },
  kindle: { id: 'kindle', school: 'ember', target: 'ally' },
  coalfield: { id: 'coalfield', school: 'ember', target: 'tile', radius: 1, fire: true, ground: true },
  rallying_blaze: { id: 'rallying_blaze', school: 'ember', target: 'self' },
  // Frost: control and protection
  rime_lance: { id: 'rime_lance', school: 'frost', target: 'foe', dice: 3, pierce: 1 },
  frostbind: { id: 'frostbind', school: 'frost', target: 'foe', mindSave: true },
  glacial_ward: { id: 'glacial_ward', school: 'frost', target: 'ally' },
  frost_wave: { id: 'frost_wave', school: 'frost', target: 'self', radius: 2, mindSave: true },
  brittle: { id: 'brittle', school: 'frost', target: 'foe', rend: 2 },
  // Storm: reach and speed
  chain_lightning: { id: 'chain_lightning', school: 'storm', target: 'foe', dice: 2 },
  gale: { id: 'gale', school: 'storm', target: 'foe', mindSave: true },
  tailwind: { id: 'tailwind', school: 'storm', target: 'ally', needsTurn: true },
  tempest: { id: 'tempest', school: 'storm', target: 'self', radius: 3, hurt: 1 },
  stormstep: { id: 'stormstep', school: 'storm', target: 'tile', leap: 6 },
  // Grove: healing and passage
  mending_bloom: { id: 'mending_bloom', school: 'grove', target: 'ally', heal: 4 },
  verdant_veil: { id: 'verdant_veil', school: 'grove', target: 'self' },
  renewal: { id: 'renewal', school: 'grove', target: 'self', heal: 2 },
  bramble_lash: { id: 'bramble_lash', school: 'grove', target: 'foe', dice: 2 },
  purify: { id: 'purify', school: 'grove', target: 'ally', heal: 2 },
};

export const SCHOOLS: School[] = ['ember', 'frost', 'storm', 'grove'];

export const spellsOfSchool = (s: School): SpellDef[] =>
  Object.values(SPELLS).filter((sp) => sp.school === s);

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
