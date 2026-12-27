// What a quest that is over changes for good. Written down the moment its last action is taken:
// leaving or reloading while that action still plays on the table changes nothing about it.
import { questById } from '../content/quests';
import { finishQuest, pendingOffer, type Campaign } from '../engine/campaign';
import { noted } from '../engine/logbook';
import type { Tally } from '../engine/tally';
import type { GameState } from '../engine/types';
import { loadBook, saveBook, writeQuest, type Written } from './book';
import { clearQuest, dailyStore, saveCampaign } from './saves';

/** The campaign after quest `s`, won or lost (`before`: as the company set out), with the company's book. `day`: today's vault, which the campaign knows nothing of. */
export function recordEnd(before: Campaign, s: GameState, o: { tally: Tally; gold: number; day?: string; now: number }): { next: Campaign; written?: Written } {
  const quest = questById(s.questId);
  let next = before;
  if (o.day) dailyStore(o.day).clear();
  else {
    next = noted(finishQuest(before, s, quest.reward));
    // the trinket a boss left, or one offered earlier and still to be chosen
    const offer = pendingOffer(s) ?? before.pendingTrinket;
    if (offer) next = { ...next, pendingTrinket: offer };
    clearQuest();
    saveCampaign(next);
  }
  // a walk through the village is no quest to write about
  if (quest.peaceful) return { next };
  const written = writeQuest(loadBook(), s, o.tally, next, o);
  saveBook(written.book);
  return { next, written };
}
