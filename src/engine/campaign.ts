import { BLESSING_COST, type BlessingId } from '../content/blessings';
import { CAMPAIGN, MAX_LEVEL } from '../content/growth';
import { DIFFICULTY_DEFS, difficultyOf, LESSONS, MAX_WOUNDS, WOUND_HEAL_COST } from '../content/difficulty';
import { HEROES } from '../content/heroes';
import { lootDepth } from '../content/depth';
import { cycleOf, questPay, RECKONING, swore, type OathId } from '../content/reckoning';
import type { FindId } from '../content/finds/finds';
import type { FindSlot } from '../content/finds/powers';
import { questById } from '../content/quests';
import { roadsOf, type RoadId } from '../content/road';
import { SPELLS_CARRIED, spellsOfSchool } from '../content/spells';
import { isDelve } from '../content/delve/spec';
import { isWorld, parseWorldId, questName } from '../content/world/ids';
import { placeQuest } from '../content/world/quests';
import type { RegionId } from '../content/world/region';
import { chaptersOf, regionIn } from '../content/world/regions';
import { isRune, lookedAt, ownsFind, piled, putOnFind, stowFind, takeFind, takeOffFind } from './finds/carry';
import { bondsAfter, type Bonds } from './bonds';
import { advised, carriedGrowth, choicesDue, nextChoice } from './growth';
import { withHero } from './party';
import { emptyPouch, lessTrophies, pouchAfter, trophiesIn, type Pouch } from './pouch';
import type { PastStory } from './reckoning';
import { hash, int } from './rng';
import { freshParty } from './state';
import { afterChapter, newWorld, worldAfter, type World } from './vale';
import { canForge, forgeCost, forged, forgeTrophies, type ForgeKind } from './gear';
import { DIFFICULTIES, type Difficulty, GameState, HeroClass, PartyHero, type QuestDef, RiseStat, School, SpellId, TalentId, TrinketId, TrinketOffer } from './types';

export interface Campaign {
  v: 2;
  /** The land it is played in (none: Harrow Vale). */
  region?: RegionId;
  party: PartyHero[];
  /** Quest ids won, in order. */
  completed: string[];
  /** Victories the company brought from elsewhere: a scenario's company need not be a new one (src/scenario/run.ts). */
  past?: number;
  started: number;
  /** The camp's traders: they restock with each quest won (`visit`), and what was bought since (engine/market.ts). */
  market: { visit: number; sold: string[] };
  /** Difficulty mode (omitted for 'standard'). */
  difficulty?: Difficulty;
  /** The easiest difficulty a quest was won on, once it is not simply `difficulty` (see easiestOf). */
  easiest?: Difficulty;
  /** Boss trinket offer waiting on Results so a reload never drops it. */
  pendingTrinket?: TrinketOffer;
  /** What rests on the company until its next victory (content/blessings.ts). */
  blessing?: BlessingId;
  /** The scene waiting on the road (engine/road.ts), and those met so far. */
  road?: RoadId;
  roads?: RoadId[];
  /** The company's travels in its land (engine/vale.ts); none until it first sets out. */
  world?: World;
  /** What the heroes are to each other (engine/bonds.ts, engine/fireside.ts); none until a quest brings two of them closer. */
  bonds?: Bonds;
  /** Trophies, fittings and the traders' orders (engine/pouch.ts, engine/orders.ts); none until a foe leaves a trophy or a goal is set. */
  pouch?: Pouch;
  /** The company's logbook (engine/logbook.ts); a campaign from before there was one starts it as it goes on. */
  log?: LogDates;
  /** Which Reckoning this is, 2 and more (none: the first time through), and the oaths still kept in it (content/reckoning.ts). */
  cycle?: number;
  oaths?: OathId[];
  /** The stories it ended before this one (engine/reckoning.ts). */
  stories?: PastStory[];
  /** Hard lessons: defeats in chapters not won yet, up to LESSONS.most. */
  lessons?: number;
  /** The levels' choices the heroes made alone after the last victory (CAMPAIGN.waits). */
  ownWay?: OwnChoice[];
}

/** A level's choice a hero made alone. */
export interface OwnChoice {
  cls: HeroClass;
  gain: RiseStat | TalentId;
}

/** When each line of the logbook was written, by the land's days (0: nobody noted it), in their order, and how many of them were read. */
export interface LogDates {
  lines: Array<[id: string, day: number]>;
  read: number;
}

