// The moves of the bosses: the campaign's, the vale's, the four lands', the Deep Vaults' four wardens, each its own,
// and those the lords (bestiary/habitats.ts) turn to when hard pressed. A boss has two acts: at
// `phase2At` Body it changes, and so does its move. A move with a `mark` is announced a round
// ahead: its tiles show on the board, and it falls on whoever still stands there, unless enough
// wounds (or a hold: engine/hold.ts) break it first.

import type { MonsterState } from '../engine/types';
import type { CreatureId } from './bestiary/creatures';
import type { LORDS } from './bestiary/habitats';
import type { Mark, Signature, SigAim, SigStep } from './bestiary/traits';
import { MONSTERS } from './monsters';

export const BOSS = {
  /** The share of its full Body a boss must lose to drop the move it prepares, unless the move says otherwise. */
  breaks: 0.34,
  /** A boss that was held shakes off every other hold for so many rounds. */
  steadyRounds: 2,
  /** At most so many of a move's tiles turn to rubble or embers. */
  groundTiles: 6,
  /** How long the embers a move leaves keep glowing, in rounds. */
  embersRounds: 2,
};

const move = (en: string, fr: string, every: number, range: number, aim: SigAim, mark: Mark, steps: SigStep[], more: Pick<Signature, 'breaks' | 'wait'> = {}): Signature => ({ name: { en, fr }, every, range, aim, mark, steps, ...more });

