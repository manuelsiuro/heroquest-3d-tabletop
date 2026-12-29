// Every land alike: its ids are its own, its places can be reached, its people heard, its facts matter, its
// words are there in both languages, its story ends whatever was done, and the test bot can win its chapters.
// What only Harrow Vale promises is in vale.test.ts, story.test.ts and the others; a land's own in tests/regions/.
import { describe, expect, it } from 'vitest';
import { isRelic } from '../src/content/finds/legends';
import type { Condition, FolkId } from '../src/content/world/folk';
import { parseWorldId, placeQuestId, questName, wildId } from '../src/content/world/ids';
import type { MeetingId, MeetOption } from '../src/content/world/meetings';
import type { PlaceId } from '../src/content/world/places';
import { weatherOn } from '../src/content/world/weather';
import { REGION_IDS, type RegionDef } from '../src/content/world/region';
import { regionNaming, regionOf, regionOfQuest, REGION_LIST, REGIONS } from '../src/content/world/regions';
import { ENDING_WORDS, endingKey, openingKey, wayKey } from '../src/content/world/regions/keys';
import { questById } from '../src/content/quests';
import { newCampaign } from '../src/engine/campaign';
import { castQuest } from '../src/engine/casting';
import { ledgerOf, ledgerWaits, openingOf, settleLedger, epilogue } from '../src/engine/ending';
import { holds } from '../src/engine/folk';
import { campMeals, makeCamp, walkTo, worldOf } from '../src/engine/journey';
import { beginAgain } from '../src/engine/reckoning';
import { nodeOf } from '../src/engine/talk';
import { validateQuest } from '../src/engine/validate';
import { newWorld, tripOf, wayTo, type World } from '../src/engine/vale';
import { mendCampaign } from '../src/game/saveCheck';
import { hasKey, LANGS, t } from '../src/i18n';
import coast from '../src/i18n/regions/coast.en';
import deep from '../src/i18n/regions/deep.en';
import dunes from '../src/i18n/regions/dunes.en';
import rime from '../src/i18n/regions/rime.en';
import { replyText } from '../src/ui/contentText';
import { aftermath } from '../src/ui/text';
import { kitFor, measureQuest } from '../bot/bot';

const all = <T>(r: Readonly<Record<string, T>>): Array<[string, T]> => Object.entries(r);
const options = (r: RegionDef): MeetOption[] => all(r.meetings).flatMap(([, m]) => [m.a, m.b]);
const factsAsked = (when?: Condition) => [...(when?.has ?? []), ...(when?.not ?? [])];
/** Every land but one still being made: it has no chapters, or nothing to end them with. */
const whole = REGION_LIST.filter((r) => r.chapters.length && r.ending.cards.length && r.opening.length);

/** Everything a land can make true. */
function given(r: RegionDef): Set<string> {
  const effects = options(r).flatMap((o) => [...o.ok, ...(o.bad ?? [])]);
  return new Set([
    ...r.chapters.map((q) => `won:${q.id}`),
    ...r.quests.filter((q) => !q.peaceful).map((q) => `won:${questName(q.id)}`),
    ...all(r.places).flatMap(([, p]) => (p.again ? [`again:${p.quest}`] : [])),
    ...all(r.places).flatMap(([, p]) => (p.deed?.gives[0] === 'fact' ? [p.deed.gives[1]] : [])),
    ...all(r.talks).flatMap(([, nodes]) => nodes.flatMap((n) => n.replies.flatMap((x) => x.facts ?? []))),
    ...effects.flatMap((e) => (e[0] === 'mark' ? [`road:${e[1]}`] : e[0] === 'place' ? [`know:${e[1]}`] : [])),
    ...r.works.map((w) => `built:${w.id}`),
    ...r.ending.ways.map((w) => `${r.ending.fact}:${w.id}`),
    ...r.echoes.filter((e) => e.when).map((e) => `echo:${e.id}`),
  ]);
}

