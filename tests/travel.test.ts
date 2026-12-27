// Travelling: what the places have to do, what a trip costs, where the company is sent, and the names on the map.
import { describe, expect, it } from 'vitest';
import { FOLK_HOME, FOLK_IDS } from '../src/content/world/folk';
import { parseWorldId } from '../src/content/world/ids';
import { BEDS, PLACE_IDS, PLACES, VALE, WORKS, type PlaceId } from '../src/content/world/places';
import { WORLD_QUESTS } from '../src/content/world/quests';
import { questById, QUESTS } from '../src/content/quests';
import { companyGets, finishQuest, newCampaign, type Campaign } from '../src/engine/campaign';
import { bedOf, boardId, build, buyFood, canBuyFood, cannotDo, canSleep, deedDone, doDeed, errands, explained, nextErrand, placeOf, questHere, returnBoard, runeFor, sleepAtInn, villageSeed, walkTo, workHere, worldOf } from '../src/engine/journey';
import { forgedRunes } from '../src/engine/gear';
import { createGame } from '../src/engine/state';
import { daysToReturn, deedOpen, deedReady, newWorld, tripOf, walkRoad, wayTo, type World } from '../src/engine/vale';
import { validateQuest } from '../src/engine/validate';
import { LANGS, t } from '../src/i18n';
import { layNames, NAME_H, placeToward } from '../src/ui/vale/names';

const ALL = [...PLACE_IDS];
const won = (n: number) => QUESTS.slice(0, n).map((q) => q.id);
const VALE_WON = PLACE_IDS.flatMap((p) => (PLACES[p].quest ? [`won:${PLACES[p].quest}`] : []));
const company = (w: Partial<World> = {}, chapters = 0, gold = 60): Campaign => {
  const c = newCampaign();
  return { ...c, started: 7, completed: won(chapters), party: c.party.map((h) => ({ ...h, gold })), world: { ...newWorld(), day: 10, food: 4, ...w } };
};
/** At a place, with everything won and gold to spend. */
const at = (p: PlaceId, w: Partial<World> = {}) => company({ at: p, seen: ALL, facts: VALE_WON, ...w }, QUESTS.length);
const gold = (c: Campaign) => c.party.reduce((n, h) => n + h.gold, 0);
const DEEDS = PLACE_IDS.filter((p) => PLACES[p].deed);

