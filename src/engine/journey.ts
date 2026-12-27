// What the company does on the vale's map: walk the roads, eat, sleep, buy its supper, take a
// place's one deed, and set out on the board of the place where it stands (engine/vale.ts holds the
// map's own state).

import type { FolkId } from '../content/world/folk';
import { BEDS, PLACE_IDS, PLACES, VALE, WORKS, type DeedEffect, type PlaceDeed, type PlaceId, type Work } from '../content/world/places';
import { isWorld, placeQuestId } from '../content/world/ids';
import { WORLD_QUESTS } from '../content/world/quests';
import { QUESTS } from '../content/quests';
import type { BlessingId } from '../content/blessings';
import { companyGets, companyGold, companyPays, type Campaign } from './campaign';
import { canForge, forged } from './gear';
import { withHero } from './party';
import { heroAtk } from './queries';
import { bring, type RoadGain } from './road';
import { hash } from './rng';
import { promises } from './talk';
import type { HeroClass, PartyHero } from './types';
import { daysToReturn, deedReady, newWorld, passTime, recall, tripOf, walkRoad, wayTo, wonAt, type World } from './vale';

export const worldOf = (c: Campaign): World => recall(c.world ?? newWorld(), c.completed);

/** A quest the company comes back from onto the map: the vale's own, and a chapter begun at its ruin. */
export const fromMap = (c: Campaign, questId: string): boolean => isWorld(questId) || c.world?.chapter === questId;

/** Notes where the company sets out on a quest from: a chapter begun at its ruin, or anything from the camp. */
export function setOutOn(c: Campaign, questId: string, onMap: boolean): Campaign {
  const chapter = onMap && !isWorld(questId) ? questId : undefined;
  return c.world?.chapter === chapter ? c : { ...c, world: { ...worldOf(c), chapter } };
}

export const withWorld = (c: Campaign, world: World): Campaign => ({ ...c, world });

/** The map was explained to the company. */
export const explained = (c: Campaign): Campaign => withWorld(c, { ...worldOf(c), told: true });

/** An empty stomach: an ill omen rests on the next quest, whatever blessed it. */
export const fed = (c: Campaign, { world, hungry }: { world: World; hungry: boolean }): Campaign => (hungry ? { ...withWorld(c, world), blessing: 'omen' } : withWorld(c, world));

/** How far the company has come, as a campaign order: its chapters won, and half the vale's quests. */
const companyLevel = (c: Campaign): number =>
  Math.min(9, c.completed.length + Math.floor(worldOf(c).facts.filter((f) => WORLD_QUESTS.has(f.replace('won:', 'vale.'))).length / 2));

/** Foes or a stranger stand in the way: that comes first. */
const halted = (w: World) => Boolean(w.ambush ?? w.meeting);

/** Walks to the next place of its way (refused with somebody on the road). */
export function walkTo(c: Campaign, to: PlaceId): Campaign {
  const w = worldOf(c);
  return halted(w) ? c : fed(c, walkRoad(w, to, c.started, Math.max(1, companyLevel(c))));
}

/** Slips away from an ambush: back where it came from, a watch later. */
export function flee(c: Campaign): Campaign {
  const w = worldOf(c);
  return w.ambush ? fed(c, passTime({ ...w, ambush: undefined }, 1)) : c;
}

const untilMorning = (w: World) => VALE.watches - w.watch;

/** Sleeps by the road until morning (a new day: a meal). */
export const makeCamp = (c: Campaign): Campaign => (halted(worldOf(c)) ? c : fed(c, passTime(worldOf(c), untilMorning(worldOf(c)))));

const villageOf = (c: Campaign) => PLACES[worldOf(c).at].village;

/** The bed a village has for the company now: what it paid to have built counts. */
export function bedOf(c: Campaign): { cost: number; liftsOmen: boolean; wakes?: BlessingId } {
  const { cost, liftsOmen, work, wakes } = BEDS[villageOf(c)?.bed ?? 'inn'];
  return worldOf(c).facts.includes(`built:${work}`) ? { cost: 0, liftsOmen: true, wakes } : { cost, liftsOmen };
}

export const canSleep = (c: Campaign): string | null => (companyGold(c) < bedOf(c).cost ? 'shop.tooPoor' : null);

/** A night under a village's roof: supper is on the table, and at the inn an ill omen is slept off. */
export function sleepAtInn(c: Campaign): Campaign {
  const w = worldOf(c);
  const { village } = PLACES[w.at];
  if (!village || canSleep(c)) return c;
  const bed = bedOf(c);
  const { world } = passTime({ ...w, food: w.food + 1 }, untilMorning(w));
  const rests = bed.liftsOmen && c.blessing === 'omen' ? undefined : c.blessing;
  return { ...withWorld(companyPays(c, bed.cost), world), blessing: rests ?? bed.wakes };
}

