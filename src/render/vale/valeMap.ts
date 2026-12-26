// The map of Harrow Vale: a carved and painted land on the table, with its woods, houses and stones,
// cloud over what the company has not seen, and the company's own figures walking its roads. A canvas
// and a renderer of its own; the screen (ui/screens/Vale.tsx) lays names and panels over it.

import * as THREE from 'three';
import { PLACE_IDS, PLACES, type PlaceId } from '../../content/world/places';
import type { Weather } from '../../content/world/weather';
import { HERO_ORDER, type HeroClass } from '../../engine/types';
import { smooth01 } from '../../lib/math';
import { mergePlain } from '../geometry';
import { disposeMaterials, setAnisotropy, woodMaterial } from '../materials';
import { createHeroRig, loadFigures, releaseFigures } from '../models';
import { createGltfRig } from '../models/gltfRig';
import { FpsGovernor } from '../post';
import type { Quality, Rig } from '../types';
import { buildAll, onGround } from './build';
import { createClouds } from './clouds';
import { createFalling } from './falling';
import { landMaterial, soundings, waterMaterial } from './ground';
import { easeLight, skylight } from './hours';
import { lakeMesh, landMeshes, paintLand, riverMesh, roadLine, SHEET, surveyLand, toWorld, UNIT, type Pt } from './land';
import { createGoose, createLife, GOOSE } from './life';
import { woolTexture } from './puffs';
import { cutLand } from './woods';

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
  /** Somebody stands before the company (`who`: content/world/meetings.ts), and the view comes close. */
  met?: { who?: string; size?: number };
}

export interface ValeMap {
  show(v: ValeView): void;
  /** The company walks a road: all of it, or half way to where somebody waits. */
  walk(from: PlaceId, to: PlaceId, part: 'all' | 'half' | 'rest'): Promise<void>;
  /** Whoever was met takes it well, or does not. */
  greet(well: boolean): void;
  /** Brings a place to the middle of the free part of the view. */
  focus(p: PlaceId): void;
  /** Pixels of the view covered by panels, right and bottom (below 0: that much at the top). */
  inset(right: number, bottom: number): void;
  resize(): void;
  /** A dialog lies over the map: only what must change is drawn. */
  rest(on: boolean): void;
  setReducedMotion(v: boolean): void;
  dispose(): void;
}

export interface ValeMapOptions {
  quality: Quality;
  /** Draws fewer pixels, at last without shadows, where the frames come too slowly. */
  auto?: boolean;
  reducedMotion: boolean;
  onPick(p: PlaceId): void;
  /** Where a place's name goes on screen, at each change of the view. */
  onLabel(p: PlaceId, x: number, y: number): void;
}

/** The company are large pieces on a small world (its houses are 0.17: build.ts). */
const PIECE = 0.44;
const FOOT = -0.75;
/** How steeply the view looks down: over the land, and close to somebody met. */
const PITCH = { over: 0.92, close: 0.66 };
const DIST = { min: 4.5, start: 9.5, max: 17, maxTall: 26, met: 3.7 };
/** Tiles between the company's middle and whoever it met. */
const APART = 2.5;
const PACE = 7;
/** The seconds the light takes from one hour or weather to the next. */
const DAWN = 2;
/** The wool's picture, in pixels a tuft. */
const WOOL: Record<Quality, number> = { high: 192, medium: 128, low: 96 };

/** Pictures a second while the view is still and only water, smoke and leaves move. */
const CALM: Record<Quality, number> = { high: 60, medium: 40, low: 24 };

