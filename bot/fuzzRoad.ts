// The random traveller: a company that goes anywhere its land lets it, camps, eats, does the deeds, meets whom it
// meets, talks with everybody and wins its boards without a fight (those are ./fuzz.ts). What the map promised
// before each step must be what came of it, and the campaign must stay sound and open the same from its save.

import { questById } from '../src/content/quests';
import { parseWorldId } from '../src/content/world/ids';
import { MEETINGS } from '../src/content/world/meetings';
import { PLACES, VALE, type PlaceId } from '../src/content/world/places';
import type { RegionId } from '../src/content/world/region';
import { chaptersOf, REGIONS } from '../src/content/world/regions';
import { companyGets, companyGold, finishQuest, newCampaign, resolvePendingTrinket, unlockedQuests, type Campaign } from '../src/engine/campaign';
import { bedOf, build, buyFood, campMeals, canBuyFood, canSleep, deedDone, errands, flee, makeCamp, nextErrand, questHere, returnBoard, setOutOn, sleepAtInn, walkTo, workHere, worldOf } from '../src/engine/journey';
import { cannotSettle, settle } from '../src/engine/meeting';
import { boardOfState, folkOf, questOf, standable } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { createGame } from '../src/engine/state';
import { folkNear, greeting, nodeOf, replies, speakers, talkFacts, talksOf } from '../src/engine/talk';
import type { GameState } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';
import { tripOf, wayTo, wonAt, type World } from '../src/engine/vale';
import { rng } from '../src/lib/math';
import { badValue, content, freeze, pick, unlike, type Rand } from './fuzz';

export interface RoadResult {
  steps: number;
  end: Campaign;
  /** What went wrong first, and the step after which it did. */
  flaw?: string;
  /** What was done, by kind; `wait`, `heat`, `slowed`, `hungry`: walks with a tide, a noon, a weather or an empty stomach. */
  done: Record<string, number>;
}

const total = (w: World) => w.day * VALE.watches + w.watch;

/** What is wrong with a campaign between two steps. */
function flaws(c: Campaign): string[] {
  const out: string[] = [];
  const w = worldOf(c);
  const land = REGIONS[c.region ?? 'vale'];
  const bad = badValue(c, 'campaign');
  if (bad) out.push(bad);
  if (!(w.at in land.places)) out.push(`${w.at} is not in ${land.id}`);
  if (!w.seen.includes(w.at)) out.push(`${w.at} is under the company's feet and unseen`);
  for (const p of w.seen) if (!(p in land.places)) out.push(`${p} is seen from ${land.id}`);
  if (!(w.watch >= 0 && w.watch < VALE.watches && Number.isInteger(w.watch) && Number.isInteger(w.day))) out.push(`it is day ${w.day}, watch ${w.watch}`);
  if (!(w.food >= 0 && w.food <= VALE.maxFood && Number.isInteger(w.food))) out.push(`${w.food} meals`);
  if (new Set(w.facts).size !== w.facts.length) out.push('a fact is known twice');
  if (w.ambush && w.meeting) out.push('foes and a stranger on one road');
  for (const h of c.party) if (h.gold < 0 || !Number.isInteger(h.gold)) out.push(`${h.cls} has ${h.gold} gold`);
  for (const q of [questHere(c), returnBoard(c)]) if (q) for (const e of validateQuest(questById(q))) out.push(`${q}: ${e}`);
  for (const e of errands(c)) if (!(e.at in land.places)) out.push(`the errand ${e.quest} leads to ${e.at}`);
  nextErrand(c);
  return out;
}

/** Everybody in a village, talked with at random. */
function talkAbout(start: GameState, r: Rand): GameState {
  let s = start;
  const b = boardOfState(s);
  for (const f of folkOf(s)) {
    const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => ({ x: f.x + x, y: f.y + y })).find((p) => standable(s, b, p.y * b.w + p.x) && !s.heroes.some((h) => h.x === p.x && h.y === p.y));
    if (!beside) continue;
    s = { ...s, heroes: s.heroes.map((h, i) => (i ? h : { ...h, ...beside })), active: s.heroes[0].id };
    if (!folkNear(s, b, s.heroes[0]).some((x) => x.id === f.id)) continue;
    const nodes = talksOf(questOf(s), f.id);
    let node = greeting(nodes, talkFacts(s));
    for (let n = 0; node && n < 12; n++) {
      const said = replies(node, talkFacts(s), speakers(s)).filter((x) => !x.cost || s.heroes[0].gold >= x.cost);
      if (!said.length) throw new Error(`${f.id} leaves nothing to answer at ${node.id}`);
      const reply = pick(r, said);
      const next = step(s, { a: 'talk', hero: s.heroes[0].id, folk: f.id, node: node.id, reply: reply.id });
      if (next.error) throw new Error(`${f.id} ${node.id}/${reply.id} is refused: ${next.error}`);
      s = next.state;
      if (reply.bye) break;
      node = reply.to ? nodeOf(nodes, reply.to) : greeting(nodes, talkFacts(s));
    }
  }
  return s;
}