export const MOVES = {
  // the graveclaw ghoul under the lanterns: her brood answers, then she sits down to eat
  broodWail: move('Brood Wail', 'La plainte de la couvée', 4, 5, 'nearest', ['under', 0], [['ail', 'weak', 1, 2], ['call', 'graveclaw_ghoul', 1]]),
  tableLaid: move('The Table Is Laid', 'La table est mise', 3, 5, 'all', ['round', 2], [['strike', 4], ['heal', 1]]),
  // the bell shakes the wits of whoever hears it full on; the last toll reaches everybody
  drownedBell: move('The Drowned Bell', 'La cloche noyée', 4, 7, 'all', ['sight'], [['mind', 1], ['fury']]),
  lastToll: move('The Last Toll', 'Le dernier glas', 4, 12, 'all', ['all'], [['hurt', 2]], { breaks: 0.01, wait: 2 }),
  // a chain thrown at whoever hangs back; then the doors shut on whoever would leave
  vaultChain: move('Vault Chain', 'La chaîne du caveau', 3, 6, 'farthest', ['line'], [['pull'], ['strike', 3]]),
  onCredit: move('Nobody Leaves on Credit', 'Personne ne sort à crédit', 3, 8, 'all', ['far', 2], [['strike', 4], ['ail', 'slow', 2, 2]]),
  // everyone near is thrown off their feet; then the four knives of his scars
  warStomp: move('War Stomp', 'Le pas de guerre', 3, 3, 'all', ['round', 1], [['push'], ['ail', 'sunder', 1, 2]]),
  fourKnives: move('Four Knives', 'Quatre couteaux', 3, 7, 'all', ['cross'], [['strike', 4]]),
  // the furnace doors open, then every fire it lent comes home
  openFurnace: move('Open Furnace', 'La fournaise ouverte', 3, 4, 'all', ['round', 2], [['hurt', 1], ['ail', 'burn', 1, 2]]),
  fireHome: move('The Fire Called Home', 'Le feu rappelé', 3, 6, 'all', ['under', 1], [['strike', 4], ['ground', 'embers']]),
  // the bog takes hold and closes its wounds, then the water itself rises
  bogGrasp: move('Bog Grasp', 'L’étreinte de la tourbe', 3, 5, 'weakest', ['under', 1], [['root'], ['ail', 'poison', 1, 2], ['heal', 1]]),
  highWater: move('High Water', 'La crue', 3, 8, 'all', ['water'], [['hurt', 2], ['ail', 'slow', 2, 1]]),
  // the hall itself obeys him, until he stops holding it up
  hallDown: move('Bring Down the Hall', 'Que la salle s’effondre', 3, 7, 'all', ['under', 0], [['hurt', 2], ['ground', 'rubble']]),
  letsGo: move('He Lets Go', 'Il lâche le toit', 3, 7, 'all', ['open'], [['hurt', 2], ['ground', 'rubble']]),
  // the king speaks to all he sees: wards break, fire answers and the dead rise to it; then he comes for one debtor
  sentence: move('The King’s Sentence', 'La sentence du roi', 2, 7, 'all', ['sight'], [['strip'], ['hurt', 3], ['ground', 'embers'], ['call', 'skeleton', 2]]),
  inPerson: move('We Collect in Person', 'Nous encaissons en personne', 2, 9, 'weakest', ['lone'], [['hurt', 5], ['heal', 2]]),
  // the vale's
  pounce: move('The Long Leap', 'Le grand bond', 3, 6, 'farthest', ['under', 0], [['strike', 4]]),
  packCloses: move('The Pack Closes', 'La meute se referme', 3, 7, 'weakest', ['lone'], [['strike', 6], ['root']]),
  bounty: move('Marked for Bounty', 'Tête mise à prix', 3, 8, 'weakest', ['under', 0], [['strike', 4], ['ail', 'slow', 2, 2]]),
  onDelivery: move('Paid on Delivery', 'Payé à la livraison', 3, 9, 'weakest', ['line'], [['strike', 5], ['root']]),
  trunkSwing: move('The Toll', 'Le péage', 3, 3, 'all', ['round', 1], [['strike', 4], ['push']]),
  priceUp: move('The Price Went Up', 'Le prix a monté', 3, 7, 'all', ['cross'], [['strike', 4], ['ground', 'rubble']]),
  whenCalled: move('Collected When Called', 'Perçu à l’appel', 3, 8, 'farthest', ['line'], [['strike', 5], ['push']]),
  barrowCold: move('Barrow Cold', 'Le froid du tertre', 3, 4, 'all', ['round', 2], [['ail', 'weak', 1, 2], ['hurt', 1]]),
  lidCloses: move('The Lid Closes', 'Le couvercle se referme', 3, 7, 'all', ['sight'], [['root'], ['hurt', 1]]),
  // the coast's: the bell goes out in rings, then the wreck fills and turns round him; and eight arms, straight out
  bellRings: move('The Bell Goes Out', 'La cloche au large', 3, 9, 'all', ['waves'], [['hurt', 2], ['mind', 1]]),
  underTow: move('The Eddy', 'Le tourbillon', 3, 8, 'all', ['open'], [['pull'], ['strike', 4]]),
  eightArms: move('Eight Arms', 'Huit bras', 3, 7, 'all', ['star'], [['strike', 4], ['pull']]),
  // the dunes': the light goes from mirror to mirror, then the dial turns; and the nurse hates a whisper
  lightCrosses: move('Light Crosses the Hall', 'La lumière traverse', 3, 12, 'all', ['beam'], [['hurt', 2], ['ail', 'burn', 1, 2]]),
  dialTurns: move('The Dial Turns', 'Le cadran tourne', 3, 12, 'nearest', ['side'], [['strip'], ['hurt', 3]]),
  noWhispering: move('No Whispering', 'On ne chuchote pas', 3, 7, 'all', ['together'], [['hurt', 1], ['root']]),
  // the Marches': the cold comes for those who stand alone, then nothing may stir; and a look that turns
  coldComesIn: move('The Cold Comes In', 'Le froid entre', 3, 9, 'all', ['apart'], [['hurt', 2], ['ail', 'slow', 2, 1]]),
  nothingStirs: move('Let Nothing Stir', 'Que rien ne bouge', 3, 9, 'all', ['still'], [['strike', 5], ['root']]),
  whereHeLooks: move('Where He Looks', 'Là où il regarde', 3, 10, 'farthest', ['side'], [['hurt', 1], ['ail', 'weak', 1, 2]]),
  // the Greendeep's: the roots run straight out from her tree, then the dead remember; and jaws at work in the walls
  rootsRise: move('The Roots Come Up', 'Les racines remontent', 3, 8, 'all', ['star'], [['root'], ['strike', 3]]),
  sharedMemory: move('They Remember You', 'Ils se souviennent de vous', 3, 8, 'all', ['together'], [['hurt', 2], ['heal', 1], ['call', 'peatbound_dead', 1]]),
  inTheWood: move('Something in the Wood', 'Quelque chose dans le bois', 3, 6, 'all', ['walls'], [['strike', 4], ['ground', 'rubble']]),
  // the Deep Vaults' four
  graveToll: move('Grave Toll', 'Le péage des tombes', 4, 6, 'weakest', ['under', 0], [['strike', 4], ['heal', 1]]),
  gravesOpen: move('Every Grave Opens', 'Toutes les tombes s’ouvrent', 3, 7, 'all', ['open'], [['strike', 4], ['root']]),
  ashStorm: move('Ash Storm', 'La tempête de cendre', 4, 5, 'all', ['sight'], [['ail', 'burn', 1, 2], ['tide', 1]]),
  stormEye: move('The Eye of the Storm', 'L’œil de la tempête', 3, 8, 'all', ['far', 1], [['hurt', 2]]),
  splinterRain: move('Splinter Rain', 'La pluie d’esquilles', 4, 6, 'all', ['under', 1], [['strike', 3]]),
  marrowLances: move('Marrow Lances', 'Les lances de moelle', 3, 8, 'all', ['cross'], [['strike', 5]]),
  hollowHush: move('Hollow Hush', 'Le silence creux', 4, 6, 'all', ['under', 0], [['strip'], ['ail', 'weak', 1, 2], ['hurt', 1]]),
  heirCollects: move('The Heir Collects', 'L’héritier encaisse', 3, 8, 'weakest', ['lone'], [['hurt', 3], ['mind', 1]]),
  // the lords', shared by those of one nature
  nothingStands: move('Nothing Left Standing', 'Plus rien debout', 3, 5, 'all', ['round', 2], [['strike', 4], ['push']]),
  underGaze: move('Under Its Gaze', 'Sous son regard', 3, 7, 'all', ['sight'], [['hurt', 1], ['ail', 'weak', 1, 2]]),
  floorGives: move('The Floor Gives', 'Le sol cède', 3, 7, 'all', ['open'], [['strike', 3], ['ground', 'rubble']]),
  fourWinds: move('The Four Winds', 'Les quatre vents', 3, 8, 'all', ['cross'], [['strike', 4], ['push']]),
  singledOut: move('Singled Out', 'Il n’en veut qu’un', 3, 8, 'weakest', ['lone'], [['strike', 6]]),
} satisfies Record<string, Signature>;
export type MoveId = keyof typeof MOVES;
export const MOVE_IDS = Object.keys(MOVES) as MoveId[];

