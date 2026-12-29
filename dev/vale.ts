// Dev map of the open air: all of one land at once (`?region=coast`), on the game's own 3D map without its clouds, every place named (dashboard: /dev/#/vale). The controls set how far the
// campaign is, the hour and the weather; a place tells what it holds and where its roads go. Everything
// is read from content/world, so a new place or road shows here by itself. Console: __vale, the map.
import { panel, query, readout } from './kit/page';
import '@fontsource/cinzel/700.css';
import { placeQuestId } from '../src/content/world/ids';
import { MEETING_IDS, MEETINGS } from '../src/content/world/meetings';
import type { PlaceId } from '../src/content/world/places';
import { REGION_IDS } from '../src/content/world/region';
import { REGIONS } from '../src/content/world/regions';
import { WORLD_QUESTS } from '../src/content/world/quests';
import type { Weather } from '../src/content/world/weather';
import { newWorld, recall, tripOf, wayTo, wonAt, type World } from '../src/engine/vale';
import { ensureLang, setLang, t, type Lang } from '../src/i18n';
import { LANDS } from '../src/render/vale/lands';
import { createValeMap, type ValeMap } from '../src/render/vale/valeMap';
import { questT } from '../src/ui/text';
import { layNames } from '../src/ui/vale/names';
import { h } from './kit/dom';
import { qualitySelect, startQuality } from './stage';

const REGION = REGION_IDS.find((r) => r === query.get('region')) ?? 'vale';
const { start, places: PLACES, tracks: TRACKS, works: WORKS } = REGIONS[REGION];
const PLACE_IDS = Object.keys(PLACES) as PlaceId[];

const isPlace = (p: string | null): p is PlaceId => p !== null && p in PLACES;
const placeAsked = (key: string): PlaceId => {
  const p = query.get(key);
  return isPlace(p) ? p : (start as PlaceId);
};

/** The chapters in the order they are played. */
const CHAPTERS: readonly string[] = REGIONS[REGION].chapters.map((q) => q.id);
const placeOf = (chapter: string) => PLACE_IDS.find((p) => PLACES[p].story === chapter)!;
const HOURS = ['Morning', 'Noon', 'Dusk', 'Night'] as const;
const WEATHERS: readonly Weather[] = ['clear', 'mist', 'rain', 'snow'];
/** What else changes the map or its roads, beside the chapters: a fact, and its button. */
const FACTS: ReadonlyArray<[fact: string, label: string]> = [
  ...PLACE_IDS.flatMap((p): Array<[string, string]> => (PLACES[p].quest ? [[`won:${PLACES[p].quest}`, `Won: ${PLACES[p].quest}`]] : [])),
  ...WORKS.map(({ id }): [string, string] => [`built:${id}`, `Built: ${id}`]),
  ...LANDS[REGION].told.map((fact): [string, string] => [fact, fact]),
  ...PLACE_IDS.flatMap((p): Array<[string, string]> => (PLACES[p].needs?.startsWith('know:') ? [[PLACES[p].needs, `Told of: ${p}`]] : [])),
];

// ---------------------------------------------------------------- what the page shows (kept in its URL)

let quality = startQuality('high');
let chapters = Math.min(CHAPTERS.length, Math.max(0, Number(query.get('won')) || 0));
const facts = new Set((query.get('facts') ?? '').split(',').filter((f) => FACTS.some(([x]) => x === f)));
let hour = Math.min(3, Math.max(0, Number(query.get('hour') ?? 1) || 0));
const askedWeather = query.get('weather') as Weather;
let weather: Weather = WEATHERS.includes(askedWeather) ? askedWeather : 'clear';
let clouds = query.flag('clouds');
let sel = placeAsked('place');
let at = placeAsked('at');

/** The campaign's world at this point. With the clouds, only what the company knows; else every place. */
function worldNow(): World {
  const won = CHAPTERS.slice(0, chapters);
  // (on its first day a company meets hardly anybody: not what the roads are like)
  let w = recall({ ...newWorld(REGION), day: 2, watch: hour, facts: [...facts] }, won);
  // it has been wherever it won something, and saw the next places from there
  for (const p of PLACE_IDS) if ((PLACES[p].story ?? PLACES[p].quest) && wonAt(w, p)) w = recall({ ...w, at: p }, won);
  w = recall({ ...w, at }, won);
  return clouds ? w : { ...w, seen: [...PLACE_IDS] };
}

// ---------------------------------------------------------------- names over the map

