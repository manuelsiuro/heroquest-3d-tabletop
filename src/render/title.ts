// The 3D scene behind the menus. The title looks over the gulf at dead Varnhold (titleVista.ts);
// the company and the war table stand in a hall (titleHall.ts), made the first time it is asked for, the company
// of another land out in its own country (titleLands.ts).
// Going from one to the other the picture goes dark for a moment; between the stages of the hall the
// camera glides. No text is drawn here: the logo and menu are HTML on top. What matters in the title's
// view sits centre and right, so the left ~40% stays calm for the menu.

import * as THREE from 'three';
import { buildCompany } from './menuCompany';
import { INITIAL_MENU_STATE, MenuStage, MenuState, QuestMark, Stage } from './menuStages';
import { buildMap } from './menuTable';
import type { HeroClass } from '../engine/types';
import type { Quality, RigAnim } from './types';
import { byTier } from './fx/tiers';
import { createPost, type PostProfile } from './post';
import { TitleCamera } from './titleCamera';
import { createFires } from './titleFires';
import { addHall } from './titleHall';
import { addLand, landFog, type FarLand } from './titleLands';
import type { TitleKit } from './titleKit';
import { addVista } from './titleVista';

/** Bloom, and on high the grade, with their own pixel-ratio caps. */
const POST: PostProfile = {
  dpr: { low: 1, medium: 1.5, high: 2 },
  pipeline: {
    low: null,
    medium: { bloom: { strength: 0.4, radius: 0.55, threshold: 0.86 }, aa: 'fxaa' },
    high: { bloom: { strength: 0.45, radius: 0.55, threshold: 0.86 }, grade: { grain: 0.02 }, aa: 'smaa' },
  },
};

export { INITIAL_MENU_STATE };
export type { MenuStage, MenuState, QuestMark };

export interface TitleSceneOptions {
  reducedMotion: boolean;
  quality: Quality;
}

export interface TitleScene {
  dispose(): void;
  resize(): void;
  setReducedMotion(v: boolean): void;
  apply(state: MenuState): void;
  play(cls: HeroClass, anim: RigAnim): void;
}

const STILL_TIME = 9; // shader time used for the reduced-motion still
/** How long the picture takes to go dark, and as long to come back, in seconds. */
const FADE = 0.22;
const HALL_FOG = new THREE.FogExp2('#08070a', 0.022);

/** Where a stage stands: over the gulf, in the hall, or out in a land. Between two of them the picture goes dark. */
type Place = 'gate' | 'hall' | FarLand;
const placeOf = ({ stage, land }: Pick<MenuState, 'stage' | 'land'>): Place => (stage === 'gate' ? 'gate' : stage === 'company' && land !== 'vale' ? land : 'hall');

