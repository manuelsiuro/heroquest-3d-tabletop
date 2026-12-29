// The relics: finds with a story, a deed to do while wearing them, and a second power it wakes. Each is
// sure to lie in one quest, in a chest or as its prize (content/quests, content/world/quests.ts), and
// somebody tells of it (content/world/talks.ts). There is one of each: no draw gives a company a second.
// Texts: `legend.<id>` (those of the highest grade have one too), `tale.woke.<id>`, `lead.relic.<id>` and
// `talk.<teller>.relic.<id>`; a deed's, `relic.deed.<kind>`. The count is the find's own: HeroFinds.deeds.

import type { FolkId } from '../world/folk';
import type { RegionDef } from '../world/region';
import type { FindId } from './finds';
import type { Powers } from './powers';

/** What is counted, by the hero who wears the relic (engine/finds/relics.ts). */
export const DEED_KINDS = ['home', 'brink', 'undead', 'slain', 'afar', 'blocked', 'worthy', 'raised', 'spells', 'streak', 'traps', 'beside'] as const;
export type DeedKind = (typeof DEED_KINDS)[number];

export interface Relic {
  /** The quest it lies in. */
  home: string;
  teller: FolkId;
  deed: DeedKind;
  /** How many times. */
  n: number;
  /** Its second power. Never Body, Mind or mana: it wakes in the middle of a fight. */
  wakes: Powers;
}

export const RELICS = {
  watchmans_helm: { home: 'ashgate', teller: 'keeper', deed: 'home', n: 19, wakes: { brace: 1 } },
  oathblade: { home: 'lanterns', teller: 'keeper', deed: 'brink', n: 3, wakes: { feast: 1 } },
  bellbreaker: { home: 'bellfield', teller: 'keeper', deed: 'undead', n: 10, wakes: { undead: 1 } },
  yewsong: { home: 'cartographer', teller: 'keeper', deed: 'slain', n: 10, wakes: { aim: 1 } },
  rampart_shield: { home: 'galleries', teller: 'odo', deed: 'blocked', n: 40, wakes: { spikes: 1 } },
  hellvein_blade: { home: 'cinders', teller: 'odo', deed: 'worthy', n: 3, wakes: { cleave: 1 } },
  kindred_tear: { home: 'sunken', teller: 'odo', deed: 'raised', n: 3, wakes: { regen: 5 } },
  worldheart_orb: { home: 'archive', teller: 'odo', deed: 'spells', n: 20, wakes: { spell: 1 } },
  threethroat: { home: 'fallinghall', teller: 'odo', deed: 'streak', n: 3, wakes: { pierce: 1 } },
  shepherds_cast: { home: 'vale.wolves', teller: 'shepherd', deed: 'afar', n: 8, wakes: { stun: 10 } },
  unblinking_ring: { home: 'vale.barrow', teller: 'innkeeper', deed: 'traps', n: 6, wakes: { slip: 8 } },
  moonhowl_medal: { home: 'vale.crown', teller: 'reeve', deed: 'beside', n: 8, wakes: { cull: 1 } },
} as const satisfies Partial<Record<FindId, Relic>>;

export type RelicId = keyof typeof RELICS;
export const RELIC_IDS = Object.keys(RELICS) as RelicId[];
export const isRelic = (id: string): id is RelicId => Object.hasOwn(RELICS, id);

/** What a land's chests, stalls and prizes never hold: the finds whose story is Harrow Vale's, but for the relics it has of its own (RegionDef.relics). None on a floor of the Deep Vaults, which lie under every land. */
export const strangeFinds = (land: RegionDef | undefined): ReadonlySet<FindId> => new Set(land && land.id !== 'vale' ? [...RELIC_IDS.filter((id) => !land.relics?.includes(id)), 'last_breath_charm' as const] : []);

export const relicOf = (id: FindId): Relic | null => (isRelic(id) ? RELICS[id] : null);

/** The relic that lies in a quest, if any (a place of the vale has its level in its id: `vale.crown@6`). */
export const relicIn = (questId: string): RelicId | null => RELIC_IDS.find((id) => RELICS[id].home === questId.split('@')[0]) ?? null;