describe('the deeds of the places', () => {
  it('has something to do at every place once it is won', () => {
    for (const p of PLACE_IDS) expect(Boolean(PLACES[p].village || PLACES[p].deed || PLACES[p].again), p).toBe(true);
    expect(new Set(DEEDS.map((p) => PLACES[p].deed!.id)).size).toBe(DEEDS.length);
  });

  it('tells each in both languages', () => {
    const keys = [
      ...DEEDS.flatMap((p) => [`vale.deed.${PLACES[p].deed!.id}`, `vale.done.${PLACES[p].deed!.id}`]),
      ...PLACE_IDS.filter((p) => PLACES[p].again).map((p) => `vale.again.${p}`),
      ...Object.keys(BEDS).flatMap((b) => [`vale.${b}`, `vale.${b}.desc`, `vale.done.${b}`]),
      ...(['story', 'promise', 'thanks'] as const).map((k) => `vale.next.${k}`),
      ...[1, 2, 3].map((n) => `vale.hint.${n}`),
    ];
    for (const l of LANGS) for (const k of keys) expect(t(k, { n: 1, hero: 'X', place: 'X' }, l), `${l} ${k}`).not.toBe(k);
  });

  it('waits for the place to be won', () => {
    for (const p of DEEDS) {
      const c = company({ at: p, seen: ALL });
      const toWin = Boolean(PLACES[p].story ?? PLACES[p].quest);
      expect(deedOpen(worldOf(c)), p).toBe(!toWin);
      if (toWin) expect(doDeed(c), p).toBe(c);
      expect(deedOpen(worldOf(at(p))), p).toBe(true);
    }
  });

  it('pays for work once between two victories', () => {
    for (const p of ['pass', 'burners', 'lanterns', 'galleries'] as const) {
      const done = doDeed(at(p));
      const rested = { ...done, world: { ...done.world!, day: 30 } };
      expect(deedReady(worldOf(rested)), p).toBe(true);
      expect([cannotDo(rested), doDeed(rested)], p).toEqual(['vale.workDone', rested]);
      const fought = { ...rested, market: { visit: rested.market.visit + 1, sold: [] } };
      expect([cannotDo(fought), doDeed(fought) !== fought], p).toEqual([null, true]);
    }
    for (const l of LANGS) expect(t('vale.workDone', undefined, l)).not.toBe('vale.workDone');
  });

  it('keeps the blessing of a deed done past midnight on an empty stomach', () => {
    for (const [p, b] of [['sisters', 'fortune'], ['throne', 'vigour']] as const) expect(doDeed(at(p, { watch: 3, food: 0 })).blessing, p).toBe(b);
    expect(doDeed(at('pass', { watch: 3, food: 0 })).blessing).toBe('omen');
  });

  it('shows the same wares at each walk through a village, until the next victory', () => {
    const c = company();
    const later = { ...c, market: { visit: c.market.visit + 1, sold: [] } };
    expect(villageSeed(c, 'vale.lastlight@3')).toBe(villageSeed(c, 'vale.lastlight@3'));
    expect(new Set([villageSeed(c, 'vale.lastlight@3'), villageSeed(c, 'vale.alderwick@3'), villageSeed(later, 'vale.lastlight@3')]).size).toBe(3);
  });

  it('brings home the last of two blessings, and no other later', () => {
    const c = company();
    const end = { ...createGame(questById('vale.alderwick@1'), c.party, 1, { facts: ['bless:mercy', 'bless:fortune'] }), phase: 'won' as const };
    const home = finishQuest(c, end, 0);
    expect([home.blessing, home.world!.facts.filter((f) => f.startsWith('bless:'))]).toEqual(['fortune', []]);
  });

  it('gives the same however often a save is loaded, takes its time, and is not done twice', () => {
    for (const p of DEEDS) {
      const deed = PLACES[p].deed!;
      let c = at(p);
      if (deed.gives[0] === 'rune') c = { ...c, party: c.party.map((h) => ({ ...h, equipment: { ...h.equipment, weapon: 'short_sword' as const } })) };
      const once = deedDone(c)!;
      expect(once, p).not.toBeNull();
      expect(deedDone(structuredClone(c)), p).toEqual(once);
      const w = worldOf(once.campaign);
      expect(w.day * VALE.watches + w.watch, p).toBe(10 * VALE.watches + deed.watches);
      expect(deedDone(once.campaign), p).toBeNull();
      expect(deedReady({ ...w, day: 10 + Math.max(0, deed.days - 1) }), p).toBe(false);
      expect(deedReady({ ...w, day: 10 + deed.days }), p).toBe(deed.days > 0);
    }
  });

  it('is refused with foes on the road', () => {
    const c = at('sunken', { ambush: { quest: 'wild.streets@3.5', to: 'archive' } });
    expect(doDeed(c)).toBe(c);
  });

  it('fills the sacks no fuller than they go, and not when they are full', () => {
    expect(worldOf(doDeed(at('sunken', { food: 1 }))).food).toBe(4);
    expect(worldOf(doDeed(at('sunken', { food: VALE.maxFood - 1 }))).food).toBe(VALE.maxFood);
    expect(cannotDo(at('sunken', { food: VALE.maxFood }))).toBe('vale.foodFull');
  });

  it('brings a blessing, gold, something for the belt, or a find', () => {
    expect(['bellfield', 'sisters', 'throne', 'shrine'].map((p) => doDeed(at(p as PlaceId)).blessing)).toEqual(['mercy', 'fortune', 'vigour', 'calm']);
    expect(gold(doDeed(at('pass')))).toBe(270);
    const gains = (p: PlaceId) => deedDone(at(p))!.gains;
    expect(gains('galleries')).toMatchObject([{ t: 'item', id: 'poultice', n: 1 }]);
    expect(gains('cartographer')).toMatchObject([{ t: 'find' }]);
    expect(gains('fallinghall')).toMatchObject([{ t: 'find' }]);
  });

  it('shares gold out to the last piece', () => {
    expect(companyGets(company({}, 0, 0), 30).party.map((h) => h.gold)).toEqual([8, 8, 7, 7]);
  });

  it('forges one rune for its price, on a weapon that can take it', () => {
    const c = at('cinders');
    expect(runeFor(c)).toBeNull();
    expect(cannotDo(c)).toBe('vale.noRune');
    expect(doDeed(c)).toBe(c);
    const armed: Campaign = { ...c, party: c.party.map((h) => (h.cls === 'sellsword' ? { ...h, equipment: { ...h.equipment, weapon: 'broadsword' } } : h)) };
    expect(runeFor(armed)).toBe('sellsword');
    const after = doDeed(armed);
    expect(gold(after)).toBe(240 - PLACES.cinders.deed!.cost!);
    expect(after.party.map((h) => forgedRunes(h, 'weaponRune')).reduce((a, b) => a + b)).toBe(1);
    expect(cannotDo({ ...armed, party: armed.party.map((h) => ({ ...h, gold: 1 })) })).toBe('shop.tooPoor');
  });

  it('makes the streets of Varnhold safer, and no other road, with the watchtower lit', () => {
    const c = company({ at: 'ashgate', seen: ALL }, 1);
    const lit = { ...worldOf(doDeed(c)), watch: 0 };
    const dark = { ...worldOf(c), watch: 0 };
    expect(tripOf(lit, ['lanterns']).risk).toBeCloseTo(tripOf(dark, ['lanterns']).risk * VALE.lit);
    expect(tripOf(lit, ['lastlight']).risk).toBeCloseTo(tripOf(dark, ['lastlight']).risk);
  });
});