/** Its next chapter; none: all are won. */
export const nextChapter = (c: Campaign): QuestDef | undefined => chaptersOf(c).find((q) => !c.completed.includes(q.id));

/** How far its chapters have brought it, or will with so many `more` won, as a quest's order: the next one's, or MAX_LEVEL and more past the last. (Harrow Vale's ten: as many as are won. A land of eight leaps an order here and there.) */
export const stepOf = (c: Campaign, more = 0): number => chaptersOf(c)[c.completed.length + more]?.order ?? Math.max(c.completed.length + more, MAX_LEVEL);

export function newCampaign(schools?: Partial<Record<HeroClass, School[]>>, difficulty: Difficulty = 'standard', region: RegionId = 'vale'): Campaign {
  const party = freshParty();
  for (const p of party) if (schools?.[p.cls]) p.schools = schools[p.cls]!.slice();
  return { v: 2, ...(region !== 'vale' ? { region } : {}), party, completed: [], started: Date.now(), market: { visit: 0, sold: [] }, log: { lines: [], read: 0 }, ...(difficulty !== 'standard' ? { difficulty } : {}) };
}

const easier = (a: Difficulty, b: Difficulty): Difficulty => (DIFFICULTIES.indexOf(a) < DIFFICULTIES.indexOf(b) ? a : b);

/** The easiest difficulty the company has won a quest on; null before its first victory. */
export const easiestOf = (c: Campaign): Difficulty | null => (c.completed.length || c.market.visit ? (c.easiest ?? difficultyOf(c.difficulty)) : null);

/** With a difficulty and what was won on the easiest; each is written only where it says something new, so an old save already reads right. */
function withDifficulty({ difficulty: _d, easiest: _e, ...c }: Campaign, now: Difficulty, easiest: Difficulty | null): Campaign {
  return { ...c, ...(now !== 'standard' ? { difficulty: now } : {}), ...(easiest && easiest !== now ? { easiest } : {}) };
}

/** Another difficulty from the next quest on (one under way keeps its own); what was won before is not forgotten. */
export const setDifficulty = (c: Campaign, d: Difficulty): Campaign => withDifficulty(c, d, easiestOf(c));

/**
 * Quest ids the player may start, in campaign order: every completed quest and the first one not
 * completed yet.
 */
export function unlockedQuests(c: Campaign): string[] {
  const next = nextChapter(c);
  return chaptersOf(c).filter((q) => q === next || c.completed.includes(q.id)).map((q) => q.id);
}

/** How deep the camp's traders are stocked: as the deepest quest the company may start. */
export const campDepth = (c: Campaign): number => Math.max(...unlockedQuests(c).map((id) => lootDepth(questById(id), c)));

/**
 * A trinket offer still waiting at the end of a won quest (a boss's often ends the quest at
 * once): the results screen asks for the choice and passes it to finishQuest. Null otherwise.
 */
export function pendingOffer(end: GameState): TrinketOffer | null {
  return end.phase === 'won' && end.offer ? end.offer : null;
}

/** Resolves a persisted boss trinket offer (equipping a valid choice or declining) and clears `pendingTrinket`. */
export function resolvePendingTrinket(c: Campaign, pick: TrinketId | null): Campaign {
  const offer = c.pendingTrinket;
  if (!offer) return c;
  const chosen = pick && offer.options.includes(pick) ? pick : null;
  const party = chosen
    ? c.party.map((h) => (h.cls === offer.hero ? { ...h, trinket: chosen } : h))
    : c.party;
  return { ...c, party, pendingTrinket: undefined };
}

/**
 * Folds a finished quest back into the campaign. A win keeps what the heroes
 * found plus the quest's reward (split between the heroes who survived);
 * a fallen hero returns for the next quest but loses the gold and valuables they carried.
 * Finds and trinkets go with their heroes; `pick` answers an offer still pending (null
 * or absent: declined). After a loss the party tries again as it set out, a lesson the wiser.
 */