export function createTitleScene(canvas: HTMLCanvasElement, opts: TitleSceneOptions): TitleScene {
  const q = opts.quality;
  const lo = q === 'low';

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: lo, powerPreference: lo ? 'low-power' : 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor('#060508', 1);
  renderer.shadowMap.enabled = !lo;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 420);

  const owned: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  const tex = (c: HTMLCanvasElement, srgb = true) => {
    const t = own(new THREE.CanvasTexture(c));
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };

  const timeU = { value: 0 };
  const scaleU = { value: 400 }; // point size scale, set with the view

  /** What a part of the scene is built with; it all goes in `into`. */
  const kitFor = (into: THREE.Object3D): TitleKit => ({ scene: into, own, tex, timeU, q, segs: byTier(q, { low: 12, medium: 20, high: 28 }) });

  let reduced = opts.reducedMotion;
  const vista = new THREE.Group();
  scene.add(vista);
  const vistaKit = kitFor(vista);
  const ledge = addVista(vistaKit, createFires(vistaKit), scaleU, reduced);

  const buildHall = () => {
    const root = new THREE.Group();
    scene.add(root);
    const walls = new THREE.Group();
    root.add(walls);
    const kit = kitFor(root);
    addHall(kitFor(walls), scaleU);
    const ctx = { scene: root, quality: q, reducedMotion: reduced, own, addFlame: createFires(kit).addFlame };
    const company = buildCompany(ctx);
    const stages: Record<Exclude<MenuStage, 'gate'>, Stage> = { company, map: buildMap(ctx) };
    return { root, walls, company, stages, lands: new Map<FarLand, THREE.Group>() };
  };
  let hall: ReturnType<typeof buildHall> | null = null;
  const eachStage = (f: (s: Stage) => void) => hall && Object.values(hall.stages).forEach(f);

  const post = createPost(renderer, scene, camera, q, POST);

  let state: MenuState = INITIAL_MENU_STATE;
  /** The stage on show, and the place it is in: while the picture goes dark, still the one before. */
  let shown: MenuStage = 'gate';
  let place: Place = 'gate';
  const view = new TitleCamera(camera, () => (shown === 'gate' || !hall ? null : hall.stages[shown].shot(state)));
  const showNow = ({ stage, land }: MenuState) => {
    const to = placeOf({ stage, land });
    const cut = to !== place;
    shown = stage;
    if (!cut) return;
    place = to;
    if (stage !== 'gate' && !hall) {
      hall = buildHall();
      eachStage((s) => s.apply?.(state, INITIAL_MENU_STATE));
    }
    vista.visible = stage === 'gate';
    if (hall) hall.root.visible = stage !== 'gate';
    const out = to === 'gate' || to === 'hall' ? null : to;
    if (hall) {
      if (out && !hall.lands.has(out)) {
        const set = new THREE.Group();
        hall.root.add(set);
        addLand(kitFor(set), out);
        hall.lands.set(out, set);
      }
      hall.lands.forEach((set, id) => (set.visible = id === out));
      hall.walls.visible = !out;
      hall.company.setIndoors(!out);
    }
    scene.fog = stage === 'gate' ? null : out ? landFog(out) : HALL_FOG;
    view.cut();
  };
  /** 1: the picture is dark. */
  let dark = 0;
  const fade = (dt: number) => {
    const cut = placeOf(state) !== place;
    dark = THREE.MathUtils.clamp(dark + ((cut ? 1 : -1) * dt) / FADE, 0, 1);
    if (cut && dark === 1) showNow(state);
    canvas.style.opacity = String(1 - dark);
  };

  // ------------------------------------------------------------ loop
  let raf = 0;
  let disposed = false;
  const t0 = performance.now();

  /** Draws the scene at time `t`, `dt` after the last frame; `camT`: the camera's own time. */
  const draw = (t: number, dt: number, camT: number, still: boolean) => {
    timeU.value = t;
    view.place(camT, dt, still);
    scaleU.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    if (shown === 'gate') ledge.update(dt, t);
    else eachStage((s) => s.update(dt, t));
    post.render(0);
  };
  const renderStill = () => {
    showNow(state);
    canvas.style.opacity = '1';
    draw(STILL_TIME, 0, 0, true);
  };

  let last = performance.now();
  const frame = () => {
    raf = 0;
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const t = (now - t0) / 1000;
    fade(dt);
    draw(t, dt, t, false);
    if (!reduced) raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    if (disposed) return;
    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);
    post.setSize(w, h);
    view.resize(w, h);
    if (reduced) renderStill();
  };

  resize();
  if (reduced) renderStill();
  else raf = requestAnimationFrame(frame);

  return {
    resize,
    apply(next: MenuState) {
      if (disposed) return;
      const prev = state;
      state = next;
      view.setShift(next.shift);
      eachStage((s) => s.apply?.(next, prev));
      if (placeOf(next) === place) shown = next.stage;
      if (reduced) renderStill();
    },
    play(cls: HeroClass, anim: RigAnim) {
      if (!disposed && !reduced) hall?.company.play(cls, anim);
    },
    setReducedMotion(v: boolean) {
      if (disposed || v === reduced) return;
      reduced = v;
      ledge.setReducedMotion(v);
      eachStage((s) => s.setReducedMotion?.(v));
      if (v) {
        cancelAnimationFrame(raf);
        raf = 0;
        renderStill();
      } else if (!raf) raf = requestAnimationFrame(frame);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      raf = 0;
      ledge.dispose();
      eachStage((s) => s.dispose?.());
      // geometries are all ours; materials only the ones we created (shared library materials stay)
      const geos = new Set<THREE.BufferGeometry>();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.InstancedMesh) geos.add(o.geometry);
        if (o instanceof THREE.Light) o.dispose();
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      geos.forEach((g) => g.dispose());
      owned.forEach((x) => x.dispose());
      post.dispose();
      scene.clear();
      // leave the context clean in case a new renderer reuses this canvas
      const gl = renderer.getContext();
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      renderer.dispose();
      // only once the canvas has left the page; a canvas that stays is reused
      if (!canvas.isConnected) renderer.forceContextLoss();
    },
  };
}
