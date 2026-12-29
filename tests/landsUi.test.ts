// The interface in each of the five lands: its names, its numbers, and nothing of Harrow Vale's elsewhere.
import { existsSync } from 'node:fs';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { REGION_IDS } from '../src/content/world/region';
import { REGIONS, REGION_LIST } from '../src/content/world/regions';
import { atChapter } from '../src/dev/lands';
import { newCampaign } from '../src/engine/campaign';
import { openingOf } from '../src/engine/ending';
import { questHere, worldOf } from '../src/engine/journey';
import { logbookOf } from '../src/engine/logbook';
import { greeting, replies, unheard } from '../src/engine/talk';
import { newWorld, type Trip } from '../src/engine/vale';
import { FOLK_HOME, FOLK_IDS } from '../src/content/world/folk';
import { PLACES, type PlaceId } from '../src/content/world/places';
import { TALKS } from '../src/content/world/talks';
import type { Campaign } from '../src/engine/campaign';
import { AMBIENCES } from '../src/game/ambience/presets';
import type { SaveSlotSummary } from '../src/game/saves';
import { ensureLang, hasKey, LANGS, setLang, t } from '../src/i18n';
import { SITES, sitesOf } from '../src/render/menuStages';
import { deedsDone, landScene } from '../src/ui/lands';
import { freeSlot, landToTry, progressOf } from '../src/ui/slots';
import { chapterName, chapterNo, pair, questT } from '../src/ui/text';
import { doingsAt } from '../src/ui/vale/doings';
import { newsIn, whyGo } from '../src/ui/vale/guide';
import { layNames } from '../src/ui/vale/names';
import { ruleNow, skyOf } from '../src/ui/vale/today';
import { TripCost } from '../src/ui/vale/TripCost';

vi.stubGlobal('window', Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }), innerWidth: 1440, innerHeight: 810 }));
vi.stubGlobal('addEventListener', () => {});
vi.stubGlobal('document', Object.assign(new EventTarget(), { baseURI: 'https://play.test/vaults/', documentElement: {} }));
const { Title } = await import('../src/ui/screens/Title');
const { LandsScreen } = await import('../src/ui/screens/Lands');
const { CampaignScreen } = await import('../src/ui/screens/Campaign');
const { NextReckoning } = await import('../src/ui/screens/NextReckoning');
const { EndingScreen } = await import('../src/ui/screens/Ending');

const none = () => {};
const slots = (...taken: Array<ReturnType<typeof newCampaign> | null>): SaveSlotSummary[] => taken.map((campaign, slot) => ({ slot, campaign, quest: null }));
const shown = (e: ReactElement) => renderToStaticMarkup(e);
const OTHERS = REGION_IDS.filter((id) => id !== 'vale');
/** What only a company of Harrow Vale should read. */
const VALE_ONLY = /Varnhold|Harrow|Hollow King|Roi Creux|Lastlight|Dernière-Lueur|Alderwick/;

beforeAll(() => ensureLang('fr'));
afterAll(() => {
  setLang('en');
  vi.unstubAllGlobals();
});

describe('where a new company goes', () => {
  const some = newCampaign();
  it('takes the slot in use when nobody is in it, else the first free one, and never a taken one by itself', () => {
    expect(freeSlot(slots(null, some, null), 2)).toBe(2);
    expect(freeSlot(slots(some, some, null), 0)).toBe(2);
    expect(freeSlot(slots(some, some), 0)).toBeNull();
  });
  it('shows first a land that no company is in', () => {
    expect(landToTry(slots(null))).toBe('vale');
    expect(landToTry(slots(some))).toBe('coast');
    expect(landToTry(slots(...REGION_IDS.map((r) => newCampaign(undefined, undefined, r))))).toBe('vale');
  });
});

describe('the map', () => {
  it('is told of the deeds done at places, beside the facts', () => {
    expect(deedsDone({ ...newWorld('coast'), deeds: { gibbet: 1 } })).toEqual(['done:cutdown']);
  });
});

describe('chapters', () => {
  it('are numbered by their place in their land, with a prologue in Harrow Vale only', () => {
    for (const r of REGION_LIST) expect(r.chapters.map((q) => chapterNo(q.id)), r.id).toEqual(r.chapters.map((_, i) => (r.id === 'vale' ? i : i + 1)));
    expect(chapterName('ashgate')).toBe(t('campaign.prologue'));
    expect(chapterName(REGIONS.coast.chapters[0].id)).toBe(t('campaign.chapter', { n: 1 }));
  });
  it('each have a spot of their own on the war table', () => {
    for (const id of REGION_IDS) {
      const sites = sitesOf(id);
      expect(sites).toHaveLength(REGIONS[id].chapters.length);
      expect(sites.length).toBeLessThanOrEqual(SITES.length);
      sites.forEach(([u, v], i) => {
        expect(Math.min(u, v, 1 - u, 1 - v), `${id} ${i}`).toBeGreaterThan(0.05);
        for (const [a, b] of sites.slice(0, i)) expect(Math.hypot((u - a) * 1.6, v - b), `${id} ${i}`).toBeGreaterThan(0.09);
      });
    }
  });
});