/** Every fact that something in the land goes by. */
const minded = (r: RegionDef): Set<string> =>
  new Set([
    ...all(r.places).flatMap(([, p]) => p.needs ?? []),
    ...r.tracks.flatMap((x) => x.needs ?? []),
    ...r.works.map((w) => w.needs),
    ...r.rules.risks.map((x) => x.has),
    ...all(r.talks).flatMap(([, nodes]) => nodes.flatMap((n) => [n.when, ...n.replies.map((x) => x.when)].flatMap(factsAsked))),
    ...all(r.errands).flatMap(([, steps]) => steps.flatMap(([f, , needs]) => [f, ...(needs ? [needs] : [])])),
    ...all(r.meetings).flatMap(([, m]) => factsAsked(m.when)),
    ...r.echoes.flatMap((e) => factsAsked(e.when)),
    ...r.quests.flatMap((q) => (q.folk ?? []).flatMap((f) => factsAsked(f.when))),
    ...r.ending.cards.flatMap((c) => [...c.tells.flat(), ...Object.values(c.heroes ?? {}).flat()].flatMap((l) => factsAsked(l.when))),
  ]);

const noted = (r: RegionDef): Set<string> => new Set([...r.tales.map(([f]) => f), ...r.leads.flatMap((l) => [...l.heard.flatMap(factsAsked), ...l.done])]);

/** Not a land's own to give: the heroes' bonds, their purse, a full pouch. */
const SHARED = /^(bond:|purse:|relic:|meet:|deed:|woke:)/;

/** A company there to which all has happened. */
function everythingAt(r: RegionDef, at: string): World {
  return { ...newWorld(r.id), at: at as PlaceId, day: 5, food: 20, seen: Object.keys(r.places) as PlaceId[], facts: [...given(r)] };
}

function expectSaid(keys: string[]) {
  for (const k of keys) for (const l of LANGS) expect(t(k, undefined, l), `${l} ${k}`).not.toBe(k);
}

describe('the lands together', () => {
  it('share no id, and each thing is known to be its land’s', () => {
    const kinds: Array<(r: RegionDef) => string[]> = [
      (r) => Object.keys(r.places), (r) => r.chapters.map((q) => q.id), (r) => r.quests.map((q) => questName(q.id)), (r) => Object.keys(r.talks), (r) => Object.keys(r.beds), (r) => r.works.map((w) => w.id),
      (r) => Object.keys(r.meetings), (r) => r.echoes.map((e) => e.id), (r) => r.tales.map(([f]) => f), (r) => r.leads.map((l) => l.id), (r) => r.ending.cards.map((c) => c.id), (r) => [...r.lands], (r) => [r.ending.fact],
      (r) => all(r.places).flatMap(([, p]) => p.deed?.id ?? []),
    ];
    for (const of of kinds) {
      const ids = REGION_LIST.flatMap(of);
      expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    }
    for (const r of REGION_LIST) {
      expect(REGIONS[r.id]).toBe(r);
      for (const p of Object.keys(r.places)) expect(regionOf(p)).toBe(r);
      for (const q of r.chapters) expect(regionOfQuest(q.id)).toBe(r);
      for (const q of r.quests) {
        expect(q.id.startsWith(`${r.id}.`), q.id).toBe(true);
        expect([regionOfQuest(`${q.id}@3+`), regionNaming(questName(q.id))]).toEqual([r, r]);
      }
      for (const land of r.lands) expect(regionOfQuest(wildId(land, 2, 5))).toBe(r);
    }
    expect(regionOfQuest('delve-long-3-0-7')).toBeUndefined();
    expect(parseWorldId('nowhere.wolves@3')).toBeNull();
  });

  it('write no text twice', () => {
    const keys = [coast, dunes, rime, deep].flatMap((x) => Object.keys(x));
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
  });

  it('keep a save to its own land', () => {
    const c = { ...newCampaign(undefined, 'standard', 'coast'), completed: ['ashgate'], world: { ...newWorld('coast'), seen: ['saltmere', 'mill'] as PlaceId[], facts: ['won:wolves', 'met:harbourmaster', 'road:odd'] } };
    const mended = mendCampaign(structuredClone(c))!;
    expect(mended).toMatchObject({ region: 'coast', completed: [], world: { at: 'saltmere', seen: ['saltmere'], facts: ['met:harbourmaster', 'road:odd'] } });
    expect(mendCampaign({ ...newCampaign(), region: 'atlantis' })).not.toHaveProperty('region');
    expect(mendCampaign({ ...newCampaign(), region: 'vale' })).not.toHaveProperty('region');
    // a company standing in another land starts its own anew
    expect(mendCampaign({ ...newCampaign(), region: 'rime', world: newWorld() })).not.toHaveProperty('world');
  });
});

