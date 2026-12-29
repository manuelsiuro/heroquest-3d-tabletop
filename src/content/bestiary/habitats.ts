// Where the catalogue's creatures live. A delve floor draws one or two habitats that suit its setting
// and depth, a written quest one or two of its own each game (engine/casting.ts), and some of the
// rooms are held by their kinds (content/bestiary/haunting.ts).
// Named foes are met alone and rarely; lords only as the last floor's master (LORDS).
// Every creature is in exactly one of the three: tests/habitats.test.ts checks it.

import type { VaultBiome } from '../../engine/types';
import type { CreatureId } from './creatures';

export interface Habitat {
  /** The settings it suits. The throne hall, a delve's last floor, takes any of them. */
  biomes: Array<Exclude<VaultBiome, 'throne'>>;
  kinds: CreatureId[];
}

export const HABITATS = {
  warrens: {
    biomes: ['gate', 'mine', 'ruin', 'cavern'],
    kinds: ['gutter_rat', 'mudcreek_goblin', 'ochre_kobold', 'ridgebrow_hobgoblin', 'bristleback_gnoll', 'gnoll_bonesinger', 'dusk_jackal', 'brindle_hound', 'gravemane'],
  },
  orcholds: {
    biomes: ['mine', 'forge', 'gate'],
    kinds: ['hatchet_orc', 'orc_hexer', 'orc_zealot', 'scarhide_orc', 'blackiron_orc', 'skullmitre_patriarch', 'hellspark_orc'],
  },
  giants: {
    biomes: ['mine', 'ruin', 'cavern'],
    kinds: ['trunkbearer_ogre', 'longarm_troll', 'quarrelling_ogre', 'one_eyed_shepherd', 'twinskull_ettin', 'quarry_giant', 'rimebeard_giant', 'forgebeard_giant', 'brasshoop_minotaur'],
  },
  elfhalls: {
    biomes: ['ruin', 'gate'],
    kinds: ['silverhair_adept', 'gloomwood_scout', 'leafplate_knight', 'ribbonwind_mage', 'emberwright', 'stonering_magus', 'hushed_mortician', 'pactbinder', 'runelance_evoker', 'sunburst_hierarch', 'twinblade_dancer', 'ivorybow_marksman'],
  },
  lair: {
    biomes: ['cavern', 'ruin', 'sunken', 'mine'],
    kinds: ['soot_bat', 'mossback_bullfrog', 'shagback_yak', 'dreadhorn_yak', 'marsh_hydra', 'rustmane_elephant', 'downcast_catoblepas', 'flicker_frog', 'cragback_monitor', 'thornbrow_frog', 'wartmound_toad', 'hoarfrost_drake', 'ashcoat_wolf', 'needleback', 'glacier_beast'],
  },
  swamp: {
    biomes: ['flooded', 'sunken', 'cavern', 'graveyard'],
    kinds: ['spitgland_slug', 'peatbound_dead', 'mire_drake', 'blackwater_alligator', 'striding_mangrove', 'swollen_husk', 'billabong_bunyip', 'briar_stalker', 'phantom_crab', 'acorn_druid', 'drowsy_snail', 'barbel_mudwalker', 'sporeback_shambler'],
  },
  serpents: {
    biomes: ['catacomb', 'cavern', 'ruin', 'sunken'],
    kinds: ['barrow_viper', 'cottonjaw_viper', 'coffinhead_mamba', 'jade_lindworm', 'ringspot_anaconda', 'cinderscale_salamander', 'embersilk_mystic', 'coilguard', 'scimitar_naga', 'cobrastaff_naga', 'arbalest_naga', 'sapphire_warden', 'bandtail_sea_snake', 'sparkfin_serpent'],
  },
  shoals: {
    biomes: ['flooded', 'sunken'],
    kinds: ['reefguard_merfolk', 'foamhair_siren', 'pearlharp_enchantress', 'driftwood_tidecaller', 'spinehook_impaler', 'surfcast_javelineer', 'riptide_spirit', 'mossjaw_turtle', 'cragshell_colossus'],
  },
  wilds: {
    biomes: ['cavern', 'ruin', 'gate', 'graveyard'],
    kinds: ['hoofbow', 'grim_manticore', 'slatefeather_harpy', 'reedpipe_satyr', 'dapplehide_faun', 'shagflank_bowman', 'brasshorn_captain', 'dawnfire_heron', 'riddling_sphinx'],
  },
  webs: {
    biomes: ['mine', 'cavern', 'catacomb', 'graveyard'],
    kinds: ['widow_redstripe', 'ochre_tarantella', 'teal_pouncer', 'coarsehair_hunter', 'silkglobe_spinner', 'palebelly_matriarch', 'mourning_moth', 'obsidian_scorpion', 'voltstripe_wasp', 'rusthour_weaver', 'emberbarb_crawler', 'amberwing_nymph', 'cairn_beetle'],
  },
  slimes: {
    biomes: ['flooded', 'mine', 'catacomb', 'sunken'],
    kinds: ['trembling_ooze', 'walking_slime', 'vitriol_blob', 'sapphire_dome', 'gravelgut_slime', 'nightsky_jelly', 'smoking_mire', 'drowned_armory', 'patchflesh_horror'],
  },
  watchers: {
    biomes: ['forge', 'ruin', 'gate'],
    kinds: ['drifting_watcher', 'opaline_watcher', 'ruinous_glare', 'gilded_gazer', 'hundredfold_stare', 'hoopwired_cerebrum', 'runebrow_skull', 'glass_phantom', 'hollow_tesseract'],
  },
  strongrooms: {
    biomes: ['gate', 'forge', 'ruin'],
    kinds: ['strongroom_halberdier', 'bastion_keybearer', 'strongroom_arbalester', 'brandmask_summoner', 'furcloak_bulwark', 'coilshoulder_stormbrute', 'ravenrobe_conjurer', 'blackwing_reaver', 'tigerface_deceiver', 'vitriol_shrike'],
  },
  crypts: {
    biomes: ['catacomb', 'graveyard', 'gate'],
    kinds: ['rattling_bones', 'shambling_serf', 'barrowguard_wight', 'mistcloak_reaper', 'tealfume_horror', 'ice_effigy', 'graveclaw_ghoul', 'mossbruise_glutton', 'tarnished_swordsman', 'velvet_bloodcount', 'batcrest_knight', 'rubywand_sorcerer', 'hopping_scholar', 'ironhalo_lich', 'rustblade_champion'],
  },
  tombs: {
    biomes: ['catacomb', 'graveyard', 'ruin'],
    kinds: ['linen_walker', 'sunbound_pharaoh', 'ankh_embalmer', 'tombspear_guardian', 'cobracollar_magus', 'faience_servant'],
  },
  drakehold: {
    biomes: ['forge', 'ruin', 'cavern'],
    kinds: ['jetscale_draconian', 'rimescale_draconian', 'cinderscale_draconian', 'mossfang_draconian', 'violetcrown_draconian', 'slatehide_draconian', 'acidgland_draconian', 'plumed_drakeguard', 'embercirclet_scorcher', 'stormscript_draconian', 'ringrune_shifter', 'blindlight_annihilator', 'saffron_drakemonk', 'ventneck_wurm'],
  },
  orbhall: {
    biomes: ['gate', 'sunken'],
    kinds: ['ramhorn_custodian', 'dread_sunheart', 'dread_winterheart', 'dread_rotheart', 'bloodnose_harlequin', 'hexnail_toe', 'blightcob_revenant', 'withered_starling'],
  },
  foundry: {
    biomes: ['forge', 'mine'],
    kinds: ['gaugeeye_inspector', 'scrapshell_gnasher', 'arcgap_golem', 'rivetgate_automaton', 'furnacegate_sentinel'],
  },
  abyss: {
    biomes: ['cavern', 'graveyard', 'flooded'],
    kinds: ['eyeless_thrasher', 'manyeyed_dread', 'riftwheel_maelstrom', 'hollowcore_eddy', 'plumsmoke_stalker', 'fractured_acolyte', 'slitgaze_shade', 'brainhump_muddler'],
  },
  hells: {
    biomes: ['forge', 'mine', 'catacomb'],
    kinds: ['cinnabar_imp', 'serrated_hellrat', 'cinderflank_hound', 'kindling_hellion', 'rustchain_tormentor', 'hornvisor_hellknight', 'starbone_devourer'],
  },
  pandemonium: {
    biomes: ['forge', 'flooded', 'ruin'],
    kinds: ['burrback_demon', 'verdigris_clawling', 'bronzehide_fiend', 'scythearm_headsman', 'fissurehide_brute', 'icicleshoulder_fiend', 'grinning_burreye', 'bladelimb_wretch', 'barbtail_ravager'],
  },
} satisfies Record<string, Habitat>;

