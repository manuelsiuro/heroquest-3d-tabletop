// What a company does between two quests goes through one function (src/engine/camp/step.ts): it takes
// any action, sense or nonsense, and gives the same answer alone and at a table of several players.
import { describe, expect, it } from 'vitest';
import { badValue, content, freeze, pick, unlike } from '../bot/fuzz';
import { fuzzRoad } from '../bot/fuzzRoad';
import { CAMP_KINDS, randomCampAction } from '../bot/randomCamp';
import { BOND, PAIR_IDS } from '../src/content/bonds';
import { VALUABLE_GOLD } from '../src/content/chests';
import { FINDS, type FindId } from '../src/content/finds/finds';
import { OATH_IDS } from '../src/content/reckoning';
import { roadsOf } from '../src/content/road';
import { PART_IDS } from '../src/content/trophies';
import { TRADER_IDS } from '../src/content/traders';
import { MEETING_IDS } from '../src/content/world/meetings';
import type { PlaceId } from '../src/content/world/places';
import { REGION_IDS } from '../src/content/world/region';
import { regionIn } from '../src/content/world/regions';
import type { CampAction } from '../src/engine/camp/actions';
import { campStep } from '../src/engine/camp/step';
import { campDepth, companyGets, newCampaign, risen, type Campaign } from '../src/engine/campaign';
import { receiveFind } from '../src/engine/finds/carry';
import { worldOf } from '../src/engine/journey';
import { campBuy, campStock } from '../src/engine/market';
import { settle } from '../src/engine/meeting';
import { withHero } from '../src/engine/party';
import { chooseRoad } from '../src/engine/road';
import { nextDoor } from '../src/engine/vale';
import type { TrinketId, ValuableId } from '../src/engine/types';
import { mendCampaign } from '../src/game/saveCheck';
import { rng } from '../src/lib/math';

const VALUABLES = Object.keys(VALUABLE_GOLD) as ValuableId[];
const FINDS_ALL = Object.keys(FINDS) as FindId[];

/** A company of a land some way into its campaign, with a bit of everything still to decide. */
function rich(c: Campaign, seed: number): Campaign {
  const r = rng(seed);
  let out = companyGets(c, 1200);
  const w = worldOf(c);
  const work = w.ambush || w.meeting ? undefined : regionIn(c).works[0];
  for (const { cls } of c.party)
    out = withHero(out, cls, (h) => {
      for (let k = 0; k < 2; k++) receiveFind(h, pick(r, FINDS_ALL));
      h.level = Math.max(h.level ?? 1, 4);
      if (r() < 0.5) h.wounds = 1;
      h.valuables.push(pick(r, VALUABLES));
    });
  return freeze(risen({
    ...out,
    road: pick(r, roadsOf(c.region ?? 'vale')),
    pendingTrinket: { hero: pick(r, out.party).cls, options: ['magpie_charm' as TrinketId] } as Campaign['pendingTrinket'],
    // (only a company that has set out again keeps oaths)
    ...(seed % 2 ? { cycle: 2, oaths: OATH_IDS.filter((_, i) => i === 0 || r() < 0.2) } : {}),
    bonds: { points: Object.fromEntries(PAIR_IDS.map((p) => [p, BOND.ranks.at(-1)!])), told: {} },
    pouch: { filled: [], ...c.pouch, held: Object.fromEntries(PART_IDS.map((p) => [p, 40])) },
    ...(work ? { world: { ...w, at: work.at as PlaceId, seen: [...new Set([...w.seen, work.at as PlaceId])], facts: [...new Set([...w.facts, work.needs])] } } : {}),
  }));
}

const purse = (c: Campaign) => c.party.map((h) => h.gold);

