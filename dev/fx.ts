// Dev preview for the FX system and post pipeline (dashboard: /dev/#/fx). The Checks page drives
// fxDebug.captureAll() for its before/after screenshots.
import { panel, query, readout } from './kit/page';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SPELLS } from '../src/content/spells';
import type { SpellId } from '../src/engine/types';
import { createFx } from '../src/render/fx/fx';
import { floorMaterial, paintMaterial } from '../src/render/materials';
import { createPost, FpsGovernor, gpuName, pickQuality } from '../src/render/post';
import type { BurstKind, ItemFx, Quality, SpellVisual } from '../src/render/types';
import { SPELL_FX } from '../src/render/fx/spellTable';
import { BOLTS } from '../src/render/fx/strikes';
import { TRAP_FX } from '../src/render/fx/traps';
import { BURSTS } from '../src/render/fx/bursts';
import { ITEM_FX } from '../src/render/fx/items';
import { findLook, missileOf, stepLook, stepReach } from '../src/render/fx/findLooks';
import { TINTS, type TintId } from '../src/render/fx/tints';
import { FindModels } from '../src/render/scene/findModels';
import { FINDS, FIND_IDS, type FindId } from '../src/content/finds/finds';
import { qualitySelect, startQuality } from './stage';

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

let quality = startQuality(pickQuality(renderer));

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0b0908');
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 8.5, 9.5);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.4, 0);
controls.update();

// Floor: 10×10 tiles.
const floorGeo = new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2);
const uv = floorGeo.attributes.uv as THREE.BufferAttribute;
for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 10, uv.getY(i) * 10);
const floor = new THREE.Mesh(floorGeo, floorMaterial('hall'));
floor.receiveShadow = true;
scene.add(floor);
// A wall at the back.
const wall = new THREE.Mesh(new THREE.BoxGeometry(10, 1.15, 0.14), paintMaterial('#5a5048', 0.9));
wall.position.set(0, 0.575, -3);
wall.castShadow = wall.receiveShadow = true;
scene.add(wall);

scene.add(new THREE.HemisphereLight('#8a7a90', '#2a1a10', 1.2));
for (const [x, z] of [[-3, -2.6], [3, -2.6]]) {
  const l = new THREE.PointLight('#ffae5a', 9, 9, 2);
  l.position.set(x, 1.3, z);
  l.castShadow = true;
  scene.add(l);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ emissive: '#ffa040', emissiveIntensity: 4, color: '#000' }));
  flame.position.copy(l.position);
  scene.add(flame);
}

// Two dummy figures.
const caster = new THREE.Vector3(-2, 0.5, 1);
const target = new THREE.Vector3(2, 0.5, 0);
for (const [p, c] of [[caster, '#3a5f8a'], [target, '#7a3a2a']] as const) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.45, 6, 12), paintMaterial(c, 0.6));
  m.position.set(p.x, 0.45, p.z);
  m.castShadow = true;
  scene.add(m);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.06, 32), paintMaterial('#1c1a18', 0.5));
  base.position.set(p.x, 0.03, p.z);
  scene.add(base);
}

const fx = createFx(scene, quality);
const post = createPost(renderer, scene, camera, quality);
post.setSize(innerWidth, innerHeight);
const gov = new FpsGovernor(quality);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  post.setSize(innerWidth, innerHeight);
});

const ui = panel('Effects');
const info = readout();
let last = '';
/** Fire an effect; its length (s) goes to the readout. */
const fire = (sec: ReturnType<typeof ui.section>, label: string, run: () => number) =>
  sec.button(label, () => {
    last = `${label}: ${run().toFixed(2)} s`;
  });
const spells = Object.keys(SPELL_FX) as SpellVisual[];
// spells on an ally or oneself play on the caster
const self = new Set<SpellVisual>(spells.filter((s) => SPELLS[s].target === 'ally' || SPELLS[s].target === 'self'));

const render = ui.section('Render');
qualitySelect(render, quality, (q) => {
  quality = q;
  fx.setQuality(quality);
  post.setQuality(quality);
});
fx.setReducedMotion(query.flag('rm'));
render.switch('Reduced motion', query.flag('rm'), (on) => {
  query.set('rm', on);
  fx.setReducedMotion(on);
});
fire(render, 'All spells in turn', () => {
  spells.forEach((s, i) => setTimeout(() => fx.spell(s, caster, self.has(s) ? caster : target), i * 250));
  return spells.length * 0.25;
});
const spellSec = ui.section('Spells');
for (const s of spells) fire(spellSec, s, () => fx.spell(s, caster, self.has(s) ? caster : target));

