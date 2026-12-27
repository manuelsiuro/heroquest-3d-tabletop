// Which effects each usable find shows. Every step of a use has its effect here (STEP_LOOKS), so a new find
// works as it is; LOOKS gives each its tint, taken from its model, and the effects that set it apart.

import { CATALOGUE } from '../../content/catalogue';
import { FINDS, type FindId } from '../../content/finds/finds';
import type { UseStep } from '../../content/finds/powers';
import type { School } from '../../engine/types';
import type { ItemFx } from '../types';
import type { TintId } from './tints';

export type StepKind = UseStep[0];

/** How the find is handled as it is used. */
export type Handling = 'drink' | 'read' | 'raise' | 'throw';

export interface StepLook {
  /** Null: what follows shows by itself. */
  fx: ItemFx | null;
  /** Whom it plays on: its user, every hero, the foe or the tile aimed at. */
  on: 'user' | 'party' | 'foe' | 'tile';
  sound?: string;
  /** Tint of a find with no look of its own. */
  tint: TintId;
}

export const STEP_LOOKS: Record<StepKind, StepLook> = {
  heal: { fx: 'swirl', on: 'user', tint: 'jade' },
  healAll: { fx: 'swirl', on: 'party', tint: 'jade' },
  cure: { fx: 'cleanse', on: 'user', sound: 'item_cleanse', tint: 'pearl' },
  might: { fx: 'strength', on: 'user', sound: 'item_might', tint: 'blood' },
  mightAll: { fx: 'strength', on: 'party', sound: 'item_might', tint: 'blood' },
  ward: { fx: 'shield', on: 'user', sound: 'ward', tint: 'steel' },
  wardAll: { fx: 'shield', on: 'party', sound: 'ward', tint: 'steel' },
  move: { fx: 'haste', on: 'user', sound: 'spell_wind', tint: 'sky' },
  mind: { fx: 'insight', on: 'user', sound: 'item_insight', tint: 'sapphire' },
  veil: { fx: 'vanish', on: 'user', sound: 'item_vanish', tint: 'pearl' },
  smoke: { fx: 'smoke', on: 'user', tint: 'pearl' },
  // the flare lights its own column of fire
  flare: { fx: 'lightwave', on: 'user', tint: 'dawn' },
  tide: { fx: 'lightwave', on: 'user', sound: 'ebb', tint: 'dawn' },
  gold: { fx: 'coins', on: 'user', sound: 'coins', tint: 'gold' },
  lore: { fx: 'insight', on: 'user', sound: 'item_insight', tint: 'gold' },
  manaAll: { fx: 'insight', on: 'party', sound: 'item_insight', tint: 'sapphire' },
  draught: { fx: 'swirl', on: 'user', tint: 'jade' },
  // the wound that follows tells it
  cost: { fx: null, on: 'user', tint: 'blood' },
  // the attack draws the missile once its dice have settled (missileOf)
  bolt: { fx: null, on: 'foe', tint: 'steel' },
  hurt: { fx: 'jab', on: 'foe', tint: 'steel' },
  drain: { fx: 'drain', on: 'foe', sound: 'drain', tint: 'blood' },
  freeze: { fx: 'stasis', on: 'foe', sound: 'item_lock', tint: 'frost' },
  weaken: { fx: 'curse', on: 'foe', sound: 'item_curse', tint: 'shadow' },
  rend: { fx: 'sunder', on: 'foe', sound: 'item_sunder', tint: 'stone' },
  shove: { fx: 'push', on: 'foe', sound: 'spell_wind', tint: 'sky' },
  haul: { fx: 'pull', on: 'foe', sound: 'item_pull', tint: 'violet' },
  betray: { fx: 'charm', on: 'foe', sound: 'item_charm', tint: 'magenta' },
  hurtAll: { fx: 'tempest', on: 'user', sound: 'spell_storm', tint: 'storm' },
  freezeAll: { fx: 'frostWave', on: 'user', sound: 'spell_frost', tint: 'frost' },
  cowAll: { fx: 'fear', on: 'user', sound: 'item_curse', tint: 'shadow' },
  banish: { fx: 'holy', on: 'user', sound: 'holy', tint: 'dawn' },
  blast: { fx: 'blast', on: 'tile', sound: 'blast', tint: 'ember' },
  // the ground changing shows by itself
  ground: { fx: null, on: 'tile', tint: 'ember' },
  // vanishing here and appearing there: the hero's own move (the warp event)
  blink: { fx: null, on: 'user', tint: 'violet' },
};