/** The moves of a boss's first and second act, by its name (an i18n key); no first: its kind's own (bestiary/creatures.ts). */
export const BOSS_ACTS: Record<string, { first?: MoveId; second: MoveId }> = {
  'boss.matron': { first: 'broodWail', second: 'tableLaid' },
  'boss.bellringer': { first: 'drownedBell', second: 'lastToll' },
  'boss.vaultkeeper': { first: 'vaultChain', second: 'onCredit' },
  'boss.gorgath': { first: 'warStomp', second: 'fourKnives' },
  'boss.warden': { first: 'openFurnace', second: 'fireHome' },
  'boss.reeve': { first: 'bogGrasp', second: 'highWater' },
  'boss.seneschal': { first: 'hallDown', second: 'letsGo' },
  'boss.king': { first: 'sentence', second: 'inPerson' },
  'boss.greymuzzle': { first: 'pounce', second: 'packCloses' },
  'boss.corwen': { first: 'bounty', second: 'onDelivery' },
  'boss.tollkeeper': { first: 'trunkSwing', second: 'priceUp' },
  // (he calls his wolves first, as every warlord of the mantle does)
  'boss.mantle': { second: 'whenCalled' },
  'boss.thane': { first: 'barrowCold', second: 'lidCloses' },
  // (Old Many does first as every kraken does)
  'boss.oldmany': { second: 'eightArms' },
  'boss.vane': { first: 'bellRings', second: 'underTow' },
  'boss.nurse': { first: 'noWhispering', second: 'lidCloses' },
  'boss.regent': { first: 'lightCrosses', second: 'dialTurns' },
  'boss.watchman': { first: 'whereHeLooks', second: 'stormEye' },
  'boss.ysolt': { first: 'coldComesIn', second: 'nothingStirs' },
  'boss.weevil': { first: 'inTheWood', second: 'nothingStands' },
  'boss.osmerelda': { first: 'rootsRise', second: 'sharedMemory' },
  'boss.deepWarden': { first: 'graveToll', second: 'gravesOpen' },
  'boss.ashTyrant': { first: 'ashStorm', second: 'stormEye' },
  'boss.boneSovereign': { first: 'splinterRain', second: 'marrowLances' },
  'boss.hollowRegent': { first: 'hollowHush', second: 'heirCollects' },
};