describe('return visits', () => {
  it('has a sound, harder board with a prize for each place that takes one', () => {
    for (const p of PLACE_IDS.filter((x) => PLACES[x].again)) {
      const c = company({ at: p, seen: ALL, facts: VALE_WON });
      const id = returnBoard(c)!;
      const [first, back] = [questById(boardId(c, PLACES[p].quest!)), questById(id)];
      expect(parseWorldId(id), p).toMatchObject({ base: `vale.${PLACES[p].quest}`, again: true });
      expect(validateQuest(back), p).toEqual([]);
      expect(back.order, p).toBeGreaterThan(first.order);
      expect(back.reward, p).toBeGreaterThan(first.reward);
      expect(back.prize, p).toBe('random');
    }
  });

  it('comes some days after each victory, and counts as no new one', () => {
    const c = company({ at: 'thornwood', seen: ALL });
    const win = (x: Campaign, id: string) => {
      const end = createGame(questById(id), x.party, 1);
      end.phase = 'won';
      return finishQuest(x, end, questById(id).reward);
    };
    expect([returnBoard(c), daysToReturn(worldOf(c))]).toEqual([null, null]);
    const first = win(c, questHere(c)!);
    expect([returnBoard(first), daysToReturn(worldOf(first))]).toEqual([null, PLACES.thornwood.again!.days]);
    const later = { ...first, world: { ...worldOf(first), day: 10 + PLACES.thornwood.again!.days } };
    const second = win(later, returnBoard(later)!);
    expect(returnBoard(second)).toBeNull();
    expect(worldOf(second).facts).toEqual(worldOf(first).facts);
  });

  it('never goes past the last level', () => {
    expect(returnBoard(at('crown'))).toBe('vale.crown@9+');
  });
});

describe('the villages', () => {
  it('sells meals and beds at each one’s own price', () => {
    for (const p of PLACE_IDS) {
      const { village } = PLACES[p];
      if (!village) continue;
      const c = { ...at(p, { watch: 2 }), blessing: 'omen' as const };
      const slept = sleepAtInn(c);
      expect([worldOf(slept).day, worldOf(slept).watch, worldOf(slept).food, gold(slept)], p).toEqual([11, 0, 4, 240 - BEDS[village.bed].cost]);
      expect(slept.blessing, p).toBe(BEDS[village.bed].liftsOmen ? undefined : 'omen');
      expect(gold(buyFood(c)), p).toBe(240 - village.meal);
      const poor = company({ at: p }, 0, 0);
      expect([canSleep(poor), canBuyFood(poor)], p).toEqual(['shop.tooPoor', 'shop.tooPoor']);
      expect(WORLD_QUESTS.get(`vale.${p}`)?.peaceful, p).toBe(true);
    }
  });

  it('has works built for good, one after the other, for all the gold they cost', () => {
    const facts = WORKS.map((x) => x.needs).filter((f) => f.startsWith('won:'));
    for (const p of ['alderwick', 'lastlight'] as const) {
      const mine = WORKS.filter((x) => x.at === p);
      let c = { ...company({ at: p, facts }, 10, 0), party: company({}, 0, 4000).party };
      for (const work of mine) {
        expect(workHere(c)?.id).toBe(work.id);
        const poor = { ...c, party: company({}, 0, work.cost / 4 - 1).party };
        expect(build(poor)).toBe(poor);
        const before = gold(c);
        c = build(c);
        expect([gold(c), worldOf(c).facts.includes(`built:${work.id}`)]).toEqual([before - work.cost, true]);
      }
      expect(workHere(c)).toBeNull();
      expect(build(c)).toBe(c);
      // the bed they paid for: free, no omen left, and a blessing for those who have none
      expect(bedOf(c).cost).toBe(0);
      const { wakes } = BEDS[PLACES[p].village!.bed];
      expect(['omen', undefined, 'calm'].map((b) => sleepAtInn({ ...c, blessing: b as Campaign['blessing'] }).blessing)).toEqual([wakes, wakes, 'calm']);
    }
    expect(workHere(company({ at: 'alderwick' }, 0, 4000))).toBeNull();
    for (const lang of LANGS) for (const { id } of WORKS) for (const k of [`vale.work.${id}`, `vale.work.${id}.desc`, `vale.built.${id}`]) expect(t(k, {}, lang), k).not.toBe(k);
  });

  it('is safer in the forest behind a palisade, and nowhere else', () => {
    const risk = (p: PlaceId, to: PlaceId, facts: string[]) => {
      const w = worldOf(company({ at: p, day: 10, facts, seen: ALL }, 10));
      return tripOf(w, [to]).risk;
    };
    expect(risk('alderwick', 'oak', ['built:palisade'])).toBeCloseTo(risk('alderwick', 'oak', []) * VALE.palisade);
    expect(risk('shrine', 'pass', ['built:palisade'])).toBe(risk('shrine', 'pass', []));
  });

  it('knows where everybody lives', () => {
    for (const f of FOLK_IDS) expect(WORLD_QUESTS.get(`vale.${FOLK_HOME[f]}`)!.folk!.some((x) => x.id === f), f).toBe(true);
  });
});