/** What a bolt of a school flies as; one of no school is thrown, or a bolt of force. */
const SCHOOL_BOLT: Record<School, ItemFx> = { ember: 'ember', frost: 'rime', storm: 'bolt', grove: 'thorns' };
/** The sound of an effect that stands in for its step's usual one, or of a bolt. */
const FX_SOUND: Partial<Record<ItemFx, string>> = {
  ember: 'spell_ember', rime: 'spell_lance', bolt: 'spell_storm', acid: 'item_acid', thorns: 'item_thorns', force: 'item_force', thrown: 'swing',
  quake: 'item_quake', fireball: 'spell_ember', roots: 'item_thorns', ice: 'spell_frost', net: 'web', charm: 'item_charm', fear: 'item_curse', lightwave: 'bell',
};

interface Look {
  tint: TintId;
  bolt?: ItemFx;
  steps?: Partial<Record<StepKind, ItemFx>>;
  /** It flies back to the hand that threw it. */
  returns?: true;
}

const LOOKS: Partial<Record<FindId, Look>> = {
  // potions
  menders_flask: { tint: 'jade' },
  quickstep_vial: { tint: 'acid' },
  honeydew_amphora: { tint: 'honey' },
  lodestone_bottle: { tint: 'magenta' },
  redmist_flask: { tint: 'blood' },
  clearmind_decanter: { tint: 'sapphire' },
  nullwater_phial: { tint: 'pearl' },
  travellers_tonic: { tint: 'sky' },
  moonveil_vial: { tint: 'dawn' },
  veterans_reserve: { tint: 'honey' },
  racing_draught: { tint: 'gold' },
  nobodys_flask: { tint: 'pearl' },
  barkskin_brew: { tint: 'grove' },
  wellwater_mana: { tint: 'sapphire' },
  ironblood_elixir: { tint: 'ember' },
  changelings_cup: { tint: 'magenta' },
  threefold_guard: { tint: 'jade' },
  // scrolls
  kindling_scroll: { tint: 'ember' },
  heirs_writ: { tint: 'gold' },
  blank_page: { tint: 'pearl' },
  hopstep_scroll: { tint: 'sky' },
  smiths_brand: { tint: 'ember' },
  meadow_scroll: { tint: 'grove' },
  armourers_rite: { tint: 'steel' },
  duel_script: { tint: 'blood' },
  dread_missive: { tint: 'shadow' },
  morning_mist: { tint: 'pearl' },
  open_eye_scroll: { tint: 'dawn' },
  clamour_scroll: { tint: 'gold', steps: { freezeAll: 'lightwave' } },
  blight_scroll: { tint: 'acid', steps: { hurtAll: 'fear' } },
  surveyors_chart: { tint: 'honey' },
  hush_scroll: { tint: 'sapphire' },
  beckoning_scroll: { tint: 'violet' },
  elsewhere_scroll: { tint: 'violet' },
  thorncurse_scroll: { tint: 'grove', steps: { hurt: 'thorns' } },
  glasswing_scroll: { tint: 'sky' },
  // wands
  drippers_wand: { tint: 'acid', bolt: 'acid' },
  sweetheart_wand: { tint: 'rose', steps: { weaken: 'charm' } },
  borers_wand: { tint: 'steel' },
  cinder_wand: { tint: 'ember' },
  snowstar_wand: { tint: 'frost', steps: { freeze: 'ice' } },
  daybreak_wand: { tint: 'dawn' },
  splinterthought_wand: { tint: 'magenta' },
  locksteel_wand: { tint: 'honey' },
  turncoat_wand: { tint: 'magenta' },
  slipsilver_wand: { tint: 'pearl' },
  rootgrown_wand: { tint: 'grove', steps: { freeze: 'roots' } },
  riftseam_wand: { tint: 'violet' },
  // evokers
  menagerie_box: { tint: 'honey' },
  frostdial_vane: { tint: 'frost' },
  squall_fan: { tint: 'sky' },
  pocket_ziggurat: { tint: 'stone' },
  wishless_lamp: { tint: 'ember', steps: { blast: 'fireball' } },
  arcfork_rod: { tint: 'storm' },
  haunted_glass: { tint: 'violet' },
  bottled_tempest: { tint: 'storm' },
  crawling_sack: { tint: 'shadow' },
  tremorstone_tin: { tint: 'stone', steps: { blast: 'quake' } },
  // missiles
  greyfletch_dart: { tint: 'steel' },
  mirefang_dart: { tint: 'acid' },
  stillheart_dart: { tint: 'violet' },
  nightbell_dart: { tint: 'sapphire' },
  scatterwind_dart: { tint: 'sky' },
  forkspark_dart: { tint: 'storm', bolt: 'thrown' },
  homewood: { tint: 'honey', returns: true },
  skirmish_javelin: { tint: 'stone' },
  moonpoint_javelin: { tint: 'pearl' },
  hurling_stone: { tint: 'stone' },
  trappers_net: { tint: 'honey', steps: { freeze: 'net' } },
};

