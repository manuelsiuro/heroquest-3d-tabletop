// Dev preview for the FX system and post pipeline: `npx vite --port 5303 --strictPort`, open /dev/fx.html.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createFx } from '../src/render/fx/fx';
import { floorMaterial, paintMaterial } from '../src/render/materials';
import { createPost, FpsGovernor, gpuName, pickQuality } from '../src/render/post';
import type { BurstKind, Quality, SpellVisual } from '../src/render/types';
import { SPELLS } from '../src/content/spells';
import { SPELL_FX } from '../src/render/fx/spells';
import { BOLTS } from '../src/render/fx/strikes';
import { TRAPS } from '../src/render/fx/traps';
import { BURSTS } from '../src/render/fx/bursts';

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const params = new URLSearchParams(location.search);
let quality: Quality = (params.get('q') as Quality) || pickQuality(renderer);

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

const ui = document.getElementById('ui')!;
const info = document.getElementById('info')!;
let last = '';
function btn(label: string, run: () => number) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = () => {
    const d = run();
    last = `${label}: ${d.toFixed(2)} s`;
  };
  ui.appendChild(b);
}
function sep() {
  const s = document.createElement('div');
  s.className = 'sep';
  ui.appendChild(s);
}
const spells = Object.keys(SPELL_FX) as SpellVisual[];
// spells on an ally or oneself play on the caster
const self = new Set<SpellVisual>(spells.filter((s) => SPELLS[s].target === 'ally' || SPELLS[s].target === 'self'));
for (const s of spells) btn(s, () => fx.spell(s, caster, self.has(s) ? caster : target));
sep();
for (const k of Object.keys(BOLTS) as Array<keyof typeof BOLTS>) btn(`bolt:${k}`, () => fx.bolt(k, caster, target));
btn('impact:hit', () => fx.impact(target, true));
btn('impact:block', () => fx.impact(target, false));
btn('drain', () => fx.drain(target, caster));
btn('eliteFlare', () => fx.eliteFlare(target, '#ff4020'));
sep();
for (const k of Object.keys(TRAPS) as Array<keyof typeof TRAPS>) btn(`trap:${k}`, () => fx.trap(k, new THREE.Vector3(0, 0.5, 1.5)));
sep();
for (const k of Object.keys(BURSTS) as BurstKind[]) btn(`burst:${k}`, () => fx.burst(k, new THREE.Vector3(0, 0.5, -1)));
sep();
const sel = document.createElement('select');
for (const q of ['low', 'medium', 'high']) sel.add(new Option(q, q, false, q === quality));
sel.onchange = () => {
  quality = sel.value as Quality;
  fx.setQuality(quality);
  post.setQuality(quality);
};
ui.appendChild(sel);
btn('all spells', () => {
  spells.forEach((s, i) => setTimeout(() => fx.spell(s, caster, self.has(s) ? caster : target), i * 250));
  return spells.length * 0.25;
});

const timer = new THREE.Timer();
let frames = 0;
let acc = 0;
let fps = 0;
let paused = false;
let simT = 0;
// Debug hook for screenshots: fxDebug.shoot('spell', 'cinder_bolt', 0.3) freezes the effect 0.3 s in.
(window as unknown as Record<string, unknown>).fxDebug = {
  fx,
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
    if (kind === 'spell') d = fx.spell(id as SpellVisual, caster, self.has(id as SpellVisual) ? caster : target);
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
   * POSTs the canvas (a data URL) to `sink?name=…`. Same list and quality → same pixels.
   */
  async capture(sink: string, q: Quality, list: Array<[string, string]>, times: number[]) {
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
    // the post pipeline draws random noise (the AO kernel) when built: seed it too
    seeded(q);
    const cp = createPost(renderer, scene, camera, q);
    cp.setSize(innerWidth, innerHeight);
    const step = 1 / 60;
    let T = 0;
    const f = fx as unknown as Record<string, (...a: unknown[]) => number>;
    for (const [kind, id] of list) {
      for (const at of times) {
        seeded(`${q}:${kind}:${id}:${at}`);
        for (let i = 0; i < 600; i++) fx.update(step, (T += step));
        const p = new THREE.Vector3(0, 0.5, kind === 'trap' ? 1.5 : -1);
        if (kind === 'spell') fx.spell(id as SpellVisual, caster, self.has(id as SpellVisual) ? caster : target);
        else if (kind === 'trap' || kind === 'burst') f[kind].call(fx, id, p);
        else if (kind === 'bolt') f.bolt.call(fx, id, caster, target);
        else if (kind === 'impact') fx.impact(target, id === 'hit');
        else if (kind === 'drain') fx.drain(target, caster);
        else if (kind === 'elite') fx.eliteFlare(target, '#ff4020');
        for (let t = 0; t < at; t += step) {
          fx.update(step, (T += step));
          cp.render(step);
        }
        const url = renderer.domElement.toDataURL('image/png');
        await fetch(`${sink}&name=${q}-${kind}-${id}-${at}`, { method: 'POST', body: url });
      }
    }
    Math.random = real;
    cp.dispose();
    return T;
  },
  /** Every effect at 0.2, 0.6 and 1 s, at high and low quality, posted to a local sink as `set`. */
  async captureAll(set: string, sinkPort = 5393) {
    const spellIds = ['cinder_bolt', 'ember_burst', 'kindle', 'rime_lance', 'frostbind', 'glacial_ward', 'chain_lightning', 'gale', 'tailwind', 'mending_bloom', 'verdant_veil', 'renewal'];
    const burstIds = ['gold', 'heal', 'dust', 'ash', 'spawn', 'seal', 'door', 'confetti', 'sparkle', 'coins', 'crit', 'flask', 'scroll', 'glint', 'ember', 'smoke', 'flare', 'splash', 'embers', 'mist', 'dispel', 'mend', 'omen', 'blast', 'crash', 'ward', 'shaft', 'bloodglint', 'bonebreak', 'lidburst', 'ritual', 'rise'];
    const list: Array<[string, string]> = [
      ...spellIds.map((s): [string, string] => ['spell', s]),
      ...['arrow', 'bolt', 'ash', 'lightning'].map((k): [string, string] => ['bolt', k]),
      ['impact', 'hit'],
      ['impact', 'block'],
      ...['pit', 'spear', 'glyph'].map((k): [string, string] => ['trap', k]),
      ...burstIds.map((b): [string, string] => ['burst', b]),
      ['drain', 'x'],
      ['elite', 'x'],
    ];
    const self = (window as unknown as { fxDebug: { capture: (...a: unknown[]) => Promise<number> } }).fxDebug;
    for (const q of ['high', 'low'] as const) await self.capture(`http://localhost:${sinkPort}/?set=${set}`, q, list, [0.2, 0.6, 1.0]);
    return list.length * 6;
  },
};
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = timer.getDelta();
  if (paused) {
    post.render(0);
    return;
  }
  simT += dt;
  fx.update(dt, simT);
  post.render(dt);
  frames++;
  acc += dt;
  if (acc > 0.5) {
    fps = frames / acc;
    frames = 0;
    acc = 0;
  }
  const g = gov.sample(dt);
  info.textContent = `${gpuName(renderer)}\nquality ${quality} (gov ${g ?? gov.quality})  ${fps.toFixed(0)} fps\ncalls ${renderer.info.render.calls}\n${last}`;
});