describe('a trip', () => {
  it('tells its time and meals as they turn out', () => {
    for (let luck = 1; luck <= 30; luck++) {
      let c: Campaign = { ...company({ seen: ALL, watch: luck % 4 }, 6), started: luck };
      const way = wayTo(worldOf(c), 'cinders');
      const trip = tripOf(worldOf(c), way);
      expect(trip.watches).toBe(5);
      for (const p of way) {
        c = walkTo(c, p);
        const w = worldOf(c);
        if (w.ambush || w.meeting) c = { ...c, world: { ...w, at: p, ambush: undefined, meeting: undefined } };
      }
      expect([worldOf(c).watch, 4 - worldOf(c).food]).toEqual([trip.arrival, trip.meals]);
    }
  });

  it('warns when the food runs out, and of the night', () => {
    const w = (x: Partial<World>) => worldOf(company({ at: 'lastlight', seen: ALL, watch: 2, ...x }, 6));
    const trip = (x: Partial<World>) => tripOf(w(x), wayTo(w(x), 'cinders'));
    expect(trip({ food: 0 })).toMatchObject({ meals: 1, hungry: true, dark: true });
    expect(trip({ food: 1 }).hungry).toBe(false);
    expect(trip({ watch: 0 })).toMatchObject({ meals: 0, hungry: false, dark: false });
  });

  it('is quieter on the first day, and between places that are won', () => {
    const risk = (c: Campaign, to: PlaceId) => tripOf(worldOf(c), [to]).risk;
    expect(risk(company({ day: 1 }), 'oak')).toBeCloseTo(risk(company(), 'oak') * VALE.firstDay);
    const roads = (n: number) => risk(company({ at: 'ashgate', seen: ALL }, n), 'lanterns');
    expect(roads(1)).toBeCloseTo(0.1);
    expect(roads(2)).toBeCloseTo(0.1 * VALE.quiet);
    expect(risk(company(), 'mill')).toBeCloseTo(0.04);
  });

  it('is known for certain once scouted, for as long as that lasts', () => {
    const scout = worldOf(doDeed(at('archive')));
    expect(scout.scouted).toBe(12);
    let waited = 0;
    for (let luck = 1; luck <= 200; luck++) {
      const w = { ...scout, facts: [], at: 'mill' as PlaceId, day: 11 };
      const trip = tripOf(w, ['thornwood'], luck);
      const met = Boolean(walkRoad(w, 'thornwood', luck, 1).world.ambush);
      expect([trip.sure, trip.risk, trip.waits]).toEqual([true, met ? 1 : 0, met ? 'thornwood' : undefined]);
      if (met) waited++;
    }
    expect(waited).toBeGreaterThan(0);
    expect(tripOf({ ...scout, at: 'mill', day: 12 }, ['thornwood'], 5)).toMatchObject({ sure: false });
    expect(tripOf({ ...scout, at: 'mill', scouted: undefined }, ['thornwood'], 5)).toMatchObject({ sure: false });
  });
});