describe('what sets each land apart', () => {
  const trip = (r: RegionDef, at: string, to: string, w: Partial<World>) => tripOf({ ...everythingAt(r, at), ...w }, [to as PlaceId]);

  it('a road that is not open is waited for, by day or by night', () => {
    for (const r of [REGIONS.coast, REGIONS.deep]) {
      const { a, b, open, watches } = r.tracks.find((x) => x.open)!;
      for (const watch of [0, 1, 2, 3]) {
        const wait = [0, 1, 2, 3].find((n) => open!.includes((watch + n) % 4))!;
        expect(trip(r, a, b, { watch }), `${a} ${b} at ${watch}`).toMatchObject({ wait, watches: wait + watches });
      }
    }
  });

  it('noon costs the waste a meal more, and its nights are the safer', () => {
    const { a, b } = REGIONS.dunes.tracks.find((x) => x.risk > 0.1)!;
    expect([0, 1, 2].map((watch) => trip(REGIONS.dunes, a, b, { watch }).heat)).toEqual([0, 1, 0]);
    expect(trip(REGIONS.dunes, a, b, { watch: 3 }).risk).toBeLessThan(trip(REGIONS.dunes, a, b, { watch: 0 }).risk);
  });

  it('a night in the open costs the marches a meal more, and snow on the ice a watch', () => {
    const at = (id: 'vale' | 'rime') => ({ ...newCampaign(undefined, 'standard', id), world: everythingAt(REGIONS[id], REGIONS[id].start) });
    expect((['vale', 'rime'] as const).map((id) => [campMeals(at(id)), 20 - worldOf(makeCamp(at(id))).food])).toEqual([[1, 1], [2, 2]]);
    const { a, b, watches } = REGIONS.rime.tracks.find((x) => x.land === 'glacier')!;
    const day = (snow: boolean) => Array.from({ length: 60 }, (_, d) => d + 2).find((d) => (weatherOn(d, 'glacier') === 'snow') === snow)!;
    expect([true, false].map((snow) => trip(REGIONS.rime, a, b, { day: day(snow) })).map((x) => [x.slowed, x.watches])).toEqual([[1, watches + 1], [0, watches]]);
  });
});