/** What the company can have built where it stands: the first work not done yet, once its time has come. */
export function workHere(c: Campaign): Work | null {
  const { at, facts } = worldOf(c);
  return WORKS.find((x) => x.at === at && !facts.includes(`built:${x.id}`) && facts.includes(x.needs)) ?? null;
}

/** Pays for it; unchanged when the company cannot. */
export function build(c: Campaign): Campaign {
  const work = workHere(c);
  if (!work || halted(worldOf(c)) || companyGold(c) < work.cost) return c;
  const w = worldOf(c);
  return withWorld(companyPays(c, work.cost), { ...w, facts: [...w.facts, `built:${work.id}`] });
}

export const canBuyFood = (c: Campaign): string | null =>
  worldOf(c).food >= VALE.maxFood ? 'vale.foodFull' : companyGold(c) < (villageOf(c)?.meal ?? 0) ? 'shop.tooPoor' : null;

export function buyFood(c: Campaign): Campaign {
  const w = worldOf(c);
  const { village } = PLACES[w.at];
  if (!village || canBuyFood(c)) return c;
  return withWorld(companyPays(c, village.meal), { ...w, food: w.food + 1 });
}

// ---------------------------------------------------------------- the deeds of the places

/** What a deed brought, for the screen to tell. */
export type DeedGain = RoadGain | { t: 'food'; n: number } | { t: 'rune'; hero: HeroClass } | { t: 'scout' | 'fact' };

const canTakeRune = (h: PartyHero) => canForge({ ...h, gold: Infinity }, 'weaponRune') === null;

/** Who gets the forge's rune: of those whose weapon can still take one, the hero who strikes hardest. */
export const runeFor = (c: Campaign): HeroClass | null => c.party.filter(canTakeRune).reduce<PartyHero | null>((a, b) => (a && heroAtk(a) >= heroAtk(b) ? a : b), null)?.cls ?? null;

/** What the deed does. Its luck is the company's and the place's own, so loading a save again changes nothing. */
function give(c: Campaign, w: World, e: DeedEffect): { campaign: Campaign; gains: DeedGain[] } {
  switch (e[0]) {
    case 'purse':
      return { campaign: companyGets(withWorld(c, w), e[1]), gains: [{ t: 'gold', n: e[1] }] };
    case 'food': {
      const food = Math.min(VALE.maxFood, w.food + e[1]);
      return { campaign: withWorld(c, { ...w, food }), gains: [{ t: 'food', n: food - w.food }] };
    }
    case 'scout':
      return { campaign: withWorld(c, { ...w, scouted: w.day + e[1] }), gains: [{ t: 'scout' }] };
    case 'fact':
      return { campaign: withWorld(c, { ...w, facts: [...new Set([...w.facts, e[1]])] }), gains: [{ t: 'fact' }] };
    case 'rune': {
      const hero = runeFor(c)!;
      return { campaign: withHero(withWorld(c, w), hero, (h) => void Object.assign(h, forged(h, 'weaponRune'))), gains: [{ t: 'rune', hero }] };
    }
    default:
      return bring(withWorld(c, w), [e], { rng: hash(`deed:${c.started}:${w.at}:${w.deeds[w.at]}`) });
  }
}

/** Gold and goods that come again: paid once between two victories, or a company could live on them without a fight. */
const isWork = (deed: PlaceDeed) => deed.days > 0 && (deed.gives[0] === 'purse' || deed.gives[0] === 'item');

/** Why the company cannot do this place's deed though it is ready, or null. */
export function cannotDo(c: Campaign): string | null {
  const w = worldOf(c);
  const deed = PLACES[w.at].deed!;
  if (isWork(deed) && w.worked?.[w.at] === c.market.visit) return 'vale.workDone';
  if (companyGold(c) < (deed.cost ?? 0)) return 'shop.tooPoor';
  if (deed.gives[0] === 'food' && w.food >= VALE.maxFood) return 'vale.foodFull';
  return deed.gives[0] === 'rune' && !runeFor(c) ? 'vale.noRune' : null;
}

