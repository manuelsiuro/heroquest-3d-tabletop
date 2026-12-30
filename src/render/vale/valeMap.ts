// The map of a land: carved and painted on the table (its recipe: lands/), with its woods, houses and stones,
// cloud over what the company has not seen, and the company's own figures walking its roads. A canvas
// and a renderer of its own; the screen (ui/screens/Vale.tsx) lays names and panels over it.

import * as THREE from 'three';
import type { PlaceId } from '../../content/world/places';
import type { RegionId } from '../../content/world/region';
import type { Weather } from '../../content/world/weather';
import { disposeMaterials, setAnisotropy } from '../materials';
import { releaseFigures } from '../models';
import { FpsGovernor } from '../post';
import type { Quality } from '../types';
import { buildAll } from './build';
import { createClouds } from './clouds';
import { createCompany } from './company';
import { createFalling } from './falling';
import { skylight } from './hours';
import { surveyLand, type Land, type Pt } from './land';
import { LANDS } from './lands';
import { createLife } from './life';
import { woolTexture } from './puffs';
import { afloat, type Own } from './stage';
import { createSun } from './sun';
import { layTable } from './table';
import { createView } from './view';
import { createWay } from './way';

/** What the map shows. */
export interface ValeView {
  at: PlaceId;
  seen: readonly PlaceId[];
  /** 0 morning … 3 night. */
  watch: number;
  /** What the company has done and learnt (engine/vale.ts `World.facts`): places change with it. */
  facts: readonly string[];
  /** The day's weather (content/world/weather.ts); clear when left out. */
  weather?: Weather;
  /** The way to the chosen place, as the places it goes through. */
  way: readonly PlaceId[];
  /** Stopped half way to this place: somebody bars the road. */
  barred?: PlaceId;
  /** No cloud anywhere (the dev map). */
  bare?: boolean;
  /** Somebody stands before the company (`who`: content/world/meetings.ts), and the view comes close. */
  met?: { who?: string; size?: number };
}

export interface ValeMap {
  show(v: ValeView): void;
  /** The company walks a road: all of it, or half way to where somebody waits. */
  walk(from: PlaceId, to: PlaceId, part: 'all' | 'half' | 'rest'): Promise<void>;
  /** Whoever was met takes it well, or does not. */
  greet(well: boolean): void;
  /** Brings a place to the middle of the free part of the view (`far`: seen from this far off). */
  focus(p: PlaceId, far?: number): void;
  /** All of the land at once, in this many pixels (with `survey`). */
  whole(w: number, h: number): void;
  /** Pixels of the view covered by panels, right and bottom (below 0: that much at the top). */
  inset(right: number, bottom: number): void;
  resize(): void;
  /** A dialog lies over the map: only what must change is drawn. */
  rest(on: boolean): void;
  setReducedMotion(v: boolean): void;
  dispose(): void;
}

export interface ValeMapOptions {
  /** The land it shows (Harrow Vale when left out). A map keeps to its land: another land is another map. */
  region?: RegionId;
  quality: Quality;
  /** Draws fewer pixels, at last without shadows, where the frames come too slowly. */
  auto?: boolean;
  reducedMotion: boolean;
  /** The view may stand far enough off to hold all of the land (the dev map). */
  survey?: boolean;
  onPick(p: PlaceId): void;
  /** Where a place's name goes on screen, at each change of the view. */
  onLabel(p: PlaceId, x: number, y: number): void;
}

/** Tiles between the company's middle and whoever it met. */
const APART = 2.5;
/** The wool's picture, in pixels a tuft. */
const WOOL: Record<Quality, number> = { high: 192, medium: 128, low: 96 };

/** Pictures a second while the view is still and only water, smoke and leaves move. */
const CALM: Record<Quality, number> = { high: 60, medium: 40, low: 24 };

