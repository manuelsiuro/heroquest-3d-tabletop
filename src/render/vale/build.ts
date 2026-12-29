// Raises all that stands on a land's map, as its recipe says: what grows (woods.ts; what is under cloud
// is left out), houses, ruins and bridges (merged by material), their smoke, fires and lights.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergePlain, plain } from '../geometry';
import { asOneStone, building, BUILDING_MATS, isTinted, type Building, type BuildingMat } from '../models/buildings';
import { paintedMaterial } from '../models/nature';
import { ruin, RUIN_KINDS, type RuinKind } from '../models/ruins';
import type { Quality } from '../types';
import { createSmoke, type Clouds, type Plume } from './clouds';
import { createFires, type Fire, type Halo } from './fires';
import type { Skylight } from './hours';
import { mix, type Land } from './land';
import { isLandmark, landmark, LANDMARK_HUE } from './landmarks';
import { Carver, tint, type Glow, type Light, type Phase, type Put } from './scenery';
import { afloat, meshAdder, onGround, type Own } from './stage';
import { createWoods } from './woods';

/** Trees, houses and stones share one scale; the company are large pieces on a small world. */
export const SMALL = 0.17;
/** Materials of the boards that are a plain colour here. */
const PLAIN: Partial<Record<BuildingMat, string>> = { bronze: '#8a6a34', glass: '#dfeeee', gleam: '#46d2dc' };
/** A painted piece that does not shine, as the others of its mesh say. */
const unlit = (g: THREE.BufferGeometry) => g.setAttribute('shine', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
const isRuin = (kind: string): kind is RuinKind => (RUIN_KINDS as readonly string[]).includes(kind);

export interface Stage {
  scene: THREE.Scene;
  land: Land;
  quality: Quality;
  light: Skylight;
  wool: THREE.Texture;
  clouds: Clouds;
  own: Own;
}
export interface Built {
  /** What the company has done: what stands and what burns follows. */
  stage(facts: readonly string[]): void;
  /** Leaves out what stands under thick cloud. */
  cull(): void;
  /** Fits the woods to a new view. */
  look(view: THREE.Camera, sun: THREE.Camera): void;
  /** Boats and buoys follow the tide. */
  float(level: number): void;
  windows?: THREE.MeshStandardMaterial;
}

function raiseBridges(land: Land, tmp: THREE.Object3D, add: (m: BuildingMat, g: THREE.BufferGeometry) => void) {
  // plank bridges where roads cross a stream
  for (const br of land.bridges) {
    tmp.position.copy(onGround(land, ...br.at)).setY(br.y + 0.075);
    tmp.rotation.set(0, br.turn, 0);
    tmp.scale.setScalar(1);
    tmp.updateMatrix();
    const deck = [new THREE.BoxGeometry(0.72, 0.03, 0.2), ...[-1, 1].map((s) => new THREE.BoxGeometry(0.72, 0.05, 0.02).translate(0, 0.045, s * 0.1))];
    for (const g of deck) add('plank', plain(g, tmp.matrix));
  }
}

/** Hanging bridges: planks that sag with a rope at each hand, an arch of stone, or a root grown over the water. */
function raiseSpans(land: Land, keep: (g: THREE.BufferGeometry) => void) {
  for (const { line, kind } of land.spans) {
    const last = line.length - 1;
    const at = (t: number, side = 0, up = 0) => {
      const i = Math.min(last - 1, Math.floor(t * last));
      const [p, q] = [line[i], line[i + 1]];
      const [x, y] = [mix(p[0], q[0], t * last - i), mix(p[1], q[1], t * last - i)];
      const turn = -Math.atan2(q[1] - p[1], q[0] - p[0]);
      const [wx, wz] = land.toWorld(x, y);
      return { turn, p: new THREE.Vector3(wx + Math.sin(turn) * side, (land.span(x, y) ?? land.height(x, y)) + up, wz + Math.cos(turn) * side) };
    };
    const block = (w: number, h: number, d: number, t: number, side: number, up: number, color: string, foot = color) => {
      const { turn, p } = at(t, side, up);
      keep(tint(new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(...p.toArray()), color, foot));
    };
    if (kind === 'stone') {
      // its blocks, thick at the brinks and thin over the middle
      for (let i = 0; i <= last; i++) {
        const deep = 0.07 + 0.34 * Math.abs((i / last) * 2 - 1) ** 2.4;
        block(0.075, deep, 0.27, i / last, 0, -deep / 2 - 0.004, i % 2 ? '#7d8288' : '#6c7178', '#3f454c');
        for (const s of [-0.13, 0.13]) block(0.075, 0.05, 0.035, i / last, s, 0.02, i % 2 ? '#e6ebf0' : '#8a9097');
      }
      continue;
    }
    const tube = (side: (t: number) => number, up: (t: number) => number, r: number, color: string, foot = color, sides = 3) => {
      const n = Math.max(4, Math.round(last / 3));
      keep(tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: n + 1 }, (_, i) => at(i / n, side(i / n), up(i / n)).p)), n * 2, r, sides), color, foot));
    };
    if (kind === 'root') {
      // two or three strands wound into one another, flat enough on top to walk
      for (const [k, r] of [[0, 0.06], [2.1, 0.05], [4.2, 0.05]]) tube((t) => Math.sin(t * 7 + k) * 0.055, (t) => -0.055 + Math.cos(t * 7 + k) * 0.012 - Math.abs(t - 0.5) * 0.03, r, '#8a7450', '#465030', 5);
      continue;
    }
    const planks = Math.round(last * 1.1);
    for (let i = 0; i <= planks; i++) block(0.045, 0.012, 0.17, i / planks, 0, 0, i % 3 ? '#8f7650' : '#75603f');
    for (const s of [-0.09, 0.09]) {
      for (const up of [0, 0.11]) tube(() => s, (t) => up * (0.75 + Math.abs(t - 0.5) * 0.5), 0.007, '#c9b283');
      for (let i = 1; i < 12; i++) block(0.008, 0.09, 0.008, i / 12, s, 0.045, '#b09a6c');
      for (const t of [0, 1]) block(0.035, 0.24, 0.035, t, s * 1.15, 0.07, '#5c4630');
    }
  }
}