/** What there is to do where the company stands, the first thing first. */
function doings(c: Campaign) {
  const { story, leads } = logbookOf(c);
  const { at } = worldOf(c);
  const act = { look: none, setOut: none, play: none, trade: none, change: none, sleep: none };
  return doingsAt(c, at, { here: true, walking: false, trip: null, again: null, board: questHere(c), onward: story && story.at !== at ? { at: story.at, why: whyGo(story, leads) } : null }, act);
}
/** The company after it has talked with everybody in a village, as long as anybody had something to say. */
function talked(c: Campaign, village: PlaceId): Campaign {
  let facts = worldOf(c).facts;
  for (let more = true; more; ) {
    more = false;
    for (const id of FOLK_IDS.filter((f) => FOLK_HOME[f] === village)) {
      if (!unheard(TALKS[id], facts)) continue;
      // every question asked, from the first words on
      const seen = new Set([greeting(TALKS[id], facts)!]);
      for (const n of seen)
        for (const x of replies(n, facts)) {
          if (x.facts?.some((f) => !facts.includes(f))) [facts, more] = [[...new Set([...facts, ...x.facts])], true];
          const next = TALKS[id].find((y) => y.id === x.to);
          if (next) seen.add(next);
        }
    }
  }
  return { ...c, world: { ...worldOf(c), facts } };
}

describe('what comes next', () => {
  it.each(REGION_IDS)('in %s is always the next chapter once there is nothing new where the company stands', (id) => {
    for (let n = 0; n < REGIONS[id].chapters.length; n++) {
      const c = atChapter(null, id, n);
      const next = worldOf(c).at;
      // before the chapter's own board, that comes first
      expect(doings(c)[0].label, `${id} ${n}`).toBe(t('vale.quest'));
      for (const at of (Object.keys(REGIONS[id].places) as PlaceId[]).filter((p) => PLACES[p].village)) {
        const come = { ...c, world: { ...worldOf(c), at } };
        if (newsIn(come, at)) expect(doings(come)[0].label).toBe(t('vale.visit', { place: t(`place.${at}.name`) }));
        const told = talked(come, at);
        expect(newsIn(told, at), `${id} ${n} ${at}`).toBe(false);
        const [first] = doings(told);
        expect(first.label).toBe(t('vale.onward', { place: t(`place.${next}.name`) }));
        expect(first.note).toBeTruthy();
      }
    }
  });
  it('is said right after a victory, before the small deed of the place', () => {
    const c = atChapter(null, 'coast', 1);
    const labels = doings({ ...c, world: { ...worldOf(c), at: 'lampfall' } }).map((d) => d.label);
    expect(labels[0]).toContain(t('place.ropewalk.name'));
  });
  it('has the advice the company was given for its reason, else the goal', () => {
    const c = atChapter(null, 'coast', 2);
    const story = { kind: 'story', quest: 'wreckers', at: worldOf(c).at } as const;
    expect(whyGo(story, [])).toBe(questT('wreckers', 'goal'));
    expect(whyGo(story, [{ id: 'lampwright.wreckers', struck: false, fresh: false }])).toBe(t('lead.lampwright.wreckers'));
    expect(whyGo(story, [{ id: 'lampwright.wreckers', struck: true, fresh: false }])).toBe(questT('wreckers', 'goal'));
  });
});

describe('the names on the map', () => {
  it('the next chapter’s waits at the edge while a panel or the view’s end hides its place, and says which way it lies', () => {
    const free = { x: 0, y: 0, w: 480, h: 400 };
    const name = (x: number, y: number, keep?: boolean) => ({ id: 'a', x, y, w: 100, rank: 2, keep });
    expect(layNames([name(700, 200)], free, []).get('a')!.show).toBe('none');
    const under = layNames([name(700, 200, true)], free, []).get('a')!;
    expect(under).toMatchObject({ show: 'full', away: 0 });
    expect(under.x + 60).toBeLessThanOrEqual(480);
    expect(layNames([name(240, 900, true)], free, []).get('a')).toMatchObject({ show: 'full', away: 90 });
    expect(layNames([name(240, 200, true)], free, []).get('a')!.away).toBeUndefined();
  });
});

describe('the day on the map', () => {
  it('has a word for its weather at every place', () => {
    for (const r of REGION_LIST) for (const at of Object.keys(r.places) as PlaceId[]) for (let day = 1; day < 30; day++) expect(skyOf({ ...newWorld(r.id), at, day }).words).not.toContain('weather.');
  });
  it('tells which special roads are open now', () => {
    const open = (id: (typeof REGION_IDS)[number]) => [0, 1, 2, 3].map((watch) => ruleNow({ ...newWorld(id), watch })?.good ?? null);
    expect(open('coast')).toEqual([true, false, true, false]);
    expect(open('deep')).toEqual([false, false, true, true]);
    expect(open('dunes')).toEqual([null, false, null, null]);
    expect(open('vale')).toEqual([null, null, null, null]);
  });
  it('tells of the snow when it slows the roads over the ice', () => {
    const snowy = Array.from({ length: 40 }, (_, i) => ({ ...newWorld('rime'), day: i + 1 })).filter((w) => ruleNow(w));
    expect(snowy.length).toBeGreaterThan(3);
    for (const w of snowy) expect(skyOf(w).words).toBe(t('weather.snow'));
  });
});