export function createValeMap(canvas: HTMLCanvasElement, o: ValeMapOptions): ValeMap {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = o.quality !== 'low';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // the shadows are drawn again only when something moved
  renderer.shadowMap.autoUpdate = false;
  setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(32, 1, 0.5, 60);
  const owned: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  let reduced = o.reducedMotion;

  // ---------------------------------------------------------------- the land on its table
  const land = surveyLand();
  const ground = (x: number, y: number, lift = 0) => onGround(land, x, y, lift);
  const light = skylight();
  const wool = own(woolTexture(WOOL[o.quality]));
  const clouds = createClouds(scene, land, wool, light, own);
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => {
    const it = new THREE.Mesh(own(g), m);
    it.castShadow = cast;
    it.receiveShadow = true;
    scene.add(it);
    return it;
  };
  const { top, edge } = landMeshes(land, FOOT);
  const skin = own(landMaterial(own(paintLand(land, o.quality === 'high' ? 2 : 1)), light, clouds.veil));
  for (const piece of cutLand(top, 4, 2)) mesh(piece, skin, true);
  mesh(edge, own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })));
  const depth = own(soundings(land));
  mesh(riverMesh(land), own(waterMaterial(light, depth, '#24535e', '#5d8a80', 0.9)));
  mesh(lakeMesh(land), own(waterMaterial(light, depth, '#173c46', '#4f7a70', 0)));
  const [W, H] = [SHEET.w * UNIT, SHEET.h * UNIT];
  const wood = woodMaterial('dark');
  const planks = mesh(new THREE.PlaneGeometry(80, 60).rotateX(-Math.PI / 2).translate(0, FOOT - 0.16, 0), wood);
  const uv = planks.geometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 14, uv.getY(i) * 12);
  const beam = (w: number, d: number, x: number, z: number) => new THREE.BoxGeometry(w, 0.34, d).translate(x, FOOT + 0.01, z);
  mesh(mergePlain([beam(W + 0.7, 0.35, 0, H / 2 + 0.17), beam(W + 0.7, 0.35, 0, -H / 2 - 0.17), beam(0.35, H, W / 2 + 0.17, 0), beam(0.35, H, -W / 2 - 0.17, 0)]), woodMaterial('red'), true);

  // ---------------------------------------------------------------- all that stands, lives and falls on it
  const tmp = new THREE.Object3D();
  const built = buildAll({ scene, land, quality: o.quality, light, wool, clouds, own });
  const life = createLife(scene, land, light, own);
  const falling = createFalling(scene, land, o.quality, light, clouds.veil, own);

  // ---------------------------------------------------------------- the way ahead, and the company
  const DOTS = 160;
  const dots = own(new THREE.InstancedMesh(own(new THREE.SphereGeometry(0.03, 8, 6).scale(1, 0.5, 1)), own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc862').multiplyScalar(1.3) })), DOTS));
  dots.count = 0;
  dots.frustumCulled = false;
  const ring = new THREE.Mesh(own(new THREE.TorusGeometry(0.42, 0.022, 6, 40).rotateX(Math.PI / 2)), dots.material);
  ring.visible = false;
  scene.add(dots, ring);
  const markWay = (from: PlaceId, way: readonly PlaceId[]) => {
    let n = 0;
    way.forEach((p, i) => {
      for (const [k, [x, y]] of roadLine(i ? way[i - 1] : from, p).entries()) {
        if (k % 4 || n >= DOTS) continue;
        tmp.position.copy(ground(x, y, 0.05));
        tmp.rotation.set(0, 0, 0);
        tmp.scale.setScalar(1);
        tmp.updateMatrix();
        dots.setMatrixAt(n++, tmp.matrix);
      }
    });
    dots.count = n;
    dots.instanceMatrix.needsUpdate = true;
    ring.visible = way.length > 0;
    if (way.length) ring.position.copy(ground(PLACES[way[way.length - 1]].x, PLACES[way[way.length - 1]].y, 0.05));
  };

  const pieces: Array<{ rig: Rig; dx: number; dy: number }> = [];
  const company = new THREE.Group();
  scene.add(company);
  const SPOTS: Pt[] = [[0, 0.75], [-0.95, -0.1], [0.95, -0.1], [0, -0.95]];
  let spot: Pt = [PLACES.alderwick.x, PLACES.alderwick.y];
  let heading = 0;
  const place = () => {
    for (const { rig, dx, dy } of pieces) {
      const [x, y] = [spot[0] + dx, spot[1] + dy];
      rig.root.position.copy(ground(x, y));
      rig.root.rotation.y = heading;
    }
  };
  let live = true;
  void loadFigures(HERO_ORDER)
    .then(() => {
      if (!live) return;
      HERO_ORDER.forEach((cls: HeroClass, i) => {
        const rig = createHeroRig(cls, { seed: i + 1, quality: o.quality, reducedMotion: reduced });
        rig.root.scale.setScalar(PIECE);
        company.add(rig.root);
        pieces.push({ rig, dx: SPOTS[i][0], dy: SPOTS[i][1] });
      });
      place();
      awake = 3;
    })
    // the map can do without its figures: the names over it still say where the company is
    .catch((e: unknown) => console.warn('vale map: no figures', e));

  // ---- whoever stands before it on the road
  let guest: { rig: Rig; at: Pt } | null = null;
  /** Whom the map was last told to show (its model may still be on its way). */
  let asked: string | null = null;
  const dismiss = () => {
    if (!guest) return;
    scene.remove(guest.rig.root);
    guest.rig.dispose();
    guest = null;
    renderer.shadowMap.needsUpdate = true;
  };
  const invite = (who: string | undefined, at: Pt, size = 1) => {
    if (asked === (who ?? '')) return;
    dismiss();
    asked = who ?? '';
    if (!who) return;
    void (who === GOOSE ? Promise.resolve() : loadFigures([who]))
      .then(() => {
        if (!live || asked !== who) return;
        const rig = who === GOOSE ? createGoose() : createGltfRig(who, { seed: 5, quality: o.quality, reducedMotion: reduced }, 'companion');
        rig.root.scale.setScalar(PIECE * size);
        rig.root.position.copy(ground(...at));
        rig.root.rotation.y = Math.atan2(spot[0] - at[0], spot[1] - at[1]);
        scene.add(rig.root);
        guest = { rig, at };
        awake = 4;
        renderer.shadowMap.needsUpdate = true;
      })
      .catch((e: unknown) => console.warn('vale map: nobody to show', e));
  };

  // ---------------------------------------------------------------- light
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  const sky = new THREE.HemisphereLight(0xffffff, 0x554433, 1);
  sun.castShadow = renderer.shadowMap.enabled;
  sun.shadow.mapSize.setScalar(o.quality === 'high' ? 2048 : 1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target, sky);
  scene.background = new THREE.Color();
  let watch = 1;
  let weather: Weather = 'clear';
  /** Below 0: not lit yet; above: the seconds it still changes. */
  let shade = -1;
  const from = new THREE.Vector3();
  const relight = (k: number) => {
    easeLight(light, sun, sky, scene.background as THREE.Color, from, watch, weather, k);
    built.windows.emissiveIntensity = 0.25 + light.uGlow.value * 2.4;
  };

  // ---------------------------------------------------------------- the view
  const eye = { x: 0, z: 0, d: DIST.start, y: 0.4, tilt: PITCH.over };
  const goal = { ...eye };
  /** How far off the view was before it came close to somebody. */
  let back = 0;
  let [vw, vh] = [1, 1];
  let [padR, padB] = [0, 0];
  let moved = true;
  let started = false;
  /** Seconds the map goes on drawing for something that just changed, though it is at rest. */
  let awake = 3;
  let resting = false;
  const clampGoal = () => {
    goal.d = Math.min(vw < vh ? DIST.maxTall : DIST.max, Math.max(back ? DIST.met : DIST.min, goal.d));
    goal.x = Math.min(W / 2 - 0.5, Math.max(-W / 2 + 0.5, goal.x));
    goal.z = Math.min(H / 2 + 0.4, Math.max(-H / 2 + 0.6, goal.z));
    // the view rises with the land, or a high place would not be where one looks
    goal.y = land.lie(goal.x / UNIT + SHEET.w / 2, goal.z / UNIT + SHEET.h / 2) + 0.12;
  };
  const setCamera = () => {
    cam.position.set(eye.x, eye.y + Math.sin(eye.tilt) * eye.d, eye.z + Math.cos(eye.tilt) * eye.d);
    cam.lookAt(eye.x, eye.y, eye.z);
    // the sun's shadows cover what is in view
    const half = Math.min(11, eye.d * 0.72 * Math.max(1, cam.aspect * 0.62));
    const s = sun.shadow.camera;
    [s.left, s.right, s.top, s.bottom, s.near, s.far] = [-half, half, half, -half, 0.5, 40];
    s.updateProjectionMatrix();
    sun.target.position.set(eye.x, 0, eye.z - eye.d * 0.08);
    sun.position.copy(from).multiplyScalar(1.7).add(sun.target.position);
    light.uEye.value.set(eye.x, eye.z - eye.d * 0.08, eye.d);
  };
  const v = new THREE.Vector3();
  const spots = Object.fromEntries(PLACE_IDS.map((p) => [p, ground(PLACES[p].x, PLACES[p].y, 0)])) as Record<PlaceId, THREE.Vector3>;
  const onScreen = (p: PlaceId): Pt => {
    v.copy(spots[p]).project(cam);
    return [((v.x + 1) / 2) * vw, ((1 - v.y) / 2) * vh];
  };
  let seen: readonly PlaceId[] = [];
  let staged: string | null = null;
  /** Whether the vale lies open, as seen from the Crown's fire. */
  let fromCrown = false;
  const label = () => seen.forEach((p) => o.onLabel(p, ...onScreen(p)));
  const governor = o.auto ? new FpsGovernor(o.quality) : null;
  const resize = () => {
    const sharp = governor?.quality ?? o.quality;
    vw = Math.max(1, canvas.clientWidth);
    vh = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(Math.min(sharp === 'high' ? 2 : sharp === 'medium' ? 1.5 : 1, window.devicePixelRatio || 1));
    renderer.setSize(vw, vh, false);
    cam.aspect = vw / vh;
    // the middle of the view is the middle of what the panels leave free
    cam.setViewOffset(vw, vh, padR / 2, padB / 2, vw, vh);
    cam.updateProjectionMatrix();
    moved = true;
  };

  const touches = new Map<number, Pt>();
  let travelled = 0;
  let spread = 0;
  const scale = () => (2 * Math.tan((cam.fov * Math.PI) / 360) * eye.d) / vh;
  const local = (e: PointerEvent | WheelEvent): Pt => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const down = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, local(e));
    if (touches.size === 1) travelled = 0;
    spread = 0;
  };
  const move = (e: PointerEvent) => {
    const was = touches.get(e.pointerId);
    if (!was) return;
    const now = local(e);
    touches.set(e.pointerId, now);
    const share = touches.size;
    const [dx, dy] = [(now[0] - was[0]) / share, (now[1] - was[1]) / share];
    travelled += Math.hypot(dx, dy);
    goal.x -= dx * scale();
    goal.z -= (dy * scale()) / Math.sin(eye.tilt);
    if (share === 2) {
      const [a, b] = [...touches.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (spread) goal.d *= spread / d;
      spread = d;
      travelled = 99;
    }
    clampGoal();
  };
  const up = (e: PointerEvent) => {
    if (!touches.delete(e.pointerId) || e.type === 'pointercancel' || touches.size || travelled > 8) return;
    const [x, y] = local(e);
    const near = seen.map((p) => ({ p, d: Math.hypot(onScreen(p)[0] - x, onScreen(p)[1] - y) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 56) o.onPick(near.p);
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    goal.d *= Math.exp(e.deltaY * 0.0012);
    clampGoal();
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });

  // ---------------------------------------------------------------- walking, and the frame loop
  let step: { line: Pt[]; t: number; end: number; done(): void } | null = null;
  const stride = (dt: number) => {
    if (!step) return;
    const n = step.line.length - 1;
    step.t = Math.min(step.end, step.t + (dt * PACE * 3) / n);
    const f = step.t * n;
    const i = Math.min(n - 1, Math.floor(f));
    const [a, b] = [step.line[i], step.line[i + 1]];
    spot = [a[0] + (b[0] - a[0]) * (f - i), a[1] + (b[1] - a[1]) * (f - i)];
    const turn = Math.atan2(b[0] - a[0], b[1] - a[1]);
    heading += Math.atan2(Math.sin(turn - heading), Math.cos(turn - heading)) * Math.min(1, dt * 9);
    place();
    [goal.x, goal.z] = toWorld(...spot);
    clampGoal();
    if (step.t < step.end) return;
    pieces.forEach((p) => p.rig.setMoving(false));
    const { done } = step;
    step = null;
    done();
  };
  const AXES = ['x', 'z', 'd', 'y', 'tilt'] as const;
  let last = 0;
  let tick = 0;
  let shown = 0;
  let frame = 0;
  let lived = false;
  const loop = (now: number) => {
    if (!live) return;
    frame = requestAnimationFrame(loop);
    const beat = (now - tick) / 1000;
    if (tick && governor?.sample(beat)) {
      sun.castShadow = renderer.shadowMap.enabled && governor.quality !== 'low';
      resize();
    }
    tick = now;
    const busy = moved || step !== null || shade !== 0 || touches.size > 0 || AXES.some((a) => Math.abs(goal[a] - eye[a]) >= 0.0005) || clouds.lifting();
    if (!busy) {
      awake -= beat;
      if (awake < 0 && (resting || reduced)) return void (last = now);
      if (now - last < 1000 / CALM[governor?.quality ?? o.quality] - 4) return;
    }
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    stride(dt);
    const k = reduced ? 1 : 1 - Math.exp(-dt * 7);
    for (const a of AXES) {
      const d = goal[a] - eye[a];
      if (Math.abs(d) < 0.0005) continue;
      eye[a] += d * k;
      moved = true;
    }
    const changing = shade !== 0;
    if (changing) {
      // by time, not by frame, and the last of it at once: the light ends where the hour and the weather want it
      shade = reduced ? 0 : Math.max(0, shade - dt);
      relight(shade ? 1 - Math.exp(-dt * 3) : 1);
    }
    if (moved || changing) {
      setCamera();
      // (the sun's own view is made when the shadows are drawn: here it is wanted before)
      sun.updateMatrixWorld();
      sun.target.updateMatrixWorld();
      sun.shadow.updateMatrices(sun);
      built.look(cam, sun.shadow.camera);
    }
    if (moved || changing || step || pieces.length !== shown) renderer.shadowMap.needsUpdate = true;
    shown = pieces.length;
    clouds.update(dt, reduced);
    if (!reduced) light.uTime.value += dt;
    if (!reduced || !lived) life.update(light.uTime.value);
    lived = true;
    falling.update(!reduced);
    if (ring.visible) ring.scale.setScalar(reduced ? 1 : 1 + smooth01(0.5 + Math.sin(now / 420) / 2) * 0.12);
    for (const p of pieces) p.rig.update(dt, now / 1000);
    guest?.rig.update(dt, now / 1000);
    renderer.render(scene, cam);
    if (moved) label();
    moved = false;
  };
  resize();
  frame = requestAnimationFrame(loop);

  const focus = (p: PlaceId) => {
    [goal.x, goal.z] = toWorld(PLACES[p].x, PLACES[p].y);
    clampGoal();
  };


  return {
    show(s) {
      const wide = s.facts.includes('won:crown');
      if (s.seen !== seen || wide !== fromCrown) {
        [seen, fromCrown] = [s.seen, wide];
        clouds.uncover(seen, wide);
        built.cull();
        life.settle(seen);
        lived = false;
        moved = true;
      }
      const sky = s.weather ?? 'clear';
      if (s.watch !== watch || sky !== weather || shade < 0) {
        [watch, weather] = [s.watch, sky];
        shade = started ? DAWN : -1;
      }
      const stage = s.facts.join();
      if (stage !== staged) {
        staged = stage;
        built.stage(s.facts);
        life.after(s.facts);
        moved = true;
      }
      markWay(s.at, s.way);
      awake = 2;
      if (!step) {
        const road = s.barred && roadLine(s.at, s.barred);
        const n = road ? Math.floor(road.length / 2) : 0;
        spot = road ? road[n] : [PLACES[s.at].x, PLACES[s.at].y];
        // the stranger: further along the road, or a little aside where the place itself is
        if (s.met) {
          const apart = APART + ((s.met.size ?? 1) - 1) * 1.2;
          const [ax, ay] = road ? road[Math.min(road.length - 1, n + Math.round(apart * 3))] : [spot[0] + apart * 0.8, spot[1] - apart * 0.6];
          // (aside of a road that runs up or down the view, or one would hide the other)
          const aside = Math.max(0, 1.7 - Math.abs(ax - spot[0])) * (ax < spot[0] ? -1 : 1);
          const ahead: Pt = [ax + aside, ay];
          heading = Math.atan2(ahead[0] - spot[0], ahead[1] - spot[1]);
          invite(s.met.who, ahead, s.met.size);
          if (started && !back) back = goal.d;
          // (both must fit in a narrow view)
          goal.d = DIST.met * (vw < vh ? 1.75 : 1);
          goal.tilt = PITCH.close;
          [goal.x, goal.z] = toWorld((spot[0] + ahead[0]) / 2, (spot[1] + ahead[1]) / 2);
          clampGoal();
          // (at the height of their heads rather than their feet)
          goal.y += 0.12 + ((s.met.size ?? 1) - 1) * 0.35;
        }
        place();
      }
      if (!s.met) {
        invite(undefined, spot);
        if (back) [goal.d, back] = [back, 0];
        goal.tilt = PITCH.over;
      }
      if (!started) {
        started = true;
        // a tall, narrow view stands further back, so the next places on the road show at its sides
        const far = vw < vh ? 21 : DIST.start;
        if (s.met) back = far;
        else {
          [goal.x, goal.z] = toWorld(...spot);
          goal.d = far;
          clampGoal();
        }
        Object.assign(eye, goal);
        moved = true;
      }
    },
    greet(well) {
      awake = 4;
      guest?.rig.play(well ? 'cheer' : 'attack');
    },
    walk(a, b, part) {
      const line = roadLine(a, b);
      if (reduced) {
        // no journey to watch: there at once
        spot = line[part === 'half' ? Math.floor(line.length / 2) : line.length - 1];
        place();
        [goal.x, goal.z] = toWorld(...spot);
        clampGoal();
        return Promise.resolve();
      }
      return new Promise((done) => {
        pieces.forEach((p) => p.rig.setMoving(true));
        step = { line, t: part === 'rest' ? 0.5 : 0, end: part === 'half' ? 0.5 : 1, done };
      });
    },
    focus,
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
      if (r && step) step.t = step.end;
      [...pieces, ...(guest ? [guest] : [])].forEach((p) => p.rig.setReducedMotion(r));
    },
    dispose() {
      live = false;
      cancelAnimationFrame(frame);
      step?.done();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
      dismiss();
      pieces.forEach((p) => p.rig.dispose());
      owned.forEach((x) => x.dispose());
      releaseFigures();
      disposeMaterials();
      renderer.dispose();
      if (!canvas.isConnected) renderer.forceContextLoss();
    },
  };
}