/** What is painted wears one material, which glows of itself once lamps are lit, where a piece's `shine` says so. What `folds` (caps of the night) is small and brown until then. */
function brushMaterial(u: Skylight): THREE.MeshStandardMaterial {
  const m = paintedMaterial();
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = u.uGlow;
    s.vertexShader = `uniform float uGlow;\nattribute float shine, folds;\nvarying float vShine;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShine = shine;\nfloat shut = folds * (1.0 - smoothstep(0.45, 0.85, uGlow));\ntransformed *= 1.0 - shut * vec3(0.55, 0.45, 0.55);\nvColor.rgb = mix(vColor.rgb, vec3(0.115, 0.085, 0.05), shut * 0.85);')}`;
    s.fragmentShader = `uniform float uGlow;\nvarying float vShine;\n${s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vShine * (0.12 + uGlow);')}`;
  };
  return m;
}

export function buildAll({ scene, land, quality, light: u, wool, clouds, own }: Stage): Built {
  const tmp = new THREE.Object3D();
  const ground = (x: number, y: number, lift = 0) => onGround(land, x, y, lift);
  const mesh = meshAdder(scene, own);
  const brush = own(brushMaterial(u));

  // ---------------------------------------------------------------- what was built
  const mats = new Map<BuildingMat | 'brush', THREE.MeshStandardMaterial>();
  /** One mesh a material, made again when the company changes something: what stands is as many draws at any time. */
  // (and one between each two of the land's seams, which are seldom in view together)
  const stone = new Map<string, { it: THREE.Mesh; parts: Array<{ g: THREE.BufferGeometry; when: Phase }> }>();
  const plumes: Array<Plume & { when: Phase }> = [];
  const fires: Array<Fire & { when: Phase }> = [];
  const halos: Array<Halo & { when: Phase }> = [];
  const stages = new Map<Phase, Map<string, THREE.BufferGeometry[]>>([['', new Map()]]);
  const seams = land.recipe.seams.map((x) => land.toWorld(x, 0)[0]);
  const keep = (m: BuildingMat | 'brush', g: THREE.BufferGeometry, when: Phase, swim?: true) => {
    if (!stages.has(when)) stages.set(when, new Map());
    const parts = stages.get(when)!;
    g.computeBoundingBox();
    const key = `${m}|${seams.filter((x) => g.boundingBox!.min.x > x).length}${swim ? '~' : ''}`;
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key)!.push(g);
  };
  const add = (m: BuildingMat, g: THREE.BufferGeometry, when: Phase = '', hue?: string, swim?: true) => {
    // (at this size painted wood, bark and ice look alike: all that is painted is one draw)
    if (isTinted(m)) keep('brush', unlit(g), when, swim);
    else if (m in PLAIN) keep('brush', tint(g, PLAIN[m]!, PLAIN[m], { shine: m === 'gleam' ? 1.4 : 0 }), when, swim);
    else keep(asOneStone(m, g, hue), g, when, swim);
  };
  /** Where a foot stands: on the ground, or on the lowest water over it. */
  const low = Math.min(...(land.recipe.sea?.levels ?? [Infinity]));
  const foot = (x: number, y: number, lift: number, swim?: true) => {
    const p = ground(x, y);
    return p.setY((swim ? Math.max(p.y, low) : p.y) + lift);
  };
  let seed = 3;
  const make = (kind: Parameters<Put>[0], w: number, h: number, nth: number): { b: Building; brushed?: THREE.BufferGeometry | null; hues?: Partial<Record<BuildingMat, string>> } => {
    if (typeof kind === 'function') {
      const m = new Carver(nth);
      kind(m);
      return { b: m.done(), brushed: m.painted() };
    }
    if (isLandmark(kind)) return { b: landmark(kind, 7), hues: LANDMARK_HUE[kind] };
    return { b: isRuin(kind) ? ruin(kind, w, h, seed++) : building({ kind, w, h }, seed++) };
  };
  const put: Put = (kind, x, y, { w = 1, h = 1, turn = 0, scale = 1, when = '', up = 0, swim, seed: nth = 7 } = {}) => {
    tmp.position.copy(foot(x, y, up - 0.012, swim));
    tmp.rotation.set(0, turn, 0);
    tmp.scale.setScalar(SMALL * scale);
    tmp.updateMatrix();
    const { b, brushed, hues } = make(kind, w, h, nth);
    if (brushed) keep('brush', brushed.applyMatrix4(tmp.matrix), when, swim);
    for (const [m, g] of b.parts) add(m, g.applyMatrix4(tmp.matrix), when, hues?.[m], swim);
    for (const p of b.smoke) plumes.push({ p: new THREE.Vector3(...p).applyMatrix4(tmp.matrix), size: kind === 'pyre' ? 2.4 : kind === 'forgeFire' ? 1.7 : kind === 'campfire' ? 0.6 : 1, when });
    for (const l of b.lights) halos.push({ at: new THREE.Vector3(l.x, l.y, l.z).applyMatrix4(tmp.matrix), size: 0.17 + l.intensity * 0.05, color: l.fire ? '#ff7a30' : '#ffab55', day: l.fire ? 0.25 : 0, flicker: l.fire ? 1 : 0, when });
    if (kind === 'lampFire' || kind === 'forgeFire' || kind === 'citadelFire') halos.push({ at: ground(x, y, kind === 'citadelFire' ? 1 : 0.18).add(new THREE.Vector3(0, 0, 0.12)), size: kind === 'lampFire' ? 0.3 : 0.55, color: '#ff8038', day: 0.2, flicker: 1, when });
  };
  const fire: Light = (x, y, { size, up, when = '', swim }) => {
    fires.push({ at: foot(x, y, up, swim), size, when });
    halos.push({ at: foot(x, y, up + 0.06, swim), size: 0.22 + size, color: '#e86a28', day: 0.08, flicker: 1, when });
  };
  const glow: Glow = (x, y, { color, size, up, day = 0, when = '', swim }) => halos.push({ at: foot(x, y, up, swim), size, color, day, flicker: 0, when });
  const builtUp = land.recipe.furnish({ land, put, fire, glow, add });
  raiseBridges(land, tmp, add);
  raiseSpans(land, (g) => keep('brush', g, ''));
  for (const [when, parts] of stages)
    for (const [key, list] of parts) {
      const m = key.split('|')[0] as BuildingMat | 'brush';
      if (!mats.has(m)) mats.set(m, m === 'brush' ? brush : own(BUILDING_MATS[m]().clone()));
      if (m === 'stone') mats.get(m)!.vertexColors = true;
      if (!stone.has(key)) stone.set(key, { it: mesh(new THREE.BufferGeometry(), mats.get(m)!, m !== 'window' && m !== 'fire'), parts: [] });
      stone.get(key)!.parts.push({ g: own(mergePlain(list)), when });
    }
  // (each is made again many times over: only the last is there to be freed)
  own({ dispose: () => stone.forEach(({ it }) => it.geometry.dispose()) });
  const wonder = land.recipe.raise?.({ scene, land, quality, light: u, wool, mesh, own });
  const smoke = createSmoke(scene, plumes, wool, u, own);
  const burn = createFires(scene, fires, halos, u, own);

  // ---------------------------------------------------------------- what grows
  const plants = land.recipe.grow(land, quality, builtUp);
  const woods = createWoods(scene, land, brush, plants, quality, quality !== 'low', (p, floats) => (floats ? afloat(land, p.x, p.y, 0.004) : ground(p.x, p.y, -0.01)), own);

  return {
    windows: mats.get('window'),
    float(level) {
      for (const [key, { it }] of stone) if (key.endsWith('~')) it.position.y = level - low;
    },
    cull: () => woods.cull((x, y) => clouds.over(x, y) > 0.93),
    look: woods.look,
    stage(facts) {
      const stands = (when: Phase) => when.split('|').some((all) => all.split(' ').every((x) => !x || facts.includes(x.slice(1)) === (x[0] === '+')));
      for (const s of stone.values()) {
        const up = s.parts.map(({ when }) => stands(when));
        const key = up.join();
        if (s.it.userData.up === key) continue;
        s.it.userData.up = key;
        const standing = s.parts.filter((_, i) => up[i]).map((x) => x.g);
        const g = standing.length ? mergeGeometries(standing) : null;
        s.it.geometry.dispose();
        s.it.visible = Boolean(g);
        if (g) s.it.geometry = g;
      }
      smoke((i) => stands(plumes[i].when));
      burn((i) => stands(fires[i].when), (i) => stands(halos[i].when));
      woods.stage(stands);
      wonder?.stage?.(facts);
    },
  };
}