// every usable item: its model held or thrown, then the effect of each of its steps, as in the game
const models = new FindModels();
scene.add(models.root);
const usable = FIND_IDS.filter((id) => FINDS[id].kind === 'use');
function playItem(id: FindId): number {
  const rule = FINDS[id];
  if (rule.kind !== 'use') return 0;
  const look = findLook(id);
  const throws = look.handling === 'throw';
  const bolt = rule.use.steps[0][0] === 'bolt';
  let at = 0;
  const later = (s: number, fn: () => void) => setTimeout(fn, s * 1000);
  const toss = () => {
    const T = fx.item('wake', caster, target, look.tint, models.fly(id, caster, target, look.returns));
    later(T, () => fx.item('thrown', caster, target, look.tint, { size: look.size }));
    return T + 0.1;
  };
  if (!throws) {
    const hand = caster.clone().add(new THREE.Vector3(0.42, 0.1, 0.1));
    models.hold(id, hand, 0.4, 0.8, look.handling === 'drink');
    if (look.size > 1) fx.eliteFlare(caster, TINTS[look.tint].light);
    later(0.35, () => (look.handling === 'drink' ? fx.item('swirl', caster, caster, look.tint, { size: look.size }) : fx.item('jab', hand, hand, look.tint)));
    at = 0.65;
  } else if (!bolt) at = toss();
  for (const step of rule.use.steps) {
    const o = { reach: Math.max(1, stepReach(step)), size: look.size };
    if (step[0] === 'bolt') {
      const { fx: kind } = missileOf(id, step[2]);
      later(at, () => (kind === 'thrown' ? toss() : fx.item(kind, caster, target, look.tint, o)));
      at += 0.6;
    } else if (step[0] === 'blink') {
      later(at, () => fx.item('vanish', caster, caster, look.tint));
      later(at + 0.4, () => fx.item('appear', target, target, look.tint));
      at += 0.8;
    } else {
      const { fx: kind, on } = stepLook(id, step);
      if (!kind || (kind === 'swirl' && on === 'user' && look.handling === 'drink')) continue;
      later(at, () => fx.item(kind, caster, on === 'foe' || on === 'tile' ? target : caster, look.tint, o));
      at += 0.5;
    }
  }
  return at;
}
const items = ui.section('Items');
const picked = query.get('item') as FindId | null;
let item: FindId = picked && usable.includes(picked) ? picked : usable[0];
models.want([item]);
items.select('Item', usable, item, (id) => {
  item = id;
  query.set('item', id);
  models.want([item]);
});
fire(items, 'Use it', () => playItem(item));
const itemFx = ui.section('Item effects');
let tint: TintId = 'violet';
itemFx.select('Tint', Object.keys(TINTS) as TintId[], tint, (id) => (tint = id));
/** Effects that play round their user or on a hero. */
const onSelf = new Set<ItemFx>(['frostWave', 'tempest', 'fear', 'holy', 'lightwave', 'swirl', 'cleanse', 'shield', 'strength', 'haste', 'insight', 'coins', 'smoke']);
const playFx = (k: ItemFx, c: TintId) => fx.item(k, caster, onSelf.has(k) ? caster : target, c, { reach: k === 'quake' || k === 'blast' ? 1 : 3 });
for (const k of Object.keys(ITEM_FX) as ItemFx[]) fire(itemFx, k, () => playFx(k, tint));
const strikes = ui.section('Bolts and blows');
for (const k of Object.keys(BOLTS) as Array<keyof typeof BOLTS>) fire(strikes, `bolt: ${k}`, () => fx.bolt(k, caster, target));
fire(strikes, 'hit', () => fx.impact(target, true));
fire(strikes, 'block', () => fx.impact(target, false));
fire(strikes, 'drain', () => fx.drain(target, caster));
fire(strikes, 'elite flare', () => fx.eliteFlare(target, '#ff4020'));
const traps = ui.section('Traps');
for (const k of Object.keys(TRAP_FX) as Array<keyof typeof TRAP_FX>) fire(traps, k, () => fx.trap(k, new THREE.Vector3(0, 0.5, 1.5)));
const bursts = ui.section('Bursts');
for (const k of Object.keys(BURSTS) as BurstKind[]) fire(bursts, k, () => fx.burst(k, new THREE.Vector3(0, 0.5, -1)));

