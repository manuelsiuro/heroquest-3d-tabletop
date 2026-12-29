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
import { newWorld, type Trip } from '../src/engine/vale';
import { AMBIENCES } from '../src/game/ambience/presets';
import type { SaveSlotSummary } from '../src/game/saves';
import { ensureLang, hasKey, LANGS, setLang, t } from '../src/i18n';
import { SITES, sitesOf } from '../src/render/menuStages';
import { deedsDone, landScene } from '../src/ui/lands';
import { freeSlot, landToTry, progressOf } from '../src/ui/slots';
import { chapterName, chapterNo } from '../src/ui/text';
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
        camp: createElement(CampaignScreen, { campaign, onStart: none, onMarket: none, onVale: none, onEnding: none, onAgain: none, onStory: none, onCampaign: none, log: { unread: 0, onOpen: none }, onBack: none, onHelp: none, onSettings: none }),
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
  it('a trip tells what the land adds to it', () => {
    const trip: Trip = { watches: 3, wait: 0, slowed: 0, arrival: 0, meals: 1, heat: 0, hungry: false, dark: false, risk: 0.1, sure: false };
    const told = (land: (typeof REGION_IDS)[number], more: Partial<Trip>) => shown(createElement(TripCost, { land, trip: { ...trip, ...more }, food: 4, brief: true }));
    expect(told('coast', { wait: 2 })).toContain(t('region.coast.wait', { n: 2 }));
    expect(told('deep', { wait: 1 })).toContain(t('region.deep.wait', { n: 1 }));
    expect(told('dunes', { heat: 1 })).toContain(t('vale.trip.heat', { n: 1 }));
    expect(told('rime', { slowed: 1 })).toContain(t('vale.trip.slowed', { n: 1 }));
  });
});
