// Whom the company meets on the vale's roads: when, what each choice brings, and that nobody is left out.
import { describe, expect, it } from 'vitest';
import { MEET, MEETING_IDS, MEETINGS, SERIES, type MeetEffect, type MeetingId } from '../src/content/world/meetings';
import { PLACE_IDS, PLACES, TRACKS, VALE, type PlaceId } from '../src/content/world/places';
import type { Condition } from '../src/content/world/folk';
import { TALKS } from '../src/content/world/talks';
import { ROAD_OPTIONS } from '../src/content/road';
import { QUESTS } from '../src/content/quests';
import { newCampaign, type Campaign } from '../src/engine/campaign';
import { mendCampaign } from '../src/game/saveCheck';
import { doDeed, makeCamp, walkTo, worldOf } from '../src/engine/journey';
import { cannotSettle, settle } from '../src/engine/meeting';
import { int } from '../src/engine/rng';
import { newWorld, walkRoad, wayTo, worldAfter, type World } from '../src/engine/vale';
import { createGame } from '../src/engine/state';
import { questById } from '../src/content/quests';
import { LANGS, t } from '../src/i18n';

const ALL = [...PLACE_IDS];
const won = (n: number) => QUESTS.slice(0, n).map((q) => q.id);
const company = (w: Partial<World> = {}, chapters = 0, gold = 60): Campaign => {
  const c = newCampaign();
  return { ...c, started: 7, completed: won(chapters), party: c.party.map((h) => ({ ...h, gold })), world: { ...newWorld(), day: 10, food: 4, ...w } };
};
const meeting = (id: MeetingId, to: PlaceId = 'mill', w: Partial<World> = {}, gold = 60) => company({ meeting: { id, to }, ...w }, 3, gold);
const gold = (c: Campaign) => c.party.reduce((n, h) => n + h.gold, 0);
const effects = (id: MeetingId): MeetEffect[] => ROAD_OPTIONS.flatMap((o) => [...MEETINGS[id][o].ok, ...(MEETINGS[id][o].bad ?? [])]);

/** A company that walks the vale for a while, winning as it goes and answering by the dice. */
function wander(luck: number, legs: number): { met: MeetingId[]; c: Campaign } {
  const dice = { rng: luck * 977 };
  const met: MeetingId[] = [];
  let c: Campaign = { ...company({ day: 1 }), started: luck };
  for (let leg = 0; leg < legs; leg++) {
    if (leg % 5 === 4 && c.completed.length < QUESTS.length) c = { ...c, completed: won(c.completed.length + 1) };
    const w = worldOf(c);
    const facts = [...w.facts, ...['wolves', 'barrow', 'pass', 'crown'].filter((_, i) => leg > 12 + i * 8).map((q) => `won:${q}`)];
    c = { ...c, world: { ...w, facts, food: 5 } };
    const roads = worldOf(c).seen.filter((p) => wayTo(worldOf(c), p).length === 1);
    const to = roads[int(dice, roads.length)];
    c = walkTo(c, to);
    let now = worldOf(c);
    if (now.ambush) c = { ...c, world: worldAfter(now, { ...createGame(questById(now.ambush.quest), c.party, 1), phase: 'won' }) };
    now = worldOf(c);
    if (!now.meeting) continue;
    met.push(now.meeting.id);
    const pick = ROAD_OPTIONS[int(dice, 2)];
    c = settle(c, cannotSettle(c, pick) ? (cannotSettle(c, 'b') ? null : 'b') : pick).campaign;
    expect(worldOf(c).meeting).toBeUndefined();
    expect(worldOf(c).at).toBe(to);
  }
  return { met, c };
}