/** The end of a board: a village left, or a fight won (now and then lost) with whoever is still up. */
function played(c: Campaign, questId: string, r: Rand): Campaign {
  const q = questById(questId);
  const s = createGame(q, c.party, Math.floor(r() * 1e6), { facts: worldOf(c).facts });
  if (q.peaceful) {
    const next = step(talkAbout(s, r), { a: 'depart' });
    if (next.error) throw new Error(`${questId}: cannot leave: ${next.error}`);
    return finishQuest(c, next.state, 0);
  }
  const up = r() < 0.2 ? 1 : 4;
  const end: GameState = { ...s, phase: r() < 0.1 ? 'lost' : 'won', heroes: s.heroes.map((h, i) => (i < up ? h : { ...h, alive: false, body: 0 })) };
  return resolvePendingTrinket(finishQuest(c, end, q.reward), null);
}

/** Plays traveller `seed` of a land for `steps` steps, and stops at the first flaw. `load`: reads a stored campaign as the app does. */
export function fuzzRoad(region: RegionId, seed: number, steps: number, load: (c: Campaign) => Campaign | null = (c) => c): RoadResult {
  const r = rng(seed * 60913 + region.length * 7 + region.charCodeAt(0));
  let c: Campaign = freeze({ ...companyGets(newCampaign(undefined, 'standard', region), Math.floor(r() * 600)), started: seed });
  const res: RoadResult = { steps: 0, end: c, done: {} };
  const did = (k: string) => (res.done[k] = (res.done[k] ?? 0) + 1);
  const wrong: string[] = [];
  const expect = (ok: boolean, what: string) => void (ok || wrong.push(what));

  /** One road towards a place, against what the map said it would take. */
  const walk = (to: PlaceId) => {
    const w = worldOf(c);
    const way = wayTo(w, to);
    if (!way.length) return;
    const whole = tripOf(w, way, c.started);
    expect(whole.risk >= 0 && whole.risk <= 1 && whole.watches > 0, `the trip to ${to}: ${JSON.stringify(whole)}`);
    const trip = tripOf(w, way.slice(0, 1), c.started);
    const next = walkTo(c, way[0]);
    const now = worldOf(next);
    const what = `${w.at} to ${way[0]} on day ${w.day}, watch ${w.watch}`;
    expect(total(now) - total(w) === trip.watches, `${what}: ${total(now) - total(w)} watches, not ${trip.watches}`);
    expect(now.food === Math.max(0, w.food - trip.meals), `${what}: ${w.food} meals to ${now.food}, not ${trip.meals} fewer`);
    expect(!trip.hungry || next.blessing === 'omen', `${what}: hungry without an omen`);
    expect(!trip.sure || Boolean(now.ambush) === (trip.risk === 1), `${what}: scouted at ${trip.risk}, and ${now.ambush ? 'an ambush' : 'nobody'}`);
    expect(now.ambush || now.meeting?.to === way[0] ? true : now.at === way[0], `${what}: ends at ${now.at}`);
    did('walk');
    for (const k of ['wait', 'heat', 'slowed', 'hungry'] as const) if (trip[k]) did(k);
    c = next;
  };

  const turn = () => {
    const w = worldOf(c);
    const { village } = PLACES[w.at];
    if (w.ambush) {
      expect(walkTo(c, w.ambush.to) === c && makeCamp(c) === c, 'walks or sleeps in an ambush');
      const flees = r() < 0.4;
      did(flees ? 'flee' : 'ambush');
      return void (c = flees ? flee(c) : played(c, w.ambush.quest, r));
    }
    if (w.meeting) {
      const choice = pick(r, ['a', 'b', null] as const);
      const { held } = MEETINGS[w.meeting.id];
      const no = choice ? cannotSettle(c, choice) : held;
      const out = settle(c, choice);
      expect(no ? out.campaign === c : !worldOf(out.campaign).meeting || worldOf(out.campaign).meeting!.id !== w.meeting.id, `${w.meeting.id}/${choice}: ${no ? 'refused, and something changes' : 'still there'}`);
      // (somebody who lets nobody by must leave one thing that can always be done)
      expect(!held || cannotSettle(c, 'a') === null || cannotSettle(c, 'b') === null, `${w.meeting.id}: no way past`);
      did('meet');
      return void (c = out.campaign);
    }
    const quest = questHere(c);
    const x = r();
    if (quest && x < 0.35) {
      if (!parseWorldId(quest) && !unlockedQuests(c).includes(quest)) return did('early');
      did(village ? 'village' : parseWorldId(quest) ? 'quest' : 'chapter');
      return void (c = played(setOutOn(c, quest, true), quest, r));
    }
    const again = returnBoard(c);
    if (again && x < 0.4) return did('again'), void (c = played(c, again, r));
    if (x < 0.5) {
      const deed = deedDone(c);
      if (deed) did('deed'), (c = deed.campaign);
      return;
    }
    if (village && x < 0.6) {
      const gold = companyGold(c);
      if (r() < 0.5) {
        const no = canBuyFood(c);
        const fed = buyFood(c);
        expect(no ? fed === c : companyGold(fed) === gold - village.meal && worldOf(fed).food === w.food + 1, `a meal at ${w.at}: ${no}`);
        did('meal');
        c = fed;
      } else {
        const { cost, liftsOmen } = bedOf(c);
        const slept = sleepAtInn(c);
        if (canSleep(c)) expect(slept === c, 'a bed without the gold');
        else {
          expect(companyGold(slept) === gold - cost && worldOf(slept).watch === 0 && worldOf(slept).food >= w.food, `a night at ${w.at}`);
          expect(!liftsOmen || slept.blessing !== 'omen', `the omen outlives a bed at ${w.at}`);
        }
        did('sleep');
        c = slept;
      }
      return;
    }
    if (x < 0.64) {
      const gold = companyGold(c);
      const work = workHere(c);
      const built = build(c);
      if (built !== c) expect(companyGold(built) === gold - work!.cost && worldOf(built).facts.includes(`built:${work!.id}`), `the work ${work!.id}`), did('build');
      return void (c = built);
    }
    if (x < 0.7) {
      const night = makeCamp(c);
      const n = worldOf(night);
      expect(n.watch === 0 && n.day === w.day + 1 && n.food === Math.max(0, w.food - campMeals(c)) && (w.food >= campMeals(c) || night.blessing === 'omen'), `a camp of ${campMeals(c)} meals: ${w.food} to ${n.food}`);
      did('camp');
      return void (c = night);
    }
    // on, mostly to where something waits
    const errand = nextErrand(c);
    const open = errands(c).filter((e) => !e.later && e.at !== w.at);
    walk(errand && errand.at !== w.at && r() < 0.5 ? errand.at : open.length && r() < 0.5 ? pick(r, open).at : pick(r, w.seen));
  };

  while (res.steps < steps) {
    const before = c;
    const where = () => `${region} ${seed}, step ${res.steps}, ${JSON.stringify(worldOf(before))}`;
    try {
      turn();
      c = res.end = freeze(c);
      wrong.push(...flaws(c));
    } catch (e) {
      return { ...res, flaw: `${where()}\n  throws ${(e as Error).stack}` };
    }
    if (total(worldOf(c)) < total(worldOf(before))) wrong.push('time went back');
    res.steps++;
    if (!wrong.length && r() < 0.1) {
      const saved = load(JSON.parse(JSON.stringify(c)) as Campaign);
      if (!saved) wrong.push('the save is refused');
      else if (content(saved) !== content(c)) wrong.push(`the save opens as another campaign: ${unlike(c, saved)}`);
    }
    if (wrong.length) return { ...res, flaw: `${where()}\n  ${wrong.join('\n  ')}` };
  }
  return res;
}

/** How far a traveller came: its chapters, and the places of its land won. */
export const progress = (c: Campaign): { chapters: number; of: number; places: number } => ({
  chapters: c.completed.length,
  of: chaptersOf(c).length,
  places: worldOf(c).seen.filter((p) => wonAt(worldOf(c), p)).length,
});