export type HabitatId = keyof typeof HABITATS;
export const HABITAT_IDS = Object.keys(HABITATS) as HabitatId[];

/**
 * Who keeps to each kind of country in the lands beyond the vale: kinds of the habitats above, brought
 * together by where they are at home. For the ambushes there alone (content/world/wild.ts): no vault
 * draws one.
 */
export const COUNTRIES = {
  tideline: ['foamhair_siren', 'reefguard_merfolk', 'bandtail_sea_snake', 'pearlharp_enchantress', 'riptide_spirit', 'surfcast_javelineer', 'sparkfin_serpent', 'phantom_crab', 'mossjaw_turtle', 'slatefeather_harpy'],
  wreckers: ['ochre_kobold', 'hatchet_orc', 'ridgebrow_hobgoblin', 'shambling_serf', 'swollen_husk', 'barrowguard_wight', 'driftwood_tidecaller', 'billabong_bunyip', 'spinehook_impaler'],
  sandsea: ['dusk_jackal', 'barrow_viper', 'hoofbow', 'shagflank_bowman', 'grim_manticore', 'coffinhead_mamba', 'cobrastaff_naga', 'cairn_beetle', 'scimitar_naga', 'obsidian_scorpion', 'riddling_sphinx'],
  gravesands: ['rattling_bones', 'linen_walker', 'graveclaw_ghoul', 'tombspear_guardian', 'faience_servant', 'cobracollar_magus', 'sunbound_pharaoh', 'ankh_embalmer'],
  redrocks: ['gnoll_bonesinger', 'bristleback_gnoll', 'cottonjaw_viper', 'cragback_monitor', 'slatefeather_harpy', 'gravelgut_slime', 'cinderscale_salamander', 'ventneck_wurm', 'brasshorn_captain', 'quarry_giant'],
  snowfields: ['ashcoat_wolf', 'brindle_hound', 'needleback', 'shagback_yak', 'glacier_beast', 'trunkbearer_ogre', 'longarm_troll', 'dreadhorn_yak', 'rimebeard_giant', 'rustmane_elephant'],
  icehalls: ['rattling_bones', 'hollowcore_eddy', 'glacier_beast', 'barrowguard_wight', 'ice_effigy', 'hoarfrost_drake', 'rimescale_draconian', 'icicleshoulder_fiend', 'dread_winterheart'],
  oldwood: ['teal_pouncer', 'silkglobe_spinner', 'dapplehide_faun', 'amberwing_nymph', 'gloomwood_scout', 'coarsehair_hunter', 'reedpipe_satyr', 'thornbrow_frog', 'briar_stalker', 'leafplate_knight', 'acorn_druid', 'palebelly_matriarch'],
  blackwater: ['flicker_frog', 'mossback_bullfrog', 'spitgland_slug', 'peatbound_dead', 'mourning_moth', 'wartmound_toad', 'barbel_mudwalker', 'sporeback_shambler', 'mire_drake', 'blackwater_alligator', 'striding_mangrove', 'marsh_hydra'],
} satisfies Record<string, CreatureId[]>;
export type CountryId = keyof typeof COUNTRIES;