describe('meetings on the road', () => {
  it('are told in both languages, every end of them', () => {
    for (const id of MEETING_IDS) {
      const keys = [`meet.${id}`, `meet.${id}.text`, ...ROAD_OPTIONS.flatMap((o) => [`meet.${id}.${o}`, `meet.${id}.${o}.ok`, ...(MEETINGS[id][o].odds ? [`meet.${id}.${o}.bad`] : [])])];
      for (const l of LANGS) for (const k of keys) expect(t(k, undefined, l), `${l} ${k}`).not.toBe(k);
      for (const o of ROAD_OPTIONS) expect(Boolean(MEETINGS[id][o].bad), `${id}.${o}`).toBe(MEETINGS[id][o].odds !== undefined);
    }
  });

  it('remember every mark they leave: somebody comes back for each', () => {
    const marks = new Set(MEETING_IDS.flatMap(effects).flatMap((e) => (e[0] === 'mark' ? [`road:${e[1]}`] : [])));
    const asked = (all: Array<Condition | undefined>) => new Set(all.flatMap((w) => [...(w?.has ?? []), ...(w?.not ?? [])]).filter((f) => f.startsWith('road:')));
    const back = asked(MEETING_IDS.map((id) => MEETINGS[id].when));
    const told = asked(Object.values(TALKS).flatMap((nodes) => nodes.map((n) => n.when)));
    expect([...marks].sort()).toEqual([...new Set([...back, ...told])].sort());
    // and the villagers have heard of every one of them
    expect([...told].sort()).toEqual([...marks].sort());
  });

  const LATER = SERIES.flatMap((s) => s.slice(1));

  it('come once each, all of them in the end, and never too often', () => {
    const seen = new Map<MeetingId, number>();
    let legs = 0;
    for (let luck = 1; luck <= 40; luck++) {
      const { met } = wander(luck, 60);
      legs += 60;
      const once = met.filter((id) => !LATER.includes(id));
      expect(new Set(once).size).toBe(once.length);
      for (const id of met) seen.set(id, (seen.get(id) ?? 0) + 1);
    }
    expect(MEETING_IDS.filter((id) => !seen.has(id) && !LATER.includes(id))).toEqual([]);
    const rate = [...seen.values()].reduce((a, b) => a + b) / legs;
    expect(rate).toBeGreaterThan(0.12);
    expect(rate).toBeLessThan(0.3);
  });

  it('never run out: some come back after days, each time with something else', () => {
    const all = new Set<MeetingId>();
    for (let luck = 1; luck <= 12; luck++) {
      const { met } = wander(luck, 320);
      met.forEach((id) => all.add(id));
      expect(met.slice(-Math.floor(met.length / 2)).length).toBeGreaterThan(8);
      for (const s of SERIES) {
        const told = met.filter((id) => s.includes(id));
        expect(told.slice(0, 5), s[0]).toEqual([s[0], s[1], s[2], s[1], s[2]].slice(0, Math.min(5, told.length)));
      }
    }
    expect(LATER.filter((id) => !all.has(id))).toEqual([]);
    const w = (day: number): World => ({ ...newWorld(), at: 'thornwood', met: ['goblins'], metOn: { goblins: 5 }, day });
    const goblins = (day: number) => Array.from({ length: 400 }, (_, luck) => walkRoad(w(day), 'mill', luck, 2).world.meeting?.id).filter((id) => id?.startsWith('goblins'));
    expect(goblins(5 + MEET.days - 1)).toEqual([]);
    expect(new Set(goblins(5 + MEET.days))).toEqual(new Set(['goblins_2']));
  });

  it('come back from a save, unless no road leads there', () => {
    const saved = (to: PlaceId, id: string) => mendCampaign(JSON.parse(JSON.stringify(company({ at: 'oak', met: ['goose'], metOn: { goose: 3 }, meeting: { id: id as MeetingId, to } }))))!.world!;
    expect(saved('sisters', 'satyr')).toMatchObject({ meeting: { id: 'satyr', to: 'sisters' }, met: ['goose'], metOn: { goose: 3 } });
    expect(saved('barrow', 'satyr').meeting).toBeUndefined();
    expect(saved('sisters', 'nobody').meeting).toBeUndefined();
  });

  it('show no place twice', () => {
    const at = (facts: string[]) => company({ facts, meeting: { id: 'scholar', to: 'oak' } });
    const shown = (facts: string[]) => settle(at(facts), 'a').gains.flatMap((g) => (g.t === 'place' ? [g.at] : []));
    expect(shown([])).toEqual(['weir', 'hermit']);
    expect(shown(['know:hermit'])).toEqual(['weir']);
    // from the Crown both were seen: nobody sells the way there
    expect(shown(['won:crown'])).toEqual([]);
    expect(MEETINGS.scholar.when?.not).toContain('won:crown');
  });

  it('are the same however often a save is loaded, and end the same', () => {
    for (let luck = 1; luck <= 60; luck++) {
      const c = { ...company({ at: 'oak', seen: ALL }), started: luck };
      const [one, two] = [walkTo(c, 'burners'), walkTo(structuredClone(c), 'burners')];
      expect(two).toEqual(one);
      if (!worldOf(one).meeting) continue;
      for (const o of ROAD_OPTIONS) expect(settle(structuredClone(one), o)).toEqual(settle(one, o));
    }
  });

  it('never change who lies in ambush', () => {
    // (as the roads were before anybody was met on them: a company that has met everybody)
    for (let luck = 1; luck <= 200; luck++) {
      const w = { ...newWorld(), day: 5, at: 'thornwood' as PlaceId };
      expect(walkRoad(w, 'burners', luck, 2).world.ambush).toEqual(walkRoad({ ...w, met: [...MEETING_IDS] }, 'burners', luck, 2).world.ambush);
    }
  });
});