export function finishQuest(c: Campaign, end: GameState, reward: number, pick?: TrinketId | null): Campaign {
  if (end.phase !== 'won') return teachable(c, end) ? { ...c, lessons: (c.lessons ?? 0) + 1 } : c;
  const offer = pendingOffer(end);
  const chosen = offer && pick && offer.options.includes(pick) ? pick : null;
  // (the quest's own: the camp's may have been changed since)
  const effDiff = difficultyOf(end.difficulty);
  const diffDef = DIFFICULTY_DEFS[effDiff];
  const survivors = end.heroes.filter((h) => h.alive);
  const share = survivors.length ? Math.floor(questPay(reward, end) / survivors.length) : 0;
  const party: PartyHero[] = end.heroes.map((h) => {
    const prevWounds = h.wounds ?? 0;
    // (under the Oath of Scars every fall counts, helped up or not)
    const hurt = (diffDef.woundsOnFall && !h.alive) || (swore(end, 'scars') && Boolean(h.falls));
    const wounds = hurt ? Math.min(MAX_WOUNDS, prevWounds + 1) : prevWounds;
    return {
      cls: h.cls,
      gold: h.alive ? h.gold + share : 0,
      equipment: { ...h.equipment },
      draughts: h.draughts,
      holyWater: h.holyWater,
      trapKits: h.trapKits,
      belt: { ...h.belt },
      valuables: h.alive ? h.valuables.slice() : [],
      finds: structuredClone(h.finds),
      schools: h.schools.slice(),
      ...(spellsOf(c, h.cls) ? { spells: spellsOf(c, h.cls) } : {}),
      ...(chosen && offer!.hero === h.id ? { trinket: chosen } : h.trinket ? { trinket: h.trinket } : {}),
      ...(wounds > 0 ? { wounds } : {}),
      ...learntBy(h),
      ...(h.honed ? { honed: { ...h.honed } } : {}),
      // a delve's experience goes down the stair with the hero (never into the campaign)
      ...withGrowth(end.questId, h),
    };
  });
  const bonds = bondsAfter(c.bonds, end, wonBefore(c, end.questId));
  if (bonds) c = { ...c, bonds };
  if (c.pouch || end.hunt) c = { ...c, pouch: pouchAfter(c.pouch ?? emptyPouch(), end, firstWin(c, end.questId)) };
  // a walk through a village is no victory
  if (!isWalk(end.questId)) c = withDifficulty(c, difficultyOf(c.difficulty), easier(easiestOf(c) ?? effDiff, effDiff));
  if (isWorld(end.questId)) return settled(risen(homeFromVale(c, end, party)));
  // a delve floor is not a campaign quest: its gold and finds stay, the campaign's chapters do not move
  const completed = isDelve(end.questId) || c.completed.includes(end.questId) ? c.completed : [...c.completed, end.questId];
  const next: Campaign = settled(risen({ ...c, party, completed, market: { visit: c.market.visit + 1, sold: [] }, pendingTrinket: undefined, blessing: undefined, ...(c.world ? { world: afterChapter(c.world, end) } : {}) }));
  return completed === c.completed ? next : meetRoad(next);
}

/** Whether this defeat is a hard lesson: in a chapter not won yet, below the most, and never on Grimdark nor under an oath. */
const teachable = (c: Campaign, { phase, questId, difficulty }: GameState): boolean =>
  phase === 'lost' && difficultyOf(difficulty) !== 'grimdark' && !c.oaths?.length && (c.lessons ?? 0) < LESSONS.most && chaptersOf(c).some((q) => q.id === questId) && !c.completed.includes(questId);

/** Not a first victory: a chapter or a place's quest won already, an ambush, a floor of the Deep Vaults. */
function wonBefore(c: Campaign, questId: string): boolean {
  const id = parseWorldId(questId);
  if (!id) return isDelve(questId) || c.completed.includes(questId);
  return Boolean(id.wild || id.again || c.world?.facts.includes(`won:${questName(id.base)}`));
}

/** Whether winning this quest would be a first victory (a walk through a village is none). */
export const firstWin = (c: Campaign, questId: string): boolean => !wonBefore(c, questId) && !isWalk(questId);

/** A walk through a village. (Only a place of the game's own lands is looked up: a scenario's chapter may be off the list by the time it is counted.) */
const isWalk = (questId: string): boolean => isWorld(questId) && Boolean(questById(questId).peaceful);

/** Back on the map. A walk through a village changes nothing but purses and promises: no new wares, and the company's blessing stays. */
function homeFromVale(c: Campaign, end: GameState, party: PartyHero[]): Campaign {
  const world = worldAfter(c.world ?? newWorld(c.region), end);
  if (!questById(end.questId).peaceful) return { ...c, party, world, market: { visit: c.market.visit + 1, sold: [] }, pendingTrinket: undefined, blessing: undefined };
  // one blessing rests on a company at a time: the last that was given
  const given = world.facts.filter((f) => f.startsWith('bless:')).at(-1);
  if (!given) return { ...c, party, world };
  return { ...c, party, world: { ...world, facts: world.facts.filter((f) => !f.startsWith('bless:')) }, blessing: given.slice('bless:'.length) as BlessingId };
}

