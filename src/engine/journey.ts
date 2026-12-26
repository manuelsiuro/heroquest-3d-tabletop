// What the company does on the vale's map: walk the roads, eat, sleep, buy its supper, take a
// place's one deed, and set out on the board of the place where it stands (engine/vale.ts holds the
// map's own state).

import { PLACES, VALE, type PlaceId } from '../content/world/places';
import { isWorld, placeQuestId } from '../content/world/ids';
import { WORLD_QUESTS } from '../content/world/quests';
import { companyGold, companyPays, type Campaign } from './campaign';
import { deedReady, newWorld, passTime, recall, walkRoad, type World } from './vale';

export const worldOf = (c: Campaign): World => recall(c.world ?? newWorld(), c.completed);

/** A quest the company comes back from onto the map: the vale's own, and a chapter begun at its ruin. */
export const fromMap = (c: Campaign, questId: string): boolean => isWorld(questId) || c.world?.chapter === questId;

/** Notes where the company sets out on a quest from: a chapter begun at its ruin, or anything from the camp. */
export function setOutOn(c: Campaign, questId: string, onMap: boolean): Campaign {
  const chapter = onMap && !isWorld(questId) ? questId : undefined;
  return c.world?.chapter === chapter ? c : { ...c, world: { ...worldOf(c), chapter } };
}

const withWorld = (c: Campaign, world: World): Campaign => ({ ...c, world });

/** An empty stomach: an ill omen rests on the next quest, whatever blessed it. */
const fed = (c: Campaign, { world, hungry }: { world: World; hungry: boolean }): Campaign => (hungry ? { ...withWorld(c, world), blessing: 'omen' } : withWorld(c, world));

/** How far the company has come, as a campaign order: its chapters won, and half the vale's quests. */
const companyLevel = (c: Campaign): number =>
  Math.min(9, c.completed.length + Math.floor(worldOf(c).facts.filter((f) => WORLD_QUESTS.has(f.replace('won:', 'vale.'))).length / 2));

/** Walks to the next place of its way (refused with foes on the road). */
export function walkTo(c: Campaign, to: PlaceId): Campaign {
  const w = worldOf(c);
  return w.ambush ? c : fed(c, walkRoad(w, to, c.started, Math.max(1, companyLevel(c))));
}

/** Slips away from an ambush: back where it came from, a watch later. */
export function flee(c: Campaign): Campaign {
  const w = worldOf(c);
  return w.ambush ? fed(c, passTime({ ...w, ambush: undefined }, 1)) : c;
}

const untilMorning = (w: World) => VALE.watches - w.watch;

/** Sleeps by the road until morning (a new day: a meal). */
export const makeCamp = (c: Campaign): Campaign => (worldOf(c).ambush ? c : fed(c, passTime(worldOf(c), untilMorning(worldOf(c)))));

export const canSleep = (c: Campaign): string | null => (companyGold(c) < VALE.inn ? 'shop.tooPoor' : null);

/** A night at the inn: supper is on the table, and an ill omen is slept off. */
export function sleepAtInn(c: Campaign): Campaign {
  const w = worldOf(c);
  if (!PLACES[w.at].village || canSleep(c)) return c;
  const { world } = passTime({ ...w, food: w.food + 1 }, untilMorning(w));
  const paid = companyPays(c, VALE.inn);
  return { ...withWorld(paid, world), ...(c.blessing === 'omen' ? { blessing: undefined } : {}) };
}

export const canBuyFood = (c: Campaign): string | null => (worldOf(c).food >= VALE.maxFood ? 'vale.foodFull' : companyGold(c) < VALE.foodCost ? 'shop.tooPoor' : null);

export function buyFood(c: Campaign): Campaign {
  const w = worldOf(c);
  if (!PLACES[w.at].village || canBuyFood(c)) return c;
  return withWorld(companyPays(c, VALE.foodCost), { ...w, food: w.food + 1 });
}

/** Does what this place has to do: gather food, pray, or dig. */
export function doDeed(c: Campaign): Campaign {
  const w = worldOf(c);
  const deed = PLACES[w.at].deed;
  if (!deed || w.ambush || !deedReady(w)) return c;
  const done = { ...w, deeds: { ...w.deeds, [w.at]: w.day } };
  switch (deed.id) {
    case 'forage':
      return fed(c, passTime({ ...done, food: Math.min(VALE.maxFood, w.food + VALE.forage) }, 1));
    case 'pray':
      return { ...withWorld(c, done), blessing: 'calm' };
    case 'dig': {
      const share = Math.floor(VALE.dig / c.party.length);
      return { ...withWorld(c, done), party: c.party.map((h) => ({ ...h, gold: h.gold + share })) };
    }
  }
}

/** A place's board for the company as it stands: as hard as its own quest, or harder once they have come further. */
export const boardId = (c: Campaign, quest: string): string => placeQuestId(`vale.${quest}`, Math.max(1, WORLD_QUESTS.get(`vale.${quest}`)!.order, companyLevel(c)));

/** The board to play here now: the road's ambush, the village, or a place's quest or chapter not yet won. */
export function questHere(c: Campaign): string | null {
  const w = worldOf(c);
  if (w.ambush) return w.ambush.quest;
  const place = PLACES[w.at];
  if (place.story) return w.facts.includes(`won:${place.story}`) ? null : place.story;
  const base = place.village ? w.at : place.quest && !w.facts.includes(`won:${place.quest}`) ? place.quest : null;
  return base && boardId(c, base);
}