/** Where the company stands, half way along the road if it is barred, and whoever it met there. */
function meetingPoint(land: Land, s: ValeView): { spot: Pt; ahead?: Pt } {
  const road = s.barred && land.roadLine(s.at, s.barred);
  const n = road ? Math.floor(road.length / 2) : 0;
  const spot: Pt = road ? road[n] : [land.recipe.places[s.at].x, land.recipe.places[s.at].y];
  if (!s.met) return { spot };
  // the stranger: further along the road, or a little aside where the place itself is
  const apart = APART + ((s.met.size ?? 1) - 1) * 1.2;
  const [ax, ay] = road ? road[Math.min(road.length - 1, n + Math.round(apart * 3))] : [spot[0] + apart * 0.8, spot[1] - apart * 0.6];
  // (aside of a road that runs up or down the view, or one would hide the other)
  const aside = Math.max(0, 1.7 - Math.abs(ax - spot[0])) * (ax < spot[0] ? -1 : 1);
  return { spot, ahead: [ax + aside, ay] };
}

function createRenderer(canvas: HTMLCanvasElement, quality: Quality): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = quality !== 'low';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // the shadows are drawn again only when something moved
  renderer.shadowMap.autoUpdate = false;
  setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  return renderer;
}

export function createValeMap(canvas: HTMLCanvasElement, o: ValeMapOptions): ValeMap {
  const renderer = createRenderer(canvas, o.quality);
  const scene = new THREE.Scene();
  const owned: Array<{ dispose(): void }> = [];
  const own: Own = (x) => {
    owned.push(x);
    return x;
  };
  let reduced = o.reducedMotion;
  let seen: readonly PlaceId[] = [];
  /** The same as it was told, with the places of other lands. */
  let asked: readonly PlaceId[] = [];
  /** Seconds the map goes on drawing for something that just changed, though it is at rest. */
  let awake = 3;

  const recipe = LANDS[o.region ?? 'vale'];
  const land = surveyLand(recipe);
  const { places } = recipe;
  const spots = Object.fromEntries(Object.entries(places).map(([p, { x, y }]) => [p, afloat(land, x, y)])) as Record<PlaceId, THREE.Vector3>;
  const view = createView(canvas, land, (x, y) => {
    const near = seen
      .map((p) => {
        const [px, py] = view.onScreen(spots[p]);
        return { p, d: Math.hypot(px - x, py - y) };
      })
      .sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 56) o.onPick(near.p);
  }, o.survey);

  // (seen only on this land's own map)
  const here = (list: readonly PlaceId[]) => list.filter((p) => p in places);

  // ---- the land on its table, and all that stands, lives and falls on it
  const light = skylight();
  const wool = own(woolTexture(WOOL[o.quality]));
  const clouds = createClouds(scene, land, wool, light, own);
  const { sea } = layTable(scene, land, o.quality, light, clouds.veil, own);
  const built = buildAll({ scene, land, quality: o.quality, light, wool, clouds, own });
  const life = createLife(scene, land, light, own);
  const falling = createFalling(scene, land, o.quality, light, clouds.veil, own);
  const way = createWay(scene, land, own);
  const company = createCompany(scene, land, {
    quality: o.quality,
    reducedMotion: reduced,
    onArrive: (seconds) => (awake = seconds),
    onShadows: () => (renderer.shadowMap.needsUpdate = true),
  });
  const sun = createSun(scene, recipe, light, o.quality, renderer.shadowMap.enabled);

  // ---- the canvas's size
  let [padR, padB] = [0, 0];
  const governor = o.auto ? new FpsGovernor(o.quality) : null;
  const resize = () => {
    const sharp = governor?.quality ?? o.quality;
    const [w, h] = [Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight)];
    renderer.setPixelRatio(Math.min(sharp === 'high' ? 2 : sharp === 'medium' ? 1.5 : 1, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    view.fit(w, h, padR, padB);
  };

  // ---- the frame loop
  let resting = false;
  let last = 0;
  let tick = 0;
  let shown = 0;
  let frame = 0;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const beat = (now - tick) / 1000;
    if (tick && governor?.sample(beat)) {
      sun.light.castShadow = renderer.shadowMap.enabled && governor.quality !== 'low';
      resize();
    }
    tick = now;
    const busy = view.moved || company.walking || sun.changing || view.busy() || clouds.lifting();
    if (!busy) {
      awake -= beat;
      if (awake < 0 && (resting || reduced)) return void (last = now);
      if (now - last < 1000 / CALM[governor?.quality ?? o.quality] - 4) return;
    }
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (company.walking) {
      company.stride(dt);
      view.follow(company.at);
    }
    view.ease(reduced ? 1 : 1 - Math.exp(-dt * 7));
    const turned = view.moved || sun.changing;
    if (sun.changing) {
      sun.ease(dt, reduced);
      if (built.windows) built.windows.emissiveIntensity = 0.25 + light.uGlow.value * 2.4;
      if (recipe.sea) {
        land.tide.level = light.uSea.value;
        built.float(light.uSea.value);
        company.settle();
      }
    }
    if (turned) {
      view.aim();
      sun.aim(view.eye, view.cam.aspect);
      built.look(view.cam, sun.light.shadow.camera);
    }
    if (turned || company.walking || company.size !== shown) renderer.shadowMap.needsUpdate = true;
    shown = company.size;
    clouds.update(dt, reduced);
    if (!reduced) light.uTime.value += dt;
    // (carts and herds keep still too, but for a new hour, a new tale or land just seen)
    if (!reduced || turned) life.update(light.uTime.value);
    falling.update(!reduced);
    way.update(now, reduced);
    company.update(dt, now / 1000);
    renderer.render(scene, view.cam);
    if (view.moved) seen.forEach((p) => o.onLabel(p, ...view.onScreen(spots[p])));
    view.moved = false;
  };
  resize();
  frame = requestAnimationFrame(loop);

  let staged: string | null = null;
  /** Whether the land lies open, as seen by its beacon. */
  let beacon = false;
  let bare = false;
  return {
    show(s) {
      const wide = recipe.beacon !== undefined && s.facts.includes(recipe.beacon.fact);
      if (s.seen !== asked || wide !== beacon || Boolean(s.bare) !== bare) {
        [asked, seen, beacon, bare] = [s.seen, here(s.seen), wide, Boolean(s.bare)];
        clouds.uncover(seen, wide, bare);
        built.cull();
        life.settle(seen);
        view.moved = true;
      }
      sun.set(s.watch, s.weather ?? 'clear', !view.opened);
      const stage = s.facts.join();
      if (stage !== staged) {
        staged = stage;
        light.uMood.value.set(...(recipe.mood?.(s.facts) ?? [0, 0]));
        built.stage(s.facts);
        sea.stage?.(s.facts);
        life.after(s.facts);
        view.moved = true;
      }
      way.mark(s.at, s.way);
      awake = 2;
      if (!company.walking) {
        const { spot, ahead } = meetingPoint(land, s);
        company.stand(spot, ahead);
        if (s.met && ahead) {
          company.meet(s.met.who, ahead, s.met.size);
          view.approach([(spot[0] + ahead[0]) / 2, (spot[1] + ahead[1]) / 2], s.met.size ?? 1);
        }
      }
      if (!s.met) {
        company.meet(undefined, company.at);
        view.withdraw();
      }
      if (!view.opened) view.open(company.at, Boolean(s.met));
    },
    greet(well) {
      awake = 4;
      company.greet(well);
    },
    walk(a, b, part) {
      const there = company.walk(land.roadLine(a, b), part);
      if (reduced) view.follow(company.at);
      return there;
    },
    focus: (p, far) => view.follow([places[p].x, places[p].y], far),
    whole: (w, h) => view.whole(w, h),
    inset(right, bottom) {
      if (right === padR && bottom === padB) return;
      [padR, padB] = [right, bottom];
      resize();
    },
    resize,
    rest(on) {
      resting = on;
      if (!on) awake = 1;
    },
    setReducedMotion(r) {
      awake = 1;
      reduced = r;
      company.setReducedMotion(r);
    },
    dispose() {
      cancelAnimationFrame(frame);
      view.dispose();
      company.dispose();
      owned.forEach((x) => x.dispose());
      releaseFigures();
      disposeMaterials();
      renderer.dispose();
      if (!canvas.isConnected) renderer.forceContextLoss();
    },
  };
}
