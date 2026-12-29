// Scene fingerprint: builds every chapter's 3D world, of every land, the title scene and the menus' hall, at high and low quality,
// with a seeded Math.random, and hashes geometry, materials, textures, lights and transforms.
// The same hashes before and after a change prove the 3D world did not move. The Checks page
// (/dev/#/checks) runs it in a frame and compares the result with its saved baseline; on its own
// the page shows the hashes, and `window.__hashes` holds them.
import type { Object3D, Scene } from 'three';

let seed = 12345;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const THREE = await import('three');
const { CHAPTERS } = await import('../src/content/quests');
const { newCampaign } = await import('../src/engine/campaign');
const { createGame } = await import('../src/engine/state');
const { loadFigures, gameFigures } = await import('../src/render/models');
const { World } = await import('../src/render/scene/world');
const { createTitleScene } = await import('../src/render/title');
const { INITIAL_MENU_STATE } = await import('../src/render/menuState');

// the title scene keeps its Scene to itself: every Scene something is added to is noted here
const scenes = new Set<Scene>();
const origAdd = THREE.Object3D.prototype.add;
THREE.Object3D.prototype.add = function <T extends Object3D>(this: T, ...o: Object3D[]): T {
  if (this instanceof THREE.Scene) scenes.add(this);
  return origAdd.apply(this, o) as T;
};
/** The noted scene with the most objects (the others are the post pipeline's). */
function biggest(): Scene {
  const size = (s: Scene) => {
    let n = 0;
    s.traverse(() => n++);
    return n;
  };
  return [...scenes].reduce((best, s) => (size(s) > size(best) ? s : best));
}

class H {
  h = 0x811c9dc5 >>> 0;
  n(x: number) {
    const v = Number.isFinite(x) ? Math.round(x * 1e4) : x === Infinity ? 1e12 : -1e12;
    let s = (v | 0) ^ Math.floor(v / 4294967296);
    for (let i = 0; i < 4; i++) {
      this.h ^= s & 255;
      this.h = Math.imul(this.h, 16777619) >>> 0;
      s >>>= 8;
    }
  }
  s(str: string) {
    for (let i = 0; i < str.length; i++) {
      this.h ^= str.charCodeAt(i);
      this.h = Math.imul(this.h, 16777619) >>> 0;
    }
  }
  arr(a: ArrayLike<number>) {
    this.n(a.length);
    for (let i = 0; i < a.length; i++) this.n(a[i]);
  }
}
// (what is hashed below is read by name off whatever kind of texture, material or object comes: hence the `any`s)
const texSeen = new WeakMap<object, number>();
function texHash(t: any): number {
  if (!t) return 0;
  if (texSeen.has(t)) return texSeen.get(t)!;
  const h = new H();
  const img = t.image;
  h.s(t.type + ':' + t.wrapS + ':' + t.wrapT + ':' + t.repeat?.x + ':' + t.repeat?.y + ':' + t.colorSpace);
  try {
    if (img instanceof HTMLCanvasElement || (typeof OffscreenCanvas !== 'undefined' && img instanceof OffscreenCanvas)) {
      const c = document.createElement('canvas');
      c.width = Math.min(64, img.width);
      c.height = Math.min(64, img.height);
      const g = c.getContext('2d')!;
      g.drawImage(img as CanvasImageSource, 0, 0, c.width, c.height);
      h.arr(g.getImageData(0, 0, c.width, c.height).data);
      h.n(img.width); h.n(img.height);
    } else if (img?.data) {
      h.n(img.width); h.n(img.height); h.arr(img.data.length > 65536 ? img.data.subarray(0, 65536) : img.data);
    } else if (img) {
      h.n(img.width ?? 0); h.n(img.height ?? 0);
    }
  } catch { h.s('err'); }
  texSeen.set(t, h.h);
  return h.h;
}
function matHash(h: H, m: any) {
  if (!m) return;
  if (Array.isArray(m)) return m.forEach((x) => matHash(h, x));
  h.s(m.type);
  for (const k of ['color', 'emissive', 'sheenColor', 'specularColor', 'attenuationColor']) if (m[k]) h.n(m[k].getHex());
  for (const k of ['roughness', 'metalness', 'opacity', 'emissiveIntensity', 'envMapIntensity', 'alphaTest', 'side', 'blending', 'depthWrite', 'depthTest', 'transparent', 'vertexColors', 'flatShading', 'clearcoat', 'sheen', 'transmission', 'size', 'sizeAttenuation', 'polygonOffsetFactor', 'polygonOffsetUnits', 'polygonOffset', 'toneMapped', 'fog', 'wireframe', 'aoMapIntensity', 'bumpScale', 'displacementScale'])
    if (k in m) h.n(+m[k]);
  if (m.normalScale) { h.n(m.normalScale.x); h.n(m.normalScale.y); }
  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'displacementMap']) h.n(texHash(m[k]));
  if (m.vertexShader) h.s(m.vertexShader);
  if (m.fragmentShader) h.s(m.fragmentShader);
  // a shader patch counts by its source text
  if (m.onBeforeCompile && m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) h.s(m.onBeforeCompile.toString());
  if (m.defines) h.s(JSON.stringify(m.defines));
  if (m.uniforms) for (const k of Object.keys(m.uniforms).sort()) {
    if (/time/i.test(k)) continue;
    const v = m.uniforms[k].value;
    h.s(k);
    if (typeof v === 'number') h.n(v);
    else if (v?.isColor) h.n(v.getHex());
    else if (v?.isVector2 || v?.isVector3 || v?.isVector4) v.toArray().forEach((x: number) => h.n(x));
    else if (v?.isTexture) h.n(texHash(v));
  }
}
const geoSeen = new WeakMap<object, number>();
function geoHash(g: any): number {
  if (!g) return 0;
  if (geoSeen.has(g)) return geoSeen.get(g)!;
  const h = new H();
  for (const k of Object.keys(g.attributes).sort()) { h.s(k); h.n(g.attributes[k].itemSize); h.arr(g.attributes[k].array); }
  if (g.index) h.arr(g.index.array);
  for (const gr of g.groups) { h.n(gr.start); h.n(gr.count); h.n(gr.materialIndex ?? 0); }
  geoSeen.set(g, h.h);
  return h.h;
}
/** `?detail=high:ashgate`: that scene's objects one by one in `window.__detail`, to find what changed. */
const DETAIL = new URLSearchParams(location.search).get('detail');
const detail: Array<{ path: string; mat: string; geo: string }> = [];
Object.assign(window, { __detail: detail });
function sceneHash(root: any, key = ''): { all: string; count: number; geo: string; mat: string; xf: string } {
  const all = new H(), geo = new H(), mat = new H(), xf = new H();
  let count = 0;
  root.traverse((o: any) => {
    count++;
    for (const h of [all, xf]) {
      h.s(o.type); h.n(o.visible ? 1 : 0); h.n(o.renderOrder); h.n(o.castShadow ? 1 : 0); h.n(o.receiveShadow ? 1 : 0);
      o.matrixWorld.elements.forEach((x: number) => h.n(x));
      o.position.toArray().forEach((x: number) => h.n(x));
      if (o.isLight) { h.n(o.color.getHex()); h.n(o.intensity); h.n(o.distance ?? 0); }
      if (o.isInstancedMesh) { h.n(o.count); h.arr(o.instanceMatrix.array); if (o.instanceColor) h.arr(o.instanceColor.array); }
    }
    if (o.geometry) { const gh = geoHash(o.geometry); all.n(gh); geo.n(gh); }
    if (o.material) { matHash(all, o.material); matHash(mat, o.material); }
    if (key === DETAIL) {
      const m = new H();
      matHash(m, o.material);
      const path: string[] = [];
      for (let p = o; p; p = p.parent) path.unshift(p.name || p.type);
      detail.push({ path: path.join('/'), mat: (m.h >>> 0).toString(16), geo: o.geometry ? geoHash(o.geometry).toString(16) : '' });
    }
  });
  if (root.fog) { all.n(root.fog.color.getHex()); all.n(root.fog.density ?? 0); }
  if (root.background?.isColor) all.n(root.background.getHex());
  const f = (h: H) => (h.h >>> 0).toString(16).padStart(8, '0');
  return { all: f(all), count, geo: f(geo), mat: f(mat), xf: f(xf) };
}

