// The sets: two or three finds that do more together. Each hero who wears a piece has the bonus of as many
// pieces as they wear; of a `shared` set, as many as the whole company wears. Names: `set.<id>.name`.

import type { FindId } from './finds';
import type { Powers } from './powers';

export interface FindSet {
  pieces: readonly FindId[];
  /** The pieces two heroes wear count for both. */
  shared?: true;
  /** Never Body or Mind (nor mana, when shared): a companion's change of gear may bring or take it at any time. */
  two: Powers;
  /** With all three, besides. */
  three?: Powers;
}

export const SETS = {
  night_watch: { pieces: ['watchmans_helm', 'sentrys_bill', 'ringsewn_coat'], two: { guard: 1 }, three: { brace: 1 } },
  high_pasture: { pieces: ['shepherds_cast', 'rough_pelt', 'wayfarers_cloak'], two: { move: 1 }, three: { regen: 5 } },
  lone_stand: { pieces: ['oathblade', 'duellists_targe', 'coiled_centipede'], two: { solo: 1 }, three: { spikes: 1 } },
  ninth_sister: { pieces: ['dawnlit_sphere', 'sunpearl_ring', 'sunbeetle_amulet'], two: { undead: 1 }, three: { slip: 5 } },
  reading_room: { pieces: ['acolytes_robe', 'scholars_ring', 'scribes_well'], two: { mana: 2 }, three: { recall: 1 } },
  two_tides: { pieces: ['tidefork', 'twin_tide_staff', 'risingwater_pendant'], shared: true, two: { surge: 1 }, three: { guard: 1 } },
  wall_and_breach: { pieces: ['rampart_shield', 'gatebreaker'], shared: true, two: { brace: 1 } },
  sworn_kin: { pieces: ['kindred_tear', 'vowkeeper_medal'], shared: true, two: { herbs: 1 } },
} as const satisfies Record<string, FindSet>;

export type SetId = keyof typeof SETS;
export const SET_IDS = Object.keys(SETS) as SetId[];
export const isSet = (id: string): id is SetId => Object.hasOwn(SETS, id);
/** Read as what it is, not as the literal it is written as. */
export const setRule = (id: SetId): FindSet => SETS[id];

const OF = new Map<FindId, SetId>(SET_IDS.flatMap((id) => SETS[id].pieces.map((p) => [p, id] as const)));
/** The set a find belongs to (one at most). */
export const setOf = (id: FindId): SetId | null => OF.get(id) ?? null;