describe('where to go next', () => {
  it('sends the company to its chapter, or to a promise that is nearer', () => {
    expect(nextErrand(company())).toMatchObject({ kind: 'story', at: 'ashgate' });
    const c = company({ seen: ALL, facts: ['take:wolves'] });
    expect(nextErrand(c)).toMatchObject({ kind: 'promise', at: 'thornwood' });
    expect(nextErrand({ ...c, world: { ...worldOf(c), at: 'lastlight' } })).toMatchObject({ kind: 'story' });
    expect(nextErrand(company({ facts: ['take:wolves', 'won:wolves'] }))).toMatchObject({ kind: 'thanks', at: FOLK_HOME.shepherd });
  });

  it('finds the ruin of every chapter, and nothing once all is done', () => {
    for (let n = 0; n < QUESTS.length; n++) expect(errands(company({}, n))[0]).toEqual({ kind: 'story', quest: QUESTS[n].id, at: placeOf(QUESTS[n].id) });
    // the easiest promise first, however near a harder one
    const three = company({ facts: ['take:sisters', 'know:sisters', 'take:burners', 'know:burners', 'take:wolves', 'know:wolves'], at: 'oak' });
    expect(errands(three).map((e) => e.quest)).toEqual([QUESTS[0].id, 'wolves', 'burners', 'sisters']);
    expect(nextErrand(three)?.quest).not.toBe('sisters');
    // the ledger waits for the one who can read it: no reason to walk there before
    expect(errands(company({ facts: ['take:tally', 'tally:seen'] }, 2)).at(-1)).toMatchObject({ quest: 'tally', later: true });
    expect(nextErrand(company({ facts: ['take:tally', 'tally:seen'], at: 'lastlight' }, 2))).toMatchObject({ kind: 'story' });
    expect(nextErrand(company({}, QUESTS.length))).toBeNull();
  });
});

describe('older saves', () => {
  it('goes on from a world saved before any of this', () => {
    // as written then: none of the later fields
    const world: World = { day: 9, watch: 1, at: 'barrow', seen: ['alderwick', 'barrow'], facts: ['know:barrow', 'won:barrow'], food: 3, deeds: { mill: 8 } };
    const c: Campaign = JSON.parse(JSON.stringify({ ...company(), world }));
    expect(tripOf(worldOf(c), wayTo(worldOf(c), 'alderwick'), c.started)).toMatchObject({ watches: 2, sure: false });
    expect(daysToReturn(worldOf(c))).toBe(0);
    expect(returnBoard(c)).toBe('vale.barrow@5+');
    expect(deedReady(worldOf(c), 'mill')).toBe(false);
    expect(worldOf(doDeed(c)).food).toBe(4);
    expect(worldOf(explained(c)).told).toBe(true);
  });
});

describe('the names on the map', () => {
  const free = { x: 0, y: 0, w: 400, h: 300 };
  const name = (id: string, x: number, y: number, rank: number) => ({ id, x, y, w: 100, rank });

  it('gives way to the ones that matter, and never lie over one another', () => {
    const names = Array.from({ length: 21 }, (_, i) => name(`p${i}`, 60 + ((i * 53) % 280), 40 + ((i * 37) % 220), i));
    const over = [{ x: 0, y: 0, w: 200, h: 90 }];
    const laid = layNames(names, free, over);
    const boxes = [...laid.values()].filter((s) => s.show !== 'none').map((s) => ({ x: s.x - (s.show === 'full' ? 50 : NAME_H / 2), y: s.y, w: s.show === 'full' ? 100 : NAME_H, h: NAME_H }));
    expect(boxes.length).toBeGreaterThan(5);
    [...over, ...boxes].forEach((a, i, all) => {
      for (const b of all.slice(i + 1)) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
    });
  });

  it('shrinks the lesser of two that would touch, and keeps names inside the view', () => {
    const laid = layNames([name('ruin', 230, 150, 6), name('home', 200, 150, 1), name('edge', 398, 60, 2), name('away', 500, 60, 0)], { ...free, h: 200 }, []);
    expect(laid.get('home')!.show).toBe('full');
    expect(laid.get('edge')!.x).toBeLessThanOrEqual(350);
    expect(laid.get('away')!.show).toBe('none');
    expect(laid.get('ruin')!.y).not.toBe(laid.get('home')!.y);
  });

  it('follows the arrow keys to the nearest place that way', () => {
    const spots = new Map<string, [number, number]>([['a', [100, 100]], ['b', [200, 110]], ['c', [160, 260]], ['d', [320, 100]]]);
    expect(placeToward(spots, 'a', 1, 0)).toBe('b');
    expect(placeToward(spots, 'a', 0, 1)).toBe('c');
    expect(placeToward(spots, 'a', -1, 0)).toBeNull();
    expect(placeToward(spots, 'd', -1, 0)).toBe('b');
  });
});