const out: Record<string, unknown> = {};
const canvas = document.getElementById('c') as HTMLCanvasElement;
const party = newCampaign().party;
const chapters = [...CHAPTERS.values()];
for (const quality of ['high', 'low'] as const) {
  for (let qi = 0; qi < chapters.length; qi++) {
    seed = 1000 + qi;
    const quest = chapters[qi];
    const s = createGame(quest, party, 7);
    await loadFigures(gameFigures(s));
    seed = 2000 + qi;
    const world = new World(canvas, { quality, reducedMotion: true, shake: false, onPick: () => {} });
    const all = new Uint8Array(quest.map.length * quest.map[0].length).fill(1);
    s.explored = Array.from(all);
    world.load(s, all);
    world.scene.updateMatrixWorld(true);
    out[`${quality}:${quest.id}`] = sceneHash(world.scene, `${quality}:${quest.id}`);
    world.dispose();
  }
}
for (const quality of ['high', 'low'] as const) {
  seed = 3000;
  scenes.clear();
  const t = createTitleScene(canvas, { reducedMotion: true, quality });
  const sc = biggest();
  sc.updateMatrixWorld(true);
  out[`title:${quality}`] = sceneHash(sc);
  // the hall of the other menus is built when one of them is first shown
  t.apply({ ...INITIAL_MENU_STATE, stage: 'company' });
  sc.updateMatrixWorld(true);
  out[`hall:${quality}`] = sceneHash(sc);
  t.dispose();
}
Object.assign(window, { __hashes: out });
document.getElementById('out')!.textContent = JSON.stringify(out, null, 1);
if (window.parent !== window) parent.postMessage({ source: 'ashen-dev', type: 'scene-hashes', hashes: out }, location.origin);