describe.each(REGION_IDS.map((id) => [id, REGIONS[id]] as const))('%s', (id, r) => {
  it('has roads between its own places, that lead everywhere from where it starts', () => {
    expect(r.places[r.start]?.village).toBeDefined();
    const roads = r.tracks.map(({ a, b }) => [a, b].sort().join(' '));
    expect(roads.filter((x, i) => roads.indexOf(x) !== i)).toEqual([]);
    for (const { a, b, land, open } of r.tracks) {
      expect([a in r.places, b in r.places, a !== b, r.lands.includes(land)], `${a} ${b}`).toEqual([true, true, true, true]);
      if (open) expect(open.length && open.every((w) => [0, 1, 2, 3].includes(w)), `${a} ${b}`).toBe(true);
    }
    for (const p of Object.keys(r.places)) if (p !== r.start) expect(wayTo(everythingAt(r, r.start), p as PlaceId).at(-1), p).toBe(p);
    for (const [p, { x, y }] of all(r.places)) expect(x > 0 && y > 0 && x < r.sheet.w && y < r.sheet.h, p).toBe(true);
  });

  it('tells what each road takes before it is walked', () => {
    for (const { a, b } of r.tracks)
      for (const watch of [0, 1, 2, 3]) {
        const c = { ...newCampaign(undefined, 'standard', id), world: { ...everythingAt(r, a), watch, scouted: 99 } };
        const trip = tripOf(worldOf(c), [b as PlaceId], c.started);
        const there = worldOf(walkTo(c, b as PlaceId));
        expect([(there.day - 5) * 4 + there.watch - watch, there.watch, 20 - there.food], `${a} ${b} at ${watch}`).toEqual([trip.watches, trip.arrival, trip.meals]);
      }
  });

  it('gives every place, village and person what belongs to them', () => {
    const quests = new Set(r.quests.map((q) => questName(q.id)));
    for (const [p, place] of all(r.places)) {
      if (place.quest) expect(quests.has(place.quest), `${p}: ${place.quest}`).toBe(true);
      if (place.village) expect([quests.has(p), place.village.bed in r.beds], p).toEqual([true, true]);
      if (place.story && r.chapters.length) expect(r.chapters.some((q) => q.id === place.story), p).toBe(true);
    }
    for (const q of r.chapters) expect(all(r.places).filter(([, p]) => p.story === q.id), q.id).toHaveLength(1);
    for (const x of r.works) expect(r.places[x.at]?.village, x.id).toBeDefined();
    for (const [bed, { work }] of all(r.beds)) expect(r.works.some((x) => x.id === work), bed).toBe(true);
    for (const [folk, home] of all(r.folkHome)) expect(r.places[home]?.village, folk).toBeDefined();
    for (const l of r.leads) expect(l.at in r.places, l.id).toBe(true);
    for (const e of r.echoes) expect(r.chapters.some((q) => q.id === e.quest), e.id).toBe(true);
    expect(Object.keys(r.talks).sort()).toEqual(Object.keys(r.folkHome).sort());
    expect(r.series.flat().filter((m) => !(m in r.meetings))).toEqual([]);
    const orders = r.chapters.map((q) => q.order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });

  it('has sound boards', () => {
    for (const q of r.chapters) expect(validateQuest(q), q.id).toEqual([]);
    for (const q of r.quests) expect(validateQuest(questById(placeQuestId(q.id, Math.max(1, q.order)))), q.id).toEqual([]);
  });

  it('asks only for what can come true, and gives nothing that nobody minds', () => {
    const can = given(r);
    const asks = new Set([...minded(r), ...noted(r)]);
    expect([...asks].filter((f) => !can.has(f) && !SHARED.test(f))).toEqual([]);
    // (a place put on the map, a blessing and a promise are used by the rules themselves)
    expect([...can].filter((f) => !asks.has(f) && !/^(know|bless|take|paid|again|late|echo|heard):/.test(f))).toEqual([]);
  });

  it('has a way to every line of every talk, and a way out of each', () => {
    for (const [folk, nodes] of all(r.talks)) {
      const to = new Set(nodes.flatMap((n) => n.replies.flatMap((x) => x.to ?? [])));
      for (const n of nodes) {
        expect(!n.sub || to.has(n.id), `${folk}.${n.id}`).toBe(true);
        expect(n.replies.some((x) => x.bye || !x.to || x.facts), `${folk}.${n.id}`).toBe(true);
        for (const x of n.replies) if (x.to) expect(nodeOf(nodes, x.to), `${folk}.${n.id}.${x.id}`).toBeDefined();
      }
    }
  });
});

describe.each(whole.map((r) => [r.id, r] as const))('%s, whole', (id, r) => {
  it('has its words in both languages', () => {
    expectSaid([
      ...['name', 'kicker', 'desc', 'rule'].map((k) => `region.${id}.${k}`),
      ...(r.tracks.some((x) => x.open) ? [`region.${id}.wait`] : []),
      ...all(r.places).flatMap(([p, x]) => [`place.${p}.name`, `place.${p}.text`, ...(x.quest || x.story ? [`place.${p}.after`] : []), ...(x.deed ? [`vale.deed.${x.deed.id}`, `vale.done.${x.deed.id}`] : []), ...(x.again ? [`vale.again.${p}`] : [])]),
      ...Object.keys(r.beds).flatMap((b) => [`vale.${b}`, `vale.${b}.desc`, `vale.done.${b}`, `vale.${b}.built`, `vale.${b}.built.desc`, `vale.done.${b}.built`]),
      ...r.works.flatMap((x) => [`vale.work.${x.id}`, `vale.work.${x.id}.desc`, `vale.built.${x.id}`]),
      ...[...r.chapters, ...r.quests].flatMap((q) => ['title', 'brief', 'goal'].map((part) => `quest.${q.id}.${part}`)),
      ...[...r.chapters, ...r.quests].flatMap((q) => [...(q.triggers ?? []).flatMap((x) => x.message ?? []), ...q.monsters.flatMap((m) => m.name ?? [])]),
      ...all(r.meetings).flatMap(([m, x]) => [`meet.${m}`, `meet.${m}.text`, ...(['a', 'b'] as const).flatMap((o) => [`meet.${m}.${o}`, `meet.${m}.${o}.ok`, ...(x[o].odds ? [`meet.${m}.${o}.bad`] : [])])]),
      ...r.echoes.flatMap((e) => [`echo.${e.id}`, ...(e.when ? [`tale.echo.${e.id}`] : [])]),
      ...r.tales.map(([f]) => `tale.${f.replaceAll(':', '.')}`),
      ...r.leads.map((l) => `lead.${l.id}`),
      ...all(r.errands).flatMap(([q, steps]) => [`errand.${q}`, ...steps.map(([f]) => `todo.${f.replaceAll(':', '.')}`)]),
      ...all(r.talks).flatMap(([f, nodes]) => [`folk.${f}.name`, `folk.${f}.title`, ...nodes.map((n) => `talk.${f}.${n.id}`)]),
      ...r.opening.flatMap((p) => [openingKey(r, p), `${openingKey(r, p)}.text`]),
      ...ENDING_WORDS.map((w) => endingKey(r, w)),
      ...r.ending.ways.flatMap(({ id: way }) => ['', '.say', '.price'].map((x) => wayKey(r, way) + x)),
      ...r.ending.cards.flatMap((c) => [`epilogue.${c.id}`, ...[...c.tells.flat(), ...Object.values(c.heroes ?? {}).flat()].map((l) => `epilogue.${c.id}.${l.id}`)]),
    ]);
    for (const [f, nodes] of all(r.talks)) for (const n of nodes) for (const x of n.replies) for (const l of LANGS) expect(replyText(f as FolkId, n.id, x.id, l), `${l} ${f}.${n.id}.${x.id}`).not.toMatch(/^talk\./);
    for (const q of r.chapters) expect(aftermath(q.id), q.id).not.toBeNull();
    // the companion of a quest is somebody
    for (const q of [...r.chapters, ...r.quests]) if (q.companion && id !== 'vale') expect(hasKey(`companion.${questName(q.id)}`), q.id).toBe(true);
  });

  it('ends whatever was done, by one last choice, with every line told to somebody', () => {
    const c = { ...newCampaign(undefined, 'standard', id), completed: r.chapters.map((q) => q.id) };
    expect(r.chapters.at(-1)!.id).toBe(r.ending.chapter);
    expect(r.ending.ways).toHaveLength(3);
    expect(ledgerWaits(c)).toBe(true);
    expect(settleLedger(c, 'nonsense')).toBe(c);
    for (const { id: way } of r.ending.ways) {
      const over = settleLedger(c, way);
      expect([ledgerOf(over), ledgerWaits(over)]).toEqual([way, false]);
      for (const page of epilogue([`${r.ending.fact}:${way}`], id)) expect(page.lines.length + page.heroes.length, `${way} ${page.card.id}`).toBeGreaterThan(0);
    }
    // a line can be told when no line before it in its list must hold with it
    for (const card of r.ending.cards)
      for (const list of [...card.tells, ...Object.values(card.heroes ?? {})])
        list.forEach((l, i) => {
          const facts = [...(l.when?.has ?? [])];
          for (const e of list.slice(0, i)) if (holds(e.when, facts)) facts.push(...(e.when?.not ?? []).filter((f) => !l.when?.not?.includes(f)).slice(0, 1));
          expect(list.find((x) => holds(x.when, facts)), `${card.id}.${l.id}`).toBe(l);
        });
  });

  it('opens a new campaign, and the next Reckoning may go there or elsewhere', () => {
    const c = settleLedger({ ...newCampaign(undefined, 'standard', id), completed: r.chapters.map((q) => q.id) }, r.ending.ways[0].id);
    const same = beginAgain(c, [], 5);
    const other = REGION_LIST.find((x) => x.id !== id && x.opening.length) ?? r;
    const away = beginAgain(c, [], 5, other.id);
    expect([same.region ?? 'vale', away.region ?? 'vale', same.cycle, away.cycle]).toEqual([id, other.id, 2, 2]);
    expect(away.stories![0].region ?? 'vale').toBe(id);
    for (const x of [newCampaign(undefined, 'standard', id), same, away]) {
      expect(openingOf(x).length).toBeGreaterThan(0);
      expectSaid(openingOf(x).flatMap((k) => [k, `${k}.text`]));
      const { region, stories, completed } = mendCampaign(structuredClone(x))!;
      expect({ region, stories, completed }).toEqual({ region: x.region, stories: x.stories, completed: x.completed });
    }
  });

  it('has people on its roads who come once, or in turn', () => {
    const c0 = { ...newCampaign(undefined, 'standard', id), started: 3 };
    const met = new Set<MeetingId>();
    for (const { a, b } of r.tracks)
      for (let luck = 0; luck < 12; luck++) {
        const c = { ...c0, started: luck, world: everythingAt(r, a) };
        const m = worldOf(walkTo(c, b as PlaceId)).meeting;
        if (m) met.add(m.id);
      }
    expect(met.size).toBeGreaterThan(2);
    for (const m of met) expect(m in r.meetings, m).toBe(true);
  });

  it('holds no relic but its own', () => {
    for (const q of [...r.chapters, ...r.quests.map((x) => questById(placeQuestId(x.id, Math.max(1, x.order))))])
      for (let seed = 1; seed <= 6; seed++) {
        const cast = castQuest(q, kitFor(q.order, seed), seed);
        const found = [...cast.chests.flatMap((x) => x.finds ?? []), ...(cast.prize ? [cast.prize] : []), ...cast.traders.flatMap((x) => x.stock.flatMap((o) => ('find' in o.goods ? [o.goods.find] : [])))];
        expect(found.filter((f) => isRelic(f) && !r.relics!.includes(f)), q.id).toEqual([]);
      }
  });

  // (Harrow Vale's are measured by balance.test.ts)
  it.skipIf(id === 'vale')('has chapters the test bot can win', { timeout: 120_000 }, () => {
    const wins = r.chapters.map((q) => ({ id: q.id, win: measureQuest(q, 4).win }));
    expect(wins.filter((x) => x.win < 0.5)).toEqual([]);
  });
});