type Kind = 'campaign' | 'village' | 'quest' | 'secret' | 'spot';
const KIND_NAME: Record<Kind, string> = { campaign: 'Chapter of the campaign', village: 'Village', quest: 'Side quest', secret: 'Secret place', spot: 'Place on the road' };
const RANK: Record<Kind, number> = { campaign: 1, village: 2, quest: 3, secret: 4, spot: 5 };
const kindOf = (p: PlaceId): Kind => {
  const { story, village, quest, secret } = PLACES[p];
  return story ? 'campaign' : village ? 'village' : quest ? 'quest' : secret ? 'secret' : 'spot';
};
const signOf = (p: PlaceId) => {
  const { story } = PLACES[p];
  return story ? String(CHAPTERS.indexOf(story) + 1) : { village: '⌂', quest: '!', secret: '?', spot: '·', campaign: '' }[kindOf(p)];
};
const nameOf = (p: PlaceId) => t(`place.${p}.name`);

const canvas = document.getElementById('c') as HTMLCanvasElement;
const names = document.getElementById('names')!;
const info = document.getElementById('info')!;
const labels = new Map(
  PLACE_IDS.map((p) => {
    const pin = h('button', { class: `pin ${kindOf(p)}`, type: 'button', onclick: () => pick(p) }, signOf(p));
    const name = h('button', { class: 'place', type: 'button', tabindex: -1, 'aria-hidden': 'true', onclick: () => pick(p) });
    names.append(name, pin);
    return [p, { pin, name }] as const;
  }),
);
const spots = new Map<PlaceId, readonly [number, number]>();
const widths = new Map<PlaceId, number>();
let waiting = false;
/** A pin's size, in pixels. */
const PIN = 19;

/** What the two panels leave of the window. */
const free = () => {
  const [left, right] = [ui.el.getBoundingClientRect(), info.getBoundingClientRect()];
  // (folded up, the controls are only a small title)
  const x = ui.el.classList.contains('collapsed') ? 0 : left.right;
  return { x, y: 0, w: Math.max(200, right.left - x), h: innerHeight };
};

/** A pin on every place, always; its name below or above it where that hides no other. */
function layLabels() {
  waiting = false;
  const list = PLACE_IDS.flatMap((id) => {
    const spot = spots.get(id);
    return spot && world.seen.includes(id) ? [{ id, x: spot[0], y: spot[1], w: widths.get(id) ?? 0, rank: id === sel ? 0 : RANK[kindOf(id)] }] : [];
  });
  const shown = layNames(list, free(), list.map(({ x, y }) => ({ x: x - PIN / 2, y: y - PIN / 2, w: PIN, h: PIN })));
  for (const [id, { pin, name }] of labels) {
    const [spot, s] = [list.find((n) => n.id === id), shown.get(id)];
    pin.hidden = !spot;
    name.hidden = s?.show !== 'full';
    if (spot) pin.style.transform = `translate(calc(${spot.x.toFixed(1)}px - 50%), calc(${spot.y.toFixed(1)}px - 50%))`;
    if (s) name.style.transform = `translate(calc(${s.x.toFixed(1)}px - 50%), ${s.y.toFixed(1)}px)`;
  }
}

function nameLabels() {
  for (const [id, { pin, name }] of labels) {
    pin.title = nameOf(id);
    pin.setAttribute('aria-label', nameOf(id));
    name.hidden = false;
    name.textContent = nameOf(id);
    widths.set(id, name.offsetWidth);
  }
}

// ---------------------------------------------------------------- the map

function makeMap(): ValeMap {
  const m = createValeMap(canvas, {
    region: REGION,
    quality,
    reducedMotion: query.flag('rm'),
    survey: true,
    onPick: pick,
    onLabel(p, x, y) {
      spots.set(p, [x, y]);
      // the map tells every place in turn: laid out once, after the last
      if (waiting) return;
      waiting = true;
      queueMicrotask(layLabels);
    },
  });
  Object.assign(window, { __vale: m });
  return m;
}

/** Keeps the map in the middle of what the panels leave. */
function fit() {
  const { x, w } = free();
  map.inset(innerWidth - x - w - x, 0);
}
function whole() {
  const { w, h: high } = free();
  // (room for the names below the southernmost places and at the sides)
  map.whole(w - 40, high - 70);
}

function show() {
  world = worldNow();
  const way = wayTo({ ...world, seen: [...PLACE_IDS] }, sel);
  map.show({ at, seen: world.seen, watch: hour, facts: world.facts, weather, way, bare: !clouds });
  tell(way);
  layLabels();
}

function pick(p: PlaceId) {
  sel = p;
  query.set('place', p);
  for (const [id, { pin, name }] of labels) for (const el of [pin, name]) el.setAttribute('aria-pressed', String(id === p));
  show();
}

// ---------------------------------------------------------------- the chosen place