describe('what comes of them', () => {
  it('takes its price, and is refused to those who cannot pay', () => {
    expect(cannotSettle(meeting('scholar', 'mill', {}, 0), 'a')).toBe('shop.tooPoor');
    expect(cannotSettle(meeting('family', 'mill', { food: 1 }), 'a')).toBe('meet.noFood');
    const poor = meeting('scholar', 'mill', {}, 0);
    expect(settle(poor, 'a')).toMatchObject({ campaign: poor, ok: false });
    const fed = settle(meeting('family'), 'a').campaign;
    expect([worldOf(fed).food, worldOf(fed).facts.includes('road:family')]).toEqual([2, true]);
    const late = settle(meeting('axle', 'mill', { watch: 3 }), 'a').campaign;
    expect([worldOf(late).day, worldOf(late).watch, worldOf(late).food]).toEqual([11, 0, 3]);
    expect(gold(settle(meeting('scholar'), 'a').campaign)).toBe(200);
  });

  it('lets the company walk on, but for those who will not', () => {
    for (const id of MEETING_IDS) {
      const c = meeting(id, MEETINGS[id].at ?? 'mill');
      const on = settle(c, null);
      if (MEETINGS[id].held) expect(on, id).toMatchObject({ campaign: c, ok: false });
      else expect([worldOf(on.campaign).at, worldOf(on.campaign).meeting, worldOf(on.campaign).met], id).toEqual([MEETINGS[id].at ?? 'mill', undefined, [id]]);
      // whoever holds the road can be answered with empty hands
      if (MEETINGS[id].held) expect(ROAD_OPTIONS.some((o) => !cannotSettle({ ...meeting(id, 'mill', { food: 0 }, 0) }, o)), id).toBe(true);
    }
  });

  it('comes before anything else', () => {
    const c = meeting('goblins');
    expect([walkTo(c, 'oak'), makeCamp(c), doDeed(c)]).toEqual([c, c, c]);
  });
});

describe('the places off the main roads', () => {
  const secrets = PLACE_IDS.filter((p) => PLACES[p].secret);

  it('are not on the map until somebody tells of them, and each is told of twice', () => {
    expect(secrets).toEqual(['weir', 'hermit', 'bones']);
    const told = MEETING_IDS.flatMap(effects).flatMap((e) => (e[0] === 'place' ? [e[1]] : []));
    for (const p of secrets) {
      expect(worldOf(company()).seen, p).not.toContain(p);
      expect(wayTo(worldOf(company({ seen: ALL })), p), p).toEqual([]);
      expect(told.filter((x) => x === p).length, p).toBeGreaterThan(1);
      expect(TRACKS.filter((x) => (x.a === p || x.b === p) && x.path), p).toHaveLength(1);
    }
    const after = worldOf(settle(meeting('scholar'), 'a').campaign);
    expect(secrets.filter((p) => after.seen.includes(p))).toEqual(['weir', 'hermit']);
    // and from the Crown all of the vale is seen
    for (const p of secrets) expect(worldOf(company({ facts: ['won:crown'] })).seen, p).toContain(p);
  });

  it('have somebody or something waiting on the first visit, also after a fight on the way', () => {
    const c = { ...company({ at: 'mill', seen: ALL, facts: ['know:weir'] }) };
    const quest = 'wild.forest@1.5';
    const fought = worldAfter({ ...worldOf(c), ambush: { quest, to: 'weir' } }, { ...createGame(questById(quest), c.party, 1), phase: 'won' });
    expect(fought).toMatchObject({ at: 'weir', ambush: undefined, meeting: { id: 'weir', to: 'weir' } });
    const home = worldOf(settle({ ...c, world: fought }, 'b').campaign);
    expect([home.at, home.meeting, home.food]).toEqual(['weir', undefined, 5]);
    const back = walkRoad({ ...home, at: 'mill', day: 1 }, 'weir', 3, 1).world;
    if (!back.ambush) expect(back.meeting?.id).not.toBe('weir');
  });
});

describe('the purse', () => {
  it('gains less from the roads than from the fights, however one answers', () => {
    // a whole campaign's walking, answered by the dice: gold made on the roads against what the quests pay
    const pay = QUESTS.reduce((n, q) => n + q.reward, 0);
    let most = 0;
    let sum = 0;
    for (let luck = 1; luck <= 60; luck++) {
      const { c } = wander(luck, 50);
      const made = gold(c) - 240;
      most = Math.max(most, made);
      sum += made;
      expect(worldOf(c).food).toBeLessThanOrEqual(VALE.maxFood);
    }
    expect(sum / 60 / pay, `mean ${sum / 60} of ${pay}`).toBeLessThan(0.12);
    expect(most / pay, `most ${most}`).toBeLessThan(0.3);
  });
});