// count the whole frame (every post pass), not only the last one
renderer.info.autoReset = false;
const timer = new THREE.Timer();
let frames = 0;
let acc = 0;
let fps = 0;
let paused = false;
let simT = 0;
// Debug hook for screenshots: fxDebug.shoot('spell', 'cinder_bolt', 0.3) freezes the effect 0.3 s in.
const fxDebug = {
  fx,
  models,
  playItem,
  playFx,
  usable,
  caster,
  target,
  view(x: number, y: number, z: number, tx = 0, ty = 0.4, tz = 0) {
    camera.position.set(x, y, z);
    controls.target.set(tx, ty, tz);
    controls.update();
  },
  setQuality: (q: Quality) => {
    quality = q;
    fx.setQuality(q);
    post.setQuality(q);
  },
  shoot(kind: string, id: string, at: number) {
    paused = true;
    const f = fx as unknown as Record<string, (...a: unknown[]) => number>;
    let d = 0;
    if (kind === 'spell') d = fx.spell(id as SpellId, caster, self.has(id as SpellId) ? caster : target);
    else if (kind === 'trap') d = f.trap.call(fx, id, new THREE.Vector3(0, 0.5, 1.5));
    else if (kind === 'burst') d = f.burst.call(fx, id, new THREE.Vector3(0, 0.5, -1));
    else if (kind === 'bolt') d = f.bolt.call(fx, id, caster, target);
    else if (kind === 'impact') d = fx.impact(target, id === 'hit');
    const step = 1 / 60;
    for (let t = 0; t < at; t += step) {
      simT += step;
      fx.update(step, simT);
      post.render(step);
    }
    return d;
  },
  resume() {
    paused = false;
  },
  /**
   * Deterministic stills for before/after comparisons: pauses the page, seeds Math.random, and for
   * each effect and moment clears the board, fires the effect, steps 1/60 s frames to the moment and
   * hands the canvas to `onShot` as a PNG. Same list and quality → same pixels. Shots are taken at a
   * pixel ratio of 1 (the frame's CSS size), whatever the screen.
   */
  async capture(q: Quality, list: Array<[string, string]>, times: number[], onShot: (name: string, png: Blob) => Promise<void>) {
    paused = true;
    quality = q;
    fx.setQuality(q);
    const real = Math.random;
    const seeded = (seed: string) => {
      let s = 0;
      for (const ch of seed) s = (Math.imul(s, 31) + ch.charCodeAt(0)) | 0;
      Math.random = () => {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => 1 });
    // the post pipeline draws random noise (the AO kernel) when built: seed it too
    seeded(q);
    const cp = createPost(renderer, scene, camera, q);
    cp.setSize(innerWidth, innerHeight);
    const step = 1 / 60;
    let T = 0;
    const f = fx as unknown as Record<string, (...a: unknown[]) => number>;
    try {
      for (const [kind, id] of list) {
        for (const at of times) {
          seeded(`${q}:${kind}:${id}:${at}`);
          for (let i = 0; i < 600; i++) fx.update(step, (T += step));
          const p = new THREE.Vector3(0, 0.5, kind === 'trap' ? 1.5 : -1);
          if (kind === 'spell') fx.spell(id as SpellVisual, caster, self.has(id as SpellVisual) ? caster : target);
          else if (kind === 'trap' || kind === 'burst') f[kind].call(fx, id, p);
          else if (kind === 'bolt') f.bolt.call(fx, id, caster, target);
          else if (kind === 'impact') fx.impact(target, id === 'hit');
          else if (kind === 'item') playFx(id as ItemFx, tint);
          else if (kind === 'drain') fx.drain(target, caster);
          else if (kind === 'elite') fx.eliteFlare(target, '#ff4020');
          for (let t = 0; t < at; t += step) {
            fx.update(step, (T += step));
            cp.render(step);
          }
          // toBlob copies the canvas now, before anything else draws
          const png = await new Promise<Blob>((ok, fail) => renderer.domElement.toBlob((b) => (b ? ok(b) : fail(new Error('no image'))), 'image/png'));
          await onShot(`${q}-${kind}-${id}-${at}.png`, png);
        }
      }
    } finally {
      Math.random = real;
      delete (window as { devicePixelRatio?: number }).devicePixelRatio;
      cp.dispose();
      post.setSize(innerWidth, innerHeight);
    }
    return T;
  },
  /** Every effect at 0.2, 0.6 and 1 s, at high and low quality; returns the number of shots. */
  async captureAll(onShot: (name: string, png: Blob, index: number, total: number) => Promise<void>) {
    const list: Array<[string, string]> = [
      ...spells.map((s): [string, string] => ['spell', s]),
      ...Object.keys(BOLTS).map((k): [string, string] => ['bolt', k]),
      ['impact', 'hit'],
      ['impact', 'block'],
      ...Object.keys(TRAP_FX).map((k): [string, string] => ['trap', k]),
      ...Object.keys(BURSTS).map((b): [string, string] => ['burst', b]),
      ...Object.keys(ITEM_FX).map((k): [string, string] => ['item', k]),
      ['drain', 'x'],
      ['elite', 'x'],
    ];
    const times = [0.2, 0.6, 1.0];
    const total = list.length * times.length * 2;
    let done = 0;
    for (const q of ['high', 'low'] as const) await fxDebug.capture(q, list, times, (name, png) => onShot(name, png, done++, total));
    return total;
  },
};
Object.assign(window, { fxDebug });
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = timer.getDelta();
  if (paused) {
    renderer.info.reset();
    post.render(0);
    return;
  }
  simT += dt;
  fx.update(dt, simT);
  models.update(dt);
  renderer.info.reset();
  post.render(dt);
  frames++;
  acc += dt;
  if (acc > 0.5) {
    fps = frames / acc;
    frames = 0;
    acc = 0;
  }
  const g = gov.sample(dt);
  info(`${gpuName(renderer)}\nquality ${quality} (governor: ${g ?? gov.quality}) · ${fps.toFixed(0)} fps · ${renderer.info.render.calls} draw calls${last ? `\n${last}` : ''}`);
});
