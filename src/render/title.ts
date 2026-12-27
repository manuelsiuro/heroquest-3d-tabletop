// Animated title-screen backdrop: the Sealed Gate of Varnhold. A colossal
// ruined vault gate with ember runes, two stone kings, braziers,
// broken pillars, a stair descending into the dark and, far below, the ash
// throne in a sullen ember glow. God-rays fall from cracks above; embers and
// ash drift; low fog crawls over the flagstones. No text is drawn here: the
// logo and menu are HTML on top. The brightest elements sit centre/right so
// the left ~40% stays calm for the menu.

import * as THREE from 'three';
import { floorMaterial, metalMaterial, stoneMaterial, wallMaterial } from './materials';
import { buildCompany } from './menuCompany';
import { INITIAL_MENU_STATE, MenuStage, MenuState, QuestMark, Stage } from './menuStages';
import { buildMap } from './menuTable';
import type { HeroClass } from '../engine/types';
import type { Quality, RigAnim } from './types';
import { byTier } from './fx/tiers';
import { createPost, type PostProfile } from './post';
import { addAtmosphere } from './titleAtmosphere';
import { TitleCamera } from './titleCamera';
import { addFires } from './titleFires';
import { addGate } from './titleGate';
import { addKings, addRubble, addRuins } from './titleKings';
import type { TitleKit, TitleStone } from './titleKit';
import { addGlows, addLights } from './titleLights';
import { TitleRunes } from './titleRunes';

/** Bloom only (no grade or antialiasing pass), with its own pixel-ratio caps. */
const POST: PostProfile = {
  dpr: { low: 1, medium: 1.5, high: 2 },
  pipeline: {
    low: null,
    medium: { bloom: { strength: 0.48, radius: 0.5, threshold: 0.88 } },
    high: { bloom: { strength: 0.55, radius: 0.5, threshold: 0.88 }, aa: 'smaa' },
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

function titleStone(own: TitleKit['own']): TitleStone {
  const arch = stoneMaterial('#7d766a');
  // a smoother, worn finish for the kings: a clone of the shared stone (textures stay shared)
  const statue = own(stoneMaterial('#6f6a61').clone());
  statue.normalScale.set(0.35, 0.35);
  statue.roughness = 0.82;
  return { arch, statue, dark: stoneMaterial('#3a3532'), throne: stoneMaterial('#2c2826'), wall: wallMaterial(), floor: floorMaterial('crypt'), iron: metalMaterial('blackiron') };
}

export function createTitleScene(canvas: HTMLCanvasElement, opts: TitleSceneOptions): TitleScene {
  const q = opts.quality;
  const hi = q === 'high';
  const lo = q === 'low';

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !hi, powerPreference: lo ? 'low-power' : 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor('#060508', 1);
  renderer.shadowMap.enabled = !lo;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#08070a', 0.022);
  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 140);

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
  const scaleU = { value: 400 }; // point size scale, set on resize

  const kit: TitleKit = { scene, own, tex, timeU, q, segs: byTier(q, { low: 12, medium: 20, high: 28 }) };
  const stone = titleStone(own);
  const runes = new TitleRunes();
  addGate(kit, stone, runes);
  addKings(kit, stone, runes);
  addRuins(kit, stone);
  addRubble(kit, stone);
  const fires = addFires(kit, stone);
  const throneLight = addLights(kit);
  addGlows(kit, fires.glowTex);

  // the menu stages: company and war table
  const stageCtx = { scene, quality: q, reducedMotion: opts.reducedMotion, own, addFlame: fires.addFlame };
  const company = buildCompany(stageCtx);
  /** The stages beside the gate (the gate's own shot is the camera's). */
  const stages: Record<Exclude<MenuStage, 'gate'>, Stage> = { company, map: buildMap(stageCtx) };
  const eachStage = (f: (s: Stage) => void) => Object.values(stages).forEach(f);

  scene.add(runes.mesh(kit));
  addAtmosphere(kit, scaleU);

  const post = createPost(renderer, scene, camera, q, POST);

  let state: MenuState = INITIAL_MENU_STATE;
  const view = new TitleCamera(camera, () => (state.stage === 'gate' ? null : stages[state.stage].shot(state)));

  // ------------------------------------------------------------ loop
  let reduced = opts.reducedMotion;
  let raf = 0;
  let disposed = false;
  const t0 = performance.now();

  /** Draws the scene at time `t`, `dt` after the last frame; `camT`: the camera's own time. */
  const draw = (t: number, dt: number, camT: number, still: boolean) => {
    timeU.value = t;
    fires.flicker(t);
    throneLight.smoulder(t);
    view.place(camT, dt, still);
    eachStage((s) => s.update(dt, t));
    post.render(0);
  };
  const renderStill = () => draw(STILL_TIME, 0, 0, true);

  let last = performance.now();
  const frame = () => {
    raf = 0;
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const t = (now - t0) / 1000;
    draw(t, dt, t, false);
    if (!reduced) raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    if (disposed) return;
    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);
    post.setSize(w, h);
    const pr = renderer.getPixelRatio();
    view.resize(w, h);
    scaleU.value = (h * pr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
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
      if (reduced) renderStill();
    },
    play(cls: HeroClass, anim: RigAnim) {
      if (!disposed && !reduced) company.play(cls, anim);
    },
    setReducedMotion(v: boolean) {
      if (disposed || v === reduced) return;
      reduced = v;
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