/** The road's luck at this point of the campaign: the same however often a save is loaded. */
export const roadRng = (c: Campaign, what: string) => ({ rng: hash(`road:${c.started}:${c.completed.length}:${what}`) });

/** The scene that waits on the road to the next quest, one of the land's not met yet. None after the last quest, nor after a company's very first: its first levels are enough news. */
function meetRoad(c: Campaign): Campaign {
  const met = c.roads ?? [];
  const left = roadsOf(regionIn(c).id).filter((id) => !met.includes(id));
  if (!left.length || !nextChapter(c) || (c.completed.length === 1 && cycleOf(c) === 1)) return c;
  const road = left[int(roadRng(c, 'scene'), left.length)];
  return { ...c, road, roads: [...met, road] };
}

/** What a hero carries of each school is chosen between quests: the campaign's word counts, not the quest's. */
const spellsOf = (c: Campaign, cls: HeroClass) => c.party.find((h) => h.cls === cls)?.spells;

const learntBy = ({ level, rises, talents }: PartyHero): Partial<PartyHero> => ({
  ...(level ? { level } : {}),
  ...(rises?.length ? { rises: rises.slice() } : {}),
  ...(talents?.length ? { talents: talents.slice() } : {}),
});

const withGrowth = (questId: string, h: PartyHero) => {
  const growth = carriedGrowth(questId, h);
  return growth ? { growth } : {};
};

/** Why this rune cannot be forged for a hero of the company, or null. */
export const cannotForge = (c: Campaign, h: PartyHero, kind: ForgeKind): string | null =>
  canForge(h, kind) ?? (trophiesIn(c.pouch?.held ?? {}) < forgeTrophies(h, kind) ? 'forge.noTrophies' : null);

/** A hero pays for a rune on their weapon, armour or focus, and the company's pouch for the master's. */
export function forgeUpgrade(c: Campaign, cls: HeroClass, kind: ForgeKind): Campaign {
  const hero = c.party.find((h) => h.cls === cls);
  if (!hero || cannotForge(c, hero, kind)) return c;
  const trophies = forgeTrophies(hero, kind);
  return {
    ...c,
    party: c.party.map((h) => (h === hero ? { ...forged(h, kind), gold: h.gold - forgeCost(h, kind) } : h)),
    ...(trophies ? { pouch: { ...c.pouch!, held: lessTrophies(c.pouch!.held, trophies) } } : {}),
  };
}

/** Why the company cannot buy this blessing, or null. */
export const canBless = (c: Campaign, id: BlessingId): string | null =>
  swore(c, 'bare') ? 'oath.bare.why' : c.blessing === id ? 'shop.owned' : companyGold(c) < BLESSING_COST ? 'shop.tooPoor' : null;

/** The company pays together for a blessing on its next quest (it takes the place of the last, an omen too). */
export const bless = (c: Campaign, id: BlessingId): Campaign => (canBless(c, id) ? c : { ...companyPays(c, BLESSING_COST), blessing: id });

// ---------------------------------------------------------------- levels

/** The side quests of its land a company has won. */
export const sidesWon = (c: Campaign): number => (c.world?.facts ?? []).filter((f) => f.startsWith('won:') && placeQuest(f.slice('won:'.length))).length;

/** How far the company has come, as a campaign order (0 to 9): its chapters won, and half the land's side quests. */
export const companyLevel = (c: Campaign): number => Math.min(MAX_LEVEL - 1, stepOf(c) + Math.floor(sidesWon(c) / 2));

/** The victories a company brings with it into a scenario: a story it has ended counts whole. */
export const veteranOf = (c: Campaign): number => (cycleOf(c) > 1 ? MAX_LEVEL - 1 : companyLevel(c));

/** The chapters it takes there to gain a level of a Reckoning. */
export const levelEvery = (c: Pick<Campaign, 'region'>): number => chaptersOf(c).length / RECKONING.levels;

/** The level a company that has set out again has reached: it began at MAX_LEVEL, and each Reckoning that hardens gives as many more. */
const levelAgain = (c: Campaign): number =>
  Math.min(CAMPAIGN.maxLevel, MAX_LEVEL + (cycleOf(c) - 2) * RECKONING.levels + Math.floor((c.completed.length * RECKONING.levels) / chaptersOf(c).length));