/** Does what this place has to do, and tells what came of it (null: nothing can be done now). */
export function deedDone(c: Campaign): { campaign: Campaign; gains: DeedGain[] } | null {
  const w = worldOf(c);
  const { deed } = PLACES[w.at];
  if (!deed || halted(w) || !deedReady(w) || cannotDo(c)) return null;
  const begun: World = { ...w, deeds: { ...w.deeds, [w.at]: w.day }, ...(isWork(deed) ? { worked: { ...w.worked, [w.at]: c.market.visit } } : {}) };
  // the time first, then what it brings: a blessing prayed for past midnight outlives an empty stomach
  const after = fed(deed.cost ? companyPays(c, deed.cost) : c, passTime(begun, deed.watches));
  return give(after, worldOf(after), deed.gives);
}

export const doDeed = (c: Campaign): Campaign => deedDone(c)?.campaign ?? c;

// ---------------------------------------------------------------- quests

const levelOf = (c: Campaign, quest: string) => Math.max(1, WORLD_QUESTS.get(`vale.${quest}`)!.order, companyLevel(c));

/** A place's board for the company as it stands: as hard as its own quest, or harder once they have come further. */
export const boardId = (c: Campaign, quest: string): string => placeQuestId(`vale.${quest}`, levelOf(c, quest));

/** The board to play here now: the road's ambush, the village, or a place's quest or chapter not yet won. */
export function questHere(c: Campaign): string | null {
  const w = worldOf(c);
  if (w.ambush) return w.ambush.quest;
  const place = PLACES[w.at];
  if (place.story) return wonAt(w, w.at) ? null : place.story;
  const base = place.village ? w.at : place.quest && !wonAt(w, w.at) ? place.quest : null;
  return base && boardId(c, base);
}

/** The harder board of a place won before, once new foes hold it. */
export function returnBoard(c: Campaign, at: PlaceId = worldOf(c).at): string | null {
  const w = worldOf(c);
  const { quest, again } = PLACES[at];
  return quest && again && !w.ambush && daysToReturn(w, at) === 0 ? placeQuestId(`vale.${quest}`, Math.min(9, levelOf(c, quest) + again.levels), true) : null;
}

// ---------------------------------------------------------------- where to go next

/** The place a quest is met at: the vale's own, or a chapter of the campaign. */
export const placeOf = (quest: string): PlaceId | undefined => PLACE_IDS.find((p) => (PLACES[p].story ?? PLACES[p].quest) === quest);

/** Something worth walking to: the campaign's next chapter, a promise to keep, or thanks to collect. */
export interface Errand {
  kind: 'story' | 'promise' | 'thanks';
  quest: string;
  at: PlaceId;
  folk?: FolkId;
  /** Nothing can be done for it yet. */
  later?: true;
}

/** How hard a promise is to keep: its board's level, none for an errand on foot. */
const dangerOf = (quest: string) => WORLD_QUESTS.get(`vale.${quest}`)?.order ?? 0;

/** What waits for the company, the story first. */
export function errands(c: Campaign): Errand[] {
  const w = worldOf(c);
  const chapter = QUESTS.find((q) => !c.completed.includes(q.id));
  const out: Array<Omit<Errand, 'at'> & { at?: PlaceId }> = promises(w.facts).map(({ quest, folk, due, later, to }) => ({ kind: due ? 'thanks' : 'promise', quest, folk, at: to, ...(later && { later }) }));
  // thanks first, then the promises from the lightest to the hardest
  const danger = (e: { kind: Errand['kind']; quest: string }) => (e.kind === 'promise' ? 1 + dangerOf(e.quest) : 0);
  out.sort((x, y) => danger(x) - danger(y));
  if (chapter) out.unshift({ kind: 'story', quest: chapter.id, at: placeOf(chapter.id) });
  return out.filter((e): e is Errand => e.at !== undefined && w.seen.includes(e.at));
}

/** The errand to see to next: one not above the company's level before a harder one, then the nearest (the story's, of two as near). */
export function nextErrand(c: Campaign): Errand | null {
  const w = worldOf(c);
  const level = Math.max(1, companyLevel(c));
  const far = (e: Errand) => {
    const way = wayTo(w, e.at);
    if (!way.length && e.at !== w.at) return Infinity;
    return Math.max(0, (e.kind === 'promise' ? dangerOf(e.quest) : 0) - level) * 100 + tripOf(w, way).watches;
  };
  return errands(c).filter((e) => !e.later).reduce<Errand | null>((a, b) => (a && far(a) <= far(b) ? a : b), null);
}

/** The luck of a walk through a village: its traders show the same wares until the company has won again. */
export const villageSeed = (c: Campaign, questId: string): number => hash(`village:${c.started}:${c.market.visit}:${questId}`);