const percent = (n: number) => `${Math.round(n * 100)} %`;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** What a fact a place or a road waits for means. */
function factWords(fact: string): string {
  const [what, name] = fact.split(':');
  if (what === 'won') return `“${questT(CHAPTERS.includes(name) ? name : `${REGION}.${name}`, 'title')}” is won`;
  return what === 'know' ? 'somebody has told of it' : what === 'built' ? `“${t(`vale.work.${name}`)}” is built` : fact;
}

/** A link to a board on the Environments page, in the dashboard. */
const boardLink = (id: string, label: string) => h('a', { class: 'btn btn-sm', href: `/dev/#/environments?quest=${encodeURIComponent(id)}`, target: '_top' }, label);

function tell(way: readonly PlaceId[]) {
  const p = PLACES[sel];
  const kind = kindOf(sel);
  const won = wonAt(world, sel);
  const board = p.story ?? WORLD_QUESTS.get(`${REGION}.${p.quest ?? sel}`)?.id;
  const order = board && !p.story ? Math.max(1, WORLD_QUESTS.get(board)!.order) : 0;
  const open = !p.needs || world.facts.includes(p.needs) || (p.secret && REGION === 'vale' && world.facts.includes('won:crown'));
  const trip = way.length ? tripOf(world, way) : null;
  const roads = TRACKS.filter((x) => x.a === sel || x.b === sel);
  const met = MEETING_IDS.filter((m) => MEETINGS[m].at === sel);
  const works = WORKS.filter((x) => x.at === sel);
  const part = (title: string, ...body: Array<Node | false | undefined>) => [h('h2', null, title), ...body.filter((x): x is Node => Boolean(x))];
  const line = (text: string) => h('p', null, text);

  info.replaceChildren(
    h('p', { class: 'kind' }, `${KIND_NAME[kind]}${p.story ? ` ${signOf(sel)} of ${CHAPTERS.length}` : ''} · ${sel} · x ${p.x}, y ${p.y}`),
    h('h1', null, nameOf(sel)),
    line(t(`place.${sel}.${won ? 'after' : 'text'}`)),
    ...(p.needs ? [line(`On the map once ${factWords(p.needs)}${p.secret && REGION === 'vale' ? ', or the beacon on the Crown burns' : ''}${open ? ': it is.' : ': not yet.'}`)] : []),
    ...(board ? part(kind === 'village' ? 'The village' : 'What waits there', line(`${questT(board, 'title')}${won ? ' (won)' : ''}`), p.again && line(`New foes after ${plural(p.again.days, 'day')}, ${plural(p.again.levels, 'level')} higher.`)) : []),
    ...(p.deed ? part('To do there', line(`${t(`vale.deed.${p.deed.id}`)}: ${p.deed.gives.join(' ')}`), line(`${p.deed.days ? `Every ${plural(p.deed.days, 'day')}` : 'Only once'}, ${plural(p.deed.watches, 'watch').replace('watchs', 'watches')}${p.deed.cost ? `, ${p.deed.cost} gold` : ''}`)) : []),
    ...(works.length ? part('To build', ...works.map((x) => line(`${t(`vale.work.${x.id}`)}: ${x.cost} gold, once ${factWords(x.needs)}`))) : []),
    ...(met.length ? part('On the first visit', ...met.map((m) => line(t(`meet.${m}`)))) : []),
    ...part(
      'Its roads',
      h(
        'table',
        null,
        ...roads.map((x) => {
          const to = x.a === sel ? x.b : x.a;
          const shut = x.needs && !world.facts.includes(x.needs);
          return h(
            'tr',
            null,
            h('td', null, h('button', { type: 'button', onclick: () => pick(to) }, nameOf(to)), h('br'), `${x.land}${x.path ? ', footpath' : ''}${x.open ? `, open at ${x.open.map((w) => HOURS[w].toLowerCase()).join(' and ')}` : ''}${shut ? `, shut until ${factWords(x.needs!)}` : ''}`),
            h('td', null, plural(x.watches, 'watch').replace('watchs', 'watches'), h('br'), `ambush ${percent(x.risk)}`),
          );
        }),
      ),
    ),
    ...(at === sel
      ? []
      : part(
          `From ${nameOf(at)}`,
          line(trip ? `${way.map(nameOf).join(' → ')}` : 'No open road at this point of the campaign.'),
          trip ? line(`${plural(trip.watches, 'watch').replace('watchs', 'watches')}, leaving at ${HOURS[hour].toLowerCase()} and there at ${HOURS[trip.arrival].toLowerCase()}. Ambush: ${percent(trip.risk)}.`) : undefined,
        )),
    h(
      'div',
      { class: 'acts' },
      h('button', { class: 'btn btn-sm', type: 'button', onclick: () => map.focus(sel) }, 'Centre'),
      at === sel ? null : h('button', { class: 'btn btn-sm', type: 'button', onclick: () => ((at = sel), query.set('at', at), show()) }, 'Put the company here'),
      board ? boardLink(p.story ? board : placeQuestId(board, order), 'See its board') : null,
    ),
  );
}

