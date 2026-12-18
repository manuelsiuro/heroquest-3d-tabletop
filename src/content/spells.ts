import { School, SpellDef, SpellId } from '../engine/types';

export const SPELLS: Record<SpellId, SpellDef> = {
  // Ember: fire and fury
  cinder_bolt: { id: 'cinder_bolt', school: 'ember', target: 'foe', dice: 4, fire: true },
  ember_burst: { id: 'ember_burst', school: 'ember', target: 'tile', dice: 2, radius: 1, fire: true },
  kindle: { id: 'kindle', school: 'ember', target: 'ally' },
  // Frost: control and protection
  rime_lance: { id: 'rime_lance', school: 'frost', target: 'foe', dice: 3, pierce: 1 },
  frostbind: { id: 'frostbind', school: 'frost', target: 'foe', mindSave: true },
  glacial_ward: { id: 'glacial_ward', school: 'frost', target: 'ally' },
  // Storm: reach and speed
  chain_lightning: { id: 'chain_lightning', school: 'storm', target: 'foe', dice: 2 },
  gale: { id: 'gale', school: 'storm', target: 'foe', mindSave: true },
  tailwind: { id: 'tailwind', school: 'storm', target: 'ally', needsTurn: true },
  // Grove: healing and passage
  mending_bloom: { id: 'mending_bloom', school: 'grove', target: 'ally', heal: 4 },
  verdant_veil: { id: 'verdant_veil', school: 'grove', target: 'self' },
  renewal: { id: 'renewal', school: 'grove', target: 'self', heal: 2 },
};

export const SCHOOLS: School[] = ['ember', 'frost', 'storm', 'grove'];

export const spellsOfSchool = (s: School): SpellDef[] =>
  Object.values(SPELLS).filter((sp) => sp.school === s);

/** Numbers quoted by the help and spell texts come from here. */
export const SPELL_NUMBERS = {
  kindleDice: 2,
  wardDice: 2,
  /** verdant_veil: the ward dice it also gives (at least). */
  veilWard: 1,
  tailwindSteps: 5,
  galePush: 3,
  chainJump: 3,
};