/** The company with the levels its victories earned (those it brought from elsewhere too). A level is never lost. */
export function risen(c: Campaign): Campaign {
  const earned = cycleOf(c) > 1 ? levelAgain(c) : 1 + Math.min(MAX_LEVEL - 1, companyLevel(c) + (c.past ?? 0));
  return c.party.every((h) => (h.level ?? 1) >= earned) ? c : { ...c, party: c.party.map((h) => ({ ...h, level: Math.max(h.level ?? 1, earned) })) };
}

/** Each hero with more than CAMPAIGN.waits choices left waiting makes the oldest of them alone; what they took is noted for the company to read (`ownWay`), until the next victory. */
function settled({ ownWay: _, ...c }: Campaign): Campaign {
  let next: Campaign = c;
  const took: OwnChoice[] = [];
  for (const { cls } of c.party)
    for (;;) {
      const h = next.party.find((p) => p.cls === cls)!;
      if (choicesDue(h).length <= CAMPAIGN.waits) break;
      const gain = advised(h)!;
      took.push({ cls, gain });
      next = choose(next, cls, gain);
    }
  return took.length ? { ...next, ownWay: took } : next;
}

/** The heroes with a level's choice to make, in the party's order. */
export const learners = (c: Campaign): HeroClass[] => c.party.filter(nextChoice).map((h) => h.cls);

/** Makes a hero's next choice (unchanged when it does not offer `gain`). */
export const choose = (c: Campaign, cls: HeroClass, gain: RiseStat | TalentId): Campaign =>
  withHero(c, cls, (h) => {
    const choice = nextChoice(h);
    if (!choice?.options.some((o) => o === gain)) return;
    if (choice.kind === 'talent') h.talents = [...(h.talents ?? []), gain as TalentId];
    else h.rises = [...(h.rises ?? []), gain as RiseStat];
  });

/** The choices of their levels a hero has made. */
export const choicesMade = (h: PartyHero): number => (h.rises?.length ?? 0) + (h.talents?.length ?? 0);

export const retrainCost = (h: PartyHero): number => choicesMade(h) * CAMPAIGN.retrain;

/** Why a hero of the company cannot take their choices back, or null. */
export const canRetrain = (c: Campaign, h: PartyHero): string | null => (swore(c, 'stone') ? 'oath.stone.why' : !choicesMade(h) ? 'retrain.nothing' : h.gold < retrainCost(h) ? 'shop.tooPoor' : null);

/** A hero pays to have every choice back, to make again. */
export const retrain = (c: Campaign, cls: HeroClass): Campaign =>
  withHero(c, cls, (h) => {
    if (canRetrain(c, h)) return;
    h.gold -= retrainCost(h);
    delete h.rises;
    delete h.talents;
  });

export const companyGold = (c: Campaign): number => c.party.reduce((n, h) => n + h.gold, 0);

/** Takes gold from the company, evenly as far as the purses allow. */
export function companyPays(c: Campaign, cost: number): Campaign {
  const left = c.party.map((h) => h.gold);
  for (let k = cost; k > 0; k--) left[left.indexOf(Math.max(...left))] -= 1;
  return { ...c, party: c.party.map((h, i) => ({ ...h, gold: left[i] })) };
}

/** Gold for the company, shared evenly. */
export const companyGets = (c: Campaign, n: number): Campaign => ({
  ...c,
  party: c.party.map((h, i) => ({ ...h, gold: h.gold + Math.floor(n / c.party.length) + (i < n % c.party.length ? 1 : 0) })),
});

/** Checks whether a hero can pay to tend one Grimdark wound at the camp. */
export function canHealWound(p: PartyHero): string | null {
  if ((p.wounds ?? 0) <= 0) return 'shop.noWounds';
  if (p.gold < WOUND_HEAL_COST) return 'shop.tooPoor';
  return null;
}

/** Spends WOUND_HEAL_COST gold from the hero to remove one Grimdark wound. */
export function healWound(c: Campaign, cls: HeroClass): Campaign {
  const hero = c.party.find((h) => h.cls === cls);
  if (!hero || canHealWound(hero)) return c;
  const nextWounds = (hero.wounds ?? 0) - 1;
  const party = c.party.map((h) => {
    if (h.cls !== cls) return h;
    const copy: PartyHero = { ...h, gold: h.gold - WOUND_HEAL_COST };
    if (nextWounds > 0) copy.wounds = nextWounds;
    else delete copy.wounds;
    return copy;
  });
  return { ...c, party };
}

