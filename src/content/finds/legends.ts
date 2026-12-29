// The relics: finds with a story, a deed to do while wearing them, and a second power it wakes, twelve in
// Harrow Vale and three in each of the other lands (no draw ever gives one of those three). Each is sure to lie in one quest, in a chest or as its prize (content/world/regions), and
// somebody tells of it (regions/<id>/talks.ts). There is one of each: no draw gives a company a second.
// Texts: `legend.<id>` (those of the highest grade have one too), `tale.woke.<id>`, `lead.relic.<id>` and
// `talk.<teller>.relic.<id>`; a deed's, `relic.deed.<kind>`. The count is the find's own: HeroFinds.deeds.

import type { FolkId } from '../world/folk';
import type { RegionDef, RegionId } from '../world/region';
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

const VALE = {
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

const COAST = {
  strake_pole: { home: 'wreckers', teller: 'wrecker', deed: 'beside', n: 8, wakes: { feast: 1 } },
  dry_coat: { home: 'brinehall', teller: 'chandler', deed: 'blocked', n: 25, wakes: { grit: 1 } },
  bottled_fog: { home: 'coast.foglight', teller: 'lampwright', deed: 'spells', n: 12, wakes: { recall: 1 } },
} as const satisfies Partial<Record<FindId, Relic>>;

const DUNES = {
  gate_parasol: { home: 'sandgate', teller: 'caravaner', deed: 'home', n: 12, wakes: { brace: 1 } },
  kept_night: { home: 'mirrorfield', teller: 'astronomer', deed: 'spells', n: 15, wakes: { regen: 4 } },
  salters_soles: { home: 'dunes.saltpan', teller: 'porter', deed: 'traps', n: 5, wakes: { eyes: 2 } },
} as const satisfies Partial<Record<FindId, Relic>>;

const RIME = {
  long_patience: { home: 'wolfpass', teller: 'trapper', deed: 'afar', n: 10, wakes: { pierce: 1 } },
  unburnt_staff: { home: 'icenave', teller: 'hearthkeeper', deed: 'spells', n: 12, wakes: { spell: 1 } },
  last_door: { home: 'rime.trollbridge', teller: 'sledder', deed: 'blocked', n: 30, wakes: { guard: 1 } },
} as const satisfies Partial<Record<FindId, Relic>>;

const DEEP = {
  thirteenth_step: { home: 'drownedsteps', teller: 'toadcatcher', deed: 'home', n: 16, wakes: { move: 1 } },
  twelfth_axe: { home: 'sporehall', teller: 'sawyer', deed: 'slain', n: 9, wakes: { cleave: 1 } },
  vespers_veil: { home: 'deep.mothfield', teller: 'beekeeper', deed: 'beside', n: 7, wakes: { regen: 5 } },
} as const satisfies Partial<Record<FindId, Relic>>;

export const RELICS = { ...VALE, ...COAST, ...DUNES, ...RIME, ...DEEP };
export type RelicId = keyof typeof RELICS;
export const RELIC_IDS = Object.keys(RELICS) as RelicId[];
/** Each land's own. */
export const LAND_RELICS: Record<RegionId, readonly RelicId[]> = {
  vale: Object.keys(VALE) as RelicId[],
  coast: Object.keys(COAST) as RelicId[],
  dunes: Object.keys(DUNES) as RelicId[],
  rime: Object.keys(RIME) as RelicId[],
  deep: Object.keys(DEEP) as RelicId[],
};
/** Found where they lie and nowhere else: the relics of every land but Harrow Vale, whose own the depths may hold too. */
export const NEVER_DRAWN: ReadonlySet<string> = new Set(RELIC_IDS.filter((id) => !LAND_RELICS.vale.includes(id)));
export const isRelic = (id: string): id is RelicId => Object.hasOwn(RELICS, id);

/** What a land's chests, stalls and prizes never hold: the finds whose story is Harrow Vale's, but for the relics it has of its own (RegionDef.relics). None on a floor of the Deep Vaults, which lie under every land. */
export const strangeFinds = (land: RegionDef | undefined): ReadonlySet<FindId> => new Set(land && land.id !== 'vale' ? [...RELIC_IDS.filter((id) => !land.relics?.includes(id)), 'last_breath_charm' as const] : []);

export const relicOf = (id: FindId): Relic | null => (isRelic(id) ? RELICS[id] : null);

/** The relic that lies in a quest, if any (a place of the vale has its level in its id: `vale.crown@6`). */
export const relicIn = (questId: string): RelicId | null => RELIC_IDS.find((id) => RELICS[id].home === questId.split('@')[0]) ?? null;