/** What each lord turns to when hard pressed: the brutes sweep, the watchers stare, the heavy ones break the floor. */
const LORD_SECOND: Record<keyof typeof LORDS, MoveId> = {
  wolfmantle_warlord: 'singledOut',
  iron_crowned_sorcerer: 'fourWinds',
  fenlord_dragon: 'nothingStands',
  moltencrown_tyrant: 'nothingStands',
  gilded_nagaraja: 'underGaze',
  redmantle_kraken: 'nothingStands',
  ambercrown_monarch: 'floorGives',
  stormspear_titan: 'fourWinds',
  thunderwing: 'singledOut',
  gloamwing_dragon: 'singledOut',
  fortress_dragon: 'nothingStands',
  mercury_dragon: 'floorGives',
  bonecaller: 'fourWinds',
  tarnished_monarch: 'singledOut',
  lapis_godking: 'underGaze',
  manymaw_abomination: 'singledOut',
  crowned_golddrake: 'nothingStands',
  deepspawn_colossus: 'floorGives',
  starmask_binder: 'underGaze',
  riftshell_crab: 'nothingStands',
  brokenhalo_herald: 'fourWinds',
  slagwing_archfiend: 'singledOut',
  glacierhide_archfiend: 'floorGives',
  fossilwing_dragon: 'singledOut',
  ironspire_archduke: 'fourWinds',
  crimsonrobe_hellmonarch: 'singledOut',
  rimecrown_colossus: 'floorGives',
  bonecrown_queen: 'underGaze',
  threebrow_warlord: 'nothingStands',
  thousandeyed_harlequin: 'underGaze',
  stormveil_magister: 'fourWinds',
  blazecrown_warlord: 'nothingStands',
  pallsmoke_plaguelord: 'underGaze',
  mirebristle_sovereign: 'floorGives',
  gildedbolt_queen: 'fourWinds',
  timberclub_cyclops: 'floorGives',
  goldlinen_colossus: 'underGaze',
  blindfold_paladin: 'fourWinds',
  prismscale_empress: 'underGaze',
  sixwinged_radiance: 'underGaze',
  crownneck_hydra: 'nothingStands',
  northgale_centaur: 'singledOut',
};

/** A foe, or its placement (which has no phase yet). */
type Foe = Pick<MonsterState, 'type'> & Partial<Pick<MonsterState, 'name' | 'boss' | 'phase' | 'move' | 'move2'>>;

/** Steps that wait on their own (stones and fire show before they fall) or carry the foe off: such a move is never announced twice. */
const SELF_TOLD = new Set<SigStep[0]>(['stones', 'fires', 'blink']);
/** Steps that touch nobody. */
const QUIET = new Set<SigStep[0]>(['call', 'heal', 'tide', 'fury', 'blink']);

/** A kind's own move as a boss uses it: announced under those it aims at, when it harms and its steps let it. */
const asBoss = (sg: Signature): Signature => (sg.mark || sg.steps.some(([k]) => SELF_TOLD.has(k)) || sg.steps.every(([k]) => QUIET.has(k)) ? sg : { ...sg, mark: ['under', 0] });

/** The move a boss changes to in its second act, if it has another. */
export const secondOf = (m: Foe): MoveId | undefined => (m.boss ? (m.move2 ?? (m.name && BOSS_ACTS[m.name]?.second) ?? LORD_SECOND[m.type as CreatureId & keyof typeof LORDS]) || undefined : undefined);

/** The library's move foe m uses now; none: its kind's own, if it has one. */
const libraryMove = (m: Foe): MoveId | undefined => {
  if (!m.boss) return undefined;
  return (m.phase === 2 ? secondOf(m) : undefined) ?? m.move ?? (m.name ? BOSS_ACTS[m.name]?.first : undefined);
};

/** A foe's own move, if it has one: a boss's by its act, else its kind's. */
export function moveOf(m: Foe): Signature | undefined {
  const id = libraryMove(m);
  if (id) return MOVES[id];
  const own = MONSTERS[m.type].signature;
  return own && m.boss ? asBoss(own) : own;
}

/** The i18n key of its name (i18n/index.ts moveNames). */
export function moveKey(m: Foe): string | undefined {
  const id = libraryMove(m);
  return id ? `sig.${id}` : MONSTERS[m.type].signature && `sig.${m.type}`;
}

/** The Body foe m, with `maxBody` in full, must lose for its announced move to break. */
export const breaksAt = (sg: Signature, maxBody: number): number => Math.max(1, Math.ceil(maxBody * (sg.breaks ?? BOSS.breaks)));