/** Transfers gold between two heroes in the company (capped to sender's purse). */
export function transferGold(c: Campaign, from: HeroClass, to: HeroClass, amount: number): Campaign {
  if (from === to || amount <= 0) return c;
  const src = c.party.find((h) => h.cls === from);
  const dst = c.party.find((h) => h.cls === to);
  if (!src || !dst) return c;
  const moved = Math.min(src.gold, Math.floor(amount));
  if (!(moved > 0)) return c;
  const party = c.party.map((h) => (h.cls === from ? { ...h, gold: h.gold - moved } : h.cls === to ? { ...h, gold: h.gold + moved } : h));
  return { ...c, party };
}

/** Updates a caster's chosen spell schools between quests. */
export function setHeroSchools(c: Campaign, cls: HeroClass, schools: School[]): Campaign {
  const limit = HEROES[cls].schools;
  if (limit <= 0) return c;
  const unique = [...new Set(schools)].slice(0, limit);
  if (unique.length !== limit) return c;
  const party = c.party.map((h) => (h.cls === cls ? { ...h, schools: unique } : h));
  return { ...c, party };
}

/** Chooses the spells of a school a hero carries (refused unless as many as they carry, all of it). */
export function setCarriedSpells(c: Campaign, cls: HeroClass, school: School, ids: SpellId[]): Campaign {
  const chosen = spellsOfSchool(school).map((sp) => sp.id).filter((id) => ids.includes(id));
  if (chosen.length !== SPELLS_CARRIED || ids.length !== SPELLS_CARRIED) return c;
  return withHero(c, cls, (h) => {
    h.spells = { ...h.spells, [school]: chosen };
  });
}

// ---------------------------------------------------------------- finds between quests

/** A hero wears a find they carry. */
export const campWear = (c: Campaign, cls: HeroClass, id: FindId): Campaign => withHero(c, cls, (h) => putOnFind(h, id));

/** A hero takes off what a slot holds. */
export const campShed = (c: Campaign, cls: HeroClass, slot: FindSlot): Campaign => withHero(c, cls, (h) => takeOffFind(h, slot));

/** A hero hands a find that is not worn to another (never a rune: each hero knows it). */
export function campGive(c: Campaign, from: HeroClass, to: HeroClass, id: FindId): Campaign {
  if (from === to || isRune(id)) return c;
  let given: ReturnType<typeof takeFind> = null;
  const next = withHero(c, from, (h) => {
    given = takeFind(h, id);
  });
  return given ? withHero(next, to, (h) => stowFind(h, id, given!)) : c;
}

/** The player has looked at these finds of a hero's. */
export const campLook = (c: Campaign, cls: HeroClass, ids: readonly FindId[]): Campaign => withHero(c, cls, (h) => lookedAt(h, ids));

/** How many of each find a company has; a rune counts once, however many heroes learned it. */
function findCounts(party: readonly PartyHero[]): Map<FindId, number> {
  const out = new Map<FindId, number>();
  const add = (id: FindId, n: number) => out.set(id, isRune(id) ? 1 : (out.get(id) ?? 0) + n);
  for (const { finds } of party) {
    for (const id of [...Object.values(finds.worn), ...finds.spare]) add(id, 1);
    for (const p of finds.pack) add(p.id, piled(p));
  }
  return out;
}

/** The finds a company has and had not before (what a quest brought), one entry each. */
export function findsGained(before: readonly PartyHero[], after: readonly PartyHero[]): FindId[] {
  const had = findCounts(before);
  return [...findCounts(after)].flatMap(([id, n]) => new Array<FindId>(Math.max(0, n - (had.get(id) ?? 0))).fill(id));
}

/** Who has a find now, each once: those who gained one since `before` first. */
export function holdersOf(party: readonly PartyHero[], id: FindId, before: readonly PartyHero[]): HeroClass[] {
  const count = (h?: PartyHero) => (h && findCounts([h]).get(id)) ?? 0;
  const had = (h: PartyHero) => count(before.find((b) => b.cls === h.cls));
  return party.filter((h) => ownsFind(h, id)).sort((a, b) => Number(count(b) > had(b)) - Number(count(a) > had(a))).map((h) => h.cls);
}