const ENTRY = new Map(CATALOGUE.map((e) => [e.id, e]));
const HANDLING: Record<string, Handling> = { potion: 'drink', scroll: 'read', thrown: 'throw' };

export interface FindLook {
  tint: TintId;
  handling: Handling;
  returns: boolean;
  /** 1; more for the rarest. */
  size: number;
}

export const hasLook = (id: FindId): boolean => id in LOOKS;

export function findLook(id: FindId): FindLook {
  const rule = FINDS[id];
  const entry = ENTRY.get(id);
  const own = LOOKS[id];
  const handling = HANDLING[entry?.family ?? ''] ?? 'raise';
  return {
    tint: own?.tint ?? (rule.kind === 'use' ? STEP_LOOKS[rule.use.steps[0][0]].tint : 'gold'),
    // a bottle meant for a foe is thrown, not drunk
    handling: handling === 'drink' && rule.kind === 'use' && rule.use.aim === 'foe' ? 'throw' : handling,
    returns: Boolean(own?.returns),
    size: (entry?.tier ?? 1) >= 4 ? 1.35 : 1,
  };
}

/** The effect of one step of find `id`. */
export function stepLook(id: FindId, step: UseStep): StepLook {
  const base = STEP_LOOKS[step[0]];
  const fx = LOOKS[id]?.steps?.[step[0]];
  return fx ? { ...base, fx, sound: FX_SOUND[fx] ?? base.sound } : base;
}

/** What flies when a bolt step of find `id` attacks. */
export function missileOf(id: FindId, school: School | null): { fx: ItemFx; sound: string } {
  const fx = LOOKS[id]?.bolt ?? (school ? SCHOOL_BOLT[school] : findLook(id).handling === 'throw' ? 'thrown' : 'force');
  return { fx, sound: FX_SOUND[fx] ?? 'ash' };
}

/** Tiles a step spreads over (0: a single place). */
export function stepReach(step: UseStep): number {
  switch (step[0]) {
    case 'hurtAll':
    case 'cowAll':
    case 'banish':
    case 'blast':
      return step[2];
    case 'freezeAll':
      return step[1];
    default:
      return 0;
  }
}