// ---------------------------------------------------------------- the controls

const ui = panel('World map');
const look = ui.section('View');
// (a land is a page of its own: its places, its facts and its map are other ones)
look.select('Land', REGION_IDS, REGION, (r) => {
  location.search = `?${new URLSearchParams({ region: r, hour: String(hour), weather })}`;
});
look.button('Whole map', whole);
look.switch('Clouds, as the company sees it', clouds, (on) => {
  clouds = on;
  query.set('clouds', on);
  show();
});
look.select('Hour', HOURS, HOURS[hour], (v) => {
  hour = HOURS.indexOf(v);
  query.set('hour', hour);
  show();
});
look.select('Weather', WEATHERS, weather, (v) => {
  weather = v;
  query.set('weather', v);
  show();
});
look.select('Names', ['en', 'fr'] as const, query.get('lang') === 'fr' ? 'fr' : 'en', (v) => {
  query.set('lang', v);
  void speak(v);
});
qualitySelect(look, quality, (q) => {
  quality = q;
  map.dispose();
  map = makeMap();
  fit();
  show();
  whole();
});
look.switch('Reduced motion', query.flag('rm'), (on) => {
  query.set('rm', on);
  map.setReducedMotion(on);
});
look.note('Drag to move, wheel to zoom, click a place.');

const story = ui.section('Point of the campaign');
const MOMENTS = ['Nothing won yet', ...CHAPTERS.map((id, i) => `${i + 1} · ${id} won`)];
const moment = story.select('Chapters', MOMENTS, MOMENTS[chapters], (v) => setStory(MOMENTS.indexOf(v), facts));
const factButtons = FACTS.map(([fact, label]) => ({
  fact,
  el: story.button(label, (on) => setStory(chapters, new Set(on ? [...facts, fact] : [...facts].filter((f) => f !== fact))), { toggle: true, on: facts.has(fact) }),
}));
const all = ui.section('All at once');
all.button('Nothing done', () => setStory(0, new Set()));
all.button('Everything done', () => setStory(CHAPTERS.length, new Set(FACTS.map(([f]) => f))));

function setStory(n: number, next: ReadonlySet<string>) {
  chapters = n;
  const held = [...next];
  facts.clear();
  held.forEach((f) => facts.add(f));
  moment.value = MOMENTS[n];
  for (const { fact, el } of factButtons) {
    el.classList.toggle('is-on', facts.has(fact));
    el.setAttribute('aria-pressed', String(facts.has(fact)));
  }
  query.set('won', n || null);
  query.set('facts', held.join(',') || null);
  show();
}

const goTo = (p: PlaceId) => {
  pick(p);
  map.focus(p);
};
const chapterList = ui.section('The campaign', { open: false });
const chapterButtons = CHAPTERS.map((id, i) => ({ p: placeOf(id), n: `${i + 1}. `, el: chapterList.button('', () => goTo(placeOf(id))) }));
const placeList = ui.section('Other places', { open: false });
const placeButtons = PLACE_IDS.filter((p) => !PLACES[p].story).map((p) => ({ p, n: '', el: placeList.button('', () => goTo(p)) }));

/** The game's own names and words, in a language. */
async function speak(lang: Lang) {
  await ensureLang(lang);
  setLang(lang);
  for (const { p, n, el } of [...chapterButtons, ...placeButtons]) el.textContent = n + nameOf(p);
  nameLabels();
  show();
}

let world = worldNow();
let map = makeMap();
fit();
pick(sel);
whole();
void speak(query.get('lang') === 'fr' ? 'fr' : 'en');

const refit = () => {
  map.resize();
  fit();
  layLabels();
};
addEventListener('resize', () => {
  refit();
  whole();
});
new MutationObserver(refit).observe(ui.el, { attributes: true, attributeFilter: ['class'] });

const say = readout();
let frames = 0;
let last = performance.now();
const loop = () => {
  frames++;
  const now = performance.now();
  if (now - last > 1000) {
    say(`${plural(PLACE_IDS.length, 'place')} · ${plural(TRACKS.length, 'road')} · ${quality} · ${Math.round((frames * 1000) / (now - last))} fps`);
    frames = 0;
    last = now;
  }
  requestAnimationFrame(loop);
};
loop();
