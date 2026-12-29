// From the camp into a quest, and back: the game a company begins with, and the company its end leaves.

import { isDelve } from '../../content/delve/spec';
import { questById } from '../../content/quests';
import { questBonds } from '../bonds';
import { finishQuest, pendingOffer, type Campaign } from '../campaign';
import { worldOf } from '../journey';
import { noted } from '../logbook';
import { huntOf } from '../orders';
import { createGame } from '../state';
import type { DelveMutator, GameState } from '../types';

/** A new game of a quest with the company as it stands. */
export function questGame(c: Campaign, questId: string, seed: number, mutators?: DelveMutator[]): GameState {
  const { facts, watch } = worldOf(c);
  return createGame(questById(questId), c.party, seed, {
    difficulty: c.difficulty,
    mutators,
    blessing: c.blessing,
    bonds: questBonds(c.bonds),
    hunt: huntOf(c, questId),
    ...(isDelve(questId) ? {} : { facts, cycle: c.cycle, oaths: c.oaths, lessons: c.lessons }),
    hour: watch,
  });
}

/** The company after quest `end`, won or lost (`before`: as it set out). */
export function companyAfter(before: Campaign, end: GameState): Campaign {
  const next = noted(finishQuest(before, end, questById(end.questId).reward));
  // the trinket a boss left, or one offered earlier and still to be chosen
  const offer = pendingOffer(end) ?? before.pendingTrinket;
  return offer ? { ...next, pendingTrinket: offer } : next;
}