describe('the camp in one function', () => {
  it('takes any action, and leaves a sound company', () => {
    const did = new Set<string>();
    for (const region of REGION_IDS)
      for (let seed = 1; seed <= 4; seed++) {
        const r = rng(seed * 31 + region.length);
        let c = rich(fuzzRoad(region, seed, 30).end, seed);
        for (let n = 0; n < 250; n++) {
          if (n % 60 === 59) c = rich(c, seed * 100 + n);
          const a = freeze(randomCampAction(c, r));
          const said = `${region} ${seed}, action ${n}: ${JSON.stringify(a)}`;
          const out = campStep(c, a);
          expect(badValue(out.campaign, 'campaign'), said).toBeNull();
          for (const gold of purse(out.campaign)) expect(Number.isInteger(gold) && gold >= 0, `${said}: ${purse(out.campaign).join()} gold`).toBe(true);
          // the same again gives the same: a phone may work out what the host will answer
          expect(unlike(campStep(c, a), out), said).toBeNull();
          if (JSON.stringify(out.campaign) === JSON.stringify(c)) expect(out.campaign, `${said}: nothing changed, and it is another company`).toBe(c);
          else did.add(a.t);
          c = freeze(out.campaign);
        }
        const saved = mendCampaign(JSON.parse(JSON.stringify(c)));
        expect(saved && unlike(c, saved), `${region} ${seed}: its save`).toBeNull();
      }
    // (the last word comes after a whole campaign: tests/ending.test.ts)
    expect(CAMP_KINDS.filter((k) => !did.has(k) && k !== 'ledger')).toEqual([]);
  });

  it('gives and takes gold without making any', () => {
    const c = companyGets(newCampaign(), 400);
    const sum = (x: Campaign) => purse(x).reduce((a, b) => a + b, 0);
    expect(sum(campStep(c, { t: 'giveGold', hero: 'sellsword', to: 'ranger', n: 1e9 }).campaign)).toBe(sum(c));
    for (const n of [0, -50, NaN, 0.5]) expect(campStep(c, { t: 'giveGold', hero: 'sellsword', to: 'ranger', n }).campaign).toBe(c);
  });

  it('names every offer of every trader by a key of its own, and sells it by that key', () => {
    for (const region of REGION_IDS)
      for (let visit = 1; visit <= 6; visit++) {
        const c = { ...companyGets(newCampaign(undefined, undefined, region), 4000), started: 7, market: { visit, sold: [] } };
        const depth = campDepth(c);
        for (const trader of TRADER_IDS) {
          const stock = campStock(c, trader, depth);
          expect(new Set(stock.map((o) => o.key)).size, `${region}, ${trader}`).toBe(stock.length);
          for (const o of stock) expect(content(campStep(c, { t: 'buy', hero: 'ranger', trader, depth, key: o.key }).campaign), o.key).toBe(content(campBuy(c, 'ranger', o)));
        }
      }
  });

  it('tells what the road brought as the road itself does', () => {
    const c = rich(newCampaign(), 3);
    for (const choice of ['a', 'b', null] as const) expect(content(campStep(c, { t: 'road', choice }))).toBe(content(chooseRoad(c, choice)));
    for (const id of MEETING_IDS.slice(0, 12)) {
      const met: Campaign = { ...c, world: { ...worldOf(c), meeting: { id, to: worldOf(c).seen.find((p) => p !== worldOf(c).at)! } } };
      for (const choice of ['a', 'b', null] as const) {
        const own = settle(met, choice);
        if (own.campaign !== met) expect(content(campStep(met, { t: 'settle', choice })), `${id}/${choice}`).toBe(content(own));
      }
    }
  });

  it('walks only to the next place of a road the company knows', () => {
    const c = newCampaign();
    const w = worldOf(c);
    const far = w.seen.filter((p) => p !== w.at && !nextDoor(w, p));
    for (const to of [w.at, ...far, 'nowhere']) expect(campStep(c, { t: 'walk', to } as CampAction).campaign, to).toBe(c);
    const near = w.seen.find((p) => nextDoor(w, p))!;
    expect(campStep(c, { t: 'walk', to: near }).campaign).not.toBe(c);
  });
});