describe.each(LANGS)('in %s', (lang) => {
  beforeAll(() => setLang(lang));
  it('every land has its picture, its scene and its words', () => {
    for (const id of REGION_IDS) {
      expect(existsSync(`public/lands/${id}.webp`), id).toBe(true);
      expect(AMBIENCES).toContain(landScene(id));
      for (const k of ['name', 'kicker', 'desc', 'rule']) expect(hasKey(`region.${id}.${k}`), `${id} ${k}`).toBe(true);
      for (const page of openingOf(newCampaign(undefined, undefined, id))) expect(hasKey(page) && hasKey(`${page}.text`), page).toBe(true);
    }
  });
  it('a deed that makes roads safer says which', () => {
    for (const r of REGION_LIST) for (const [p, { deed }] of Object.entries(r.places)) if (deed?.gives[0] === 'fact') expect(hasKey(`vale.gives.fact.${p}`), p).toBe(true);
  });
  it('the choice names all five', () => {
    const page = shown(createElement(LandsScreen, { active: 0, onNext: none, onBack: none }));
    expect(page.match(/role="radio"/g)).toHaveLength(REGION_IDS.length);
    // (a picture's whole address: it stands in a CSS variable, where a relative one is looked for beside the style sheet)
    for (const id of REGION_IDS) for (const x of [t(`region.${id}.name`), `url(https://play.test/lands/${id}.webp)`]) expect(page).toContain(x);
  });
  it.each(OTHERS)('a company of %s reads nothing of Harrow Vale', (id) => {
    for (const n of [0, 3, 99]) {
      const campaign = atChapter(null, id, n);
      const pages = {
        title: createElement(Title, { campaign, slot: 0, onSelectSlot: none, onDeleteSlot: none, onContinue: none, onCampaign: none, onDelve: none, onVale: none, onCustom: none, onJournal: none, onDaily: none, onNew: none, onHelp: none, onSettings: none }),
        camp: createElement(CampaignScreen, { campaign, onStart: none, onMarket: none, onVale: none, onEnding: none, onAgain: none, onStory: none, act: none as never, log: { unread: 0, onOpen: none }, onBack: none, onHelp: none, onSettings: none }),
        ...(n === 99 ? { choice: createElement(EndingScreen, { campaign, doors: [], onDecide: none, onLater: none }) } : {}),
      };
      for (const [name, page] of Object.entries(pages)) {
        const words = shown(page);
        expect(words.match(VALE_ONLY)?.[0], `${name}, chapter ${n}`).toBeUndefined();
        if (name !== 'choice') expect(words, name).toContain(t(`region.${id}.name`));
      }
      expect(progressOf(campaign)).toContain(`${Math.min(n, 8)}/8`);
    }
    // (the next story may be Harrow Vale's: only its name and its picture's words are there)
    const again = shown(createElement(NextReckoning, { campaign: atChapter(null, id, 99), away: false, onBegin: none, onMarket: none, onBack: none }));
    expect(again).toContain(t('reckoning.text.away').split('.')[0].replace(/'/g, '&#x27;'));
  });
  it('writes its colon the way the language does', () => expect(pair('a', 'b')).toMatch(lang === 'fr' ? /^a[\u00a0\u202f]: b$/ : /^a: b$/));
  it('the title has one way into another land’s campaign, two into Harrow Vale’s', () => {
    const ways = (id: (typeof REGION_IDS)[number]) => shown(createElement(Title, { campaign: atChapter(null, id, 2), slot: 0, onSelectSlot: none, onDeleteSlot: none, onContinue: none, onCampaign: none, onDelve: none, onVale: none, onCustom: none, onJournal: none, onDaily: none, onNew: none, onHelp: none, onSettings: none })).match(/title-way-name/g)!.length;
    for (const id of OTHERS) expect(ways(id)).toBe(ways('vale') - 1);
  });
  it('a trip tells what the land adds to it', () => {
    const trip: Trip = { watches: 3, wait: 0, slowed: 0, arrival: 0, meals: 1, heat: 0, hungry: false, dark: false, risk: 0.1, sure: false };
    const told = (land: (typeof REGION_IDS)[number], more: Partial<Trip>) => shown(createElement(TripCost, { land, trip: { ...trip, ...more }, food: 4, brief: true }));
    expect(told('coast', { wait: 2 })).toContain(t('region.coast.wait', { n: 2 }));
    expect(told('deep', { wait: 1 })).toContain(t('region.deep.wait', { n: 1 }));
    expect(told('dunes', { heat: 1 })).toContain(t('vale.trip.heat', { n: 1 }));
    expect(told('rime', { slowed: 1 })).toContain(t('vale.trip.slowed', { n: 1 }));
  });
});
