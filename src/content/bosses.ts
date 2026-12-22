// The moves of the campaign's bosses and the Deep Vaults' four wardens, each its own (the lords and
// the named foes have theirs in bestiary/creatures.ts). A move takes the foe's turn, once every few
// rounds, when a hero is in reach; its plan shows on the board before it comes.

import type { MonsterState } from '../engine/types';
import type { Signature, SigAim, SigStep } from './bestiary/traits';
import { MONSTERS } from './monsters';

const move = (en: string, fr: string, every: number, range: number, aim: SigAim, ...steps: SigStep[]): Signature => ({ name: { en, fr }, every, range, aim, steps });

/** By the boss's name (its i18n key). */
export const BOSS_MOVES: Record<string, Signature> = {
  // the graveclaw ghoul under the lanterns: her brood answers
  'boss.matron': move('Brood Wail', 'La plainte de la couvée', 4, 5, 'nearest', ['ail', 'weak', 1, 2], ['call', 'graveclaw_ghoul', 1]),
  // the bell shakes the wits and rouses the dead
  'boss.bellringer': move('The Drowned Bell', 'La cloche noyée', 4, 7, 'all', ['mind', 1], ['fury']),
  // a chain thrown at whoever hangs back
  'boss.vaultkeeper': move('Vault Chain', 'La chaîne du caveau', 3, 6, 'farthest', ['pull'], ['strike', 2]),
  // everyone near is thrown off their feet
  'boss.gorgath': move('War Stomp', 'Le pas de guerre', 3, 2, 'all', ['push'], ['ail', 'sunder', 1, 2]),
  // the furnace doors open
  'boss.warden': move('Open Furnace', 'La fournaise ouverte', 3, 4, 'all', ['ail', 'burn', 1, 2], ['fires']),
  // the bog takes hold and closes its wounds
  'boss.reeve': move('Bog Grasp', 'L’étreinte de la tourbe', 3, 5, 'weakest', ['root'], ['ail', 'poison', 1, 2], ['heal', 1]),
  // the hall itself obeys him
  'boss.seneschal': move('Bring Down the Hall', 'Que la salle s’effondre', 3, 7, 'all', ['stones']),
  // the king speaks: wards break, and fire answers
  'boss.king': move('The King’s Sentence', 'La sentence du roi', 3, 7, 'all', ['strip'], ['fires']),
  'boss.deepWarden': move('Grave Toll', 'Le péage des tombes', 4, 6, 'weakest', ['strike', 3], ['heal', 1]),
  'boss.ashTyrant': move('Ash Storm', 'La tempête de cendre', 4, 5, 'all', ['ail', 'burn', 1, 2], ['tide', 1]),
  'boss.boneSovereign': move('Splinter Rain', 'La pluie d’esquilles', 4, 6, 'all', ['strike', 2]),
  'boss.hollowRegent': move('Hollow Hush', 'Le silence creux', 4, 6, 'all', ['strip'], ['ail', 'weak', 1, 2], ['stones']),
};

type Foe = Pick<MonsterState, 'type' | 'name'>;

/** A foe's own move, if it has one: a boss's by its name, else its kind's. */
export const moveOf = (m: Foe): Signature | undefined => (m.name && BOSS_MOVES[m.name]) || MONSTERS[m.type].signature;

/** The i18n key of its name (i18n/index.ts moveNames). */
export const moveKey = (m: Foe): string | undefined => (m.name && BOSS_MOVES[m.name] ? `sig.${m.name}` : MONSTERS[m.type].signature && `sig.${m.type}`);