/** Foes with a name and a move of their own: one at most on a floor, and it always leaves a find. */
export const NAMED: readonly CreatureId[] = [
  'scythe_wizard', 'meathook_imp', 'motleycloak_gnoll', 'quickgrin_cutpurse', 'plumehat_chieftain', 'oversleeve_apprentice', 'scowling_cudgeller', 'dunesash_prince',
  'furshoulder_mercenary', 'leatherapron_slaver', 'oilcoat_bountyhunter', 'crownlet_bullfrog', 'plumhood_thief', 'waxmoustache_conjurer', 'redstripe_berserker', 'bonefetish_ogress',
  'scorchsilk_battlewitch', 'dentplate_grumbler', 'alabaster_oracle', 'hoodcrest_stalker', 'laurelveil_sorceress', 'notchbarding_centaur', 'runestone_geomancer', 'chainrobe_anguish',
  'greatcoat_battlemage', 'flamescale_paragon', 'coilshoulder_inventor', 'mothback_lancer', 'emberskirt_warlock', 'tigerlord_illusionist', 'snowbeard_tengu',
];

/** The lords, each with the creature that answers its call when it is hard pressed. */
export const LORDS = {
  wolfmantle_warlord: 'ashcoat_wolf',
  iron_crowned_sorcerer: 'gloomwood_scout',
  fenlord_dragon: 'peatbound_dead',
  moltencrown_tyrant: 'cinderscale_salamander',
  gilded_nagaraja: 'barrow_viper',
  redmantle_kraken: 'reefguard_merfolk',
  ambercrown_monarch: 'trembling_ooze',
  stormspear_titan: 'voltstripe_wasp',
  thunderwing: 'ochre_kobold',
  gloamwing_dragon: 'soot_bat',
  fortress_dragon: 'ochre_kobold',
  mercury_dragon: 'trembling_ooze',
  bonecaller: 'rattling_bones',
  tarnished_monarch: 'shambling_serf',
  lapis_godking: 'linen_walker',
  manymaw_abomination: 'walking_slime',
  crowned_golddrake: 'ochre_kobold',
  deepspawn_colossus: 'hollowcore_eddy',
  starmask_binder: 'hollowcore_eddy',
  riftshell_crab: 'hollowcore_eddy',
  brokenhalo_herald: 'cinnabar_imp',
  slagwing_archfiend: 'cinnabar_imp',
  glacierhide_archfiend: 'ice_effigy',
  fossilwing_dragon: 'rattling_bones',
  ironspire_archduke: 'serrated_hellrat',
  crimsonrobe_hellmonarch: 'cinnabar_imp',
  rimecrown_colossus: 'ice_effigy',
  bonecrown_queen: 'rattling_bones',
  threebrow_warlord: 'serrated_hellrat',
  thousandeyed_harlequin: 'opaline_watcher',
  stormveil_magister: 'opaline_watcher',
  blazecrown_warlord: 'cinnabar_imp',
  pallsmoke_plaguelord: 'shambling_serf',
  mirebristle_sovereign: 'peatbound_dead',
  gildedbolt_queen: 'barrow_viper',
  timberclub_cyclops: 'dusk_jackal',
  goldlinen_colossus: 'linen_walker',
  blindfold_paladin: 'barrowguard_wight',
  prismscale_empress: 'ochre_kobold',
  sixwinged_radiance: 'opaline_watcher',
  crownneck_hydra: 'mossback_bullfrog',
  northgale_centaur: 'ashcoat_wolf',
} satisfies Partial<Record<CreatureId, CreatureId>>;
export const LORD_IDS = Object.keys(LORDS) as Array<keyof typeof LORDS>;
