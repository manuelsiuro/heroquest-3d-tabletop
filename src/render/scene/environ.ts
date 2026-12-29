// Surfaces of the dungeon, drawn on canvases at start-up: a paving pattern per
// room theme (four variants each, in one atlas), a wall texture per wall style,
// the marks scattered on floors (cracks, moss, soot…), rock and water.
// Everything is cached; call disposeEnviron() on teardown.

import * as THREE from 'three';
import { normalFromHeight } from '../materials';
import type { FloorKind, WallStyle } from '../biomes';
import { rng } from '../../lib/math';
import { makeCanvas } from '../canvas';
import { FLOORS, grass, sandy, turf } from './environFloors';
import { drawMarks } from './environMarks';
import { crack, grey, type Pen, rm, shade, speckle } from './environPen';
import { CLEAN_WALLS, WALLS } from './environWalls';

const textures: THREE.Texture[] = [];
const cache = new Map<string, THREE.Material>();
let anisotropy = 4;
export function setEnvironAnisotropy(n: number) {
  anisotropy = n;
}

function tex(c: HTMLCanvasElement, srgb: boolean, wrap = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = anisotropy;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  textures.push(t);
  return t;
}

// ---------------------------------------------------------------- floors

export interface FloorSet {
  material: THREE.MeshStandardMaterial;
  /** Tiles may be turned by quarter turns (false for patterns that run across tiles). */
  turn: boolean;
  /** The four variants are two dark and two light: tiles alternate like a chessboard. */
  checker: boolean;
  /** How uneven the tiles lie (0 polished … 1 rough). */
  rough: number;
}

/** A paving (a room theme's or a setting's): one material holding four variants (2×2 atlas). */
export function floorSet(theme: FloorKind, size = 256): FloorSet {
  const def = FLOORS[theme];
  const key = `floor:${theme}:${size}`;
  let m = cache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    const glow = Boolean(def.glow);
    const [col, c] = makeCanvas(size * 2);
    const [hgt, h] = makeCanvas(size * 2);
    const [rmc, mc] = makeCanvas(size * 2);
    const [emc, ec] = glow ? makeCanvas(size * 2) : [null, null];
    c.fillStyle = def.grout;
    c.fillRect(0, 0, size * 2, size * 2);
    h.fillStyle = '#000';
    h.fillRect(0, 0, size * 2, size * 2);
    mc.fillStyle = rm(0.97);
    mc.fillRect(0, 0, size * 2, size * 2);
    if (ec) {
      ec.fillStyle = '#000';
      ec.fillRect(0, 0, size * 2, size * 2);
    }
    for (let v = 0; v < 4; v++) {
      const p: Pen = { c, h, m: mc, e: ec, S: 256, r: rng(theme.length * 977 + theme.charCodeAt(0) * 31 + v * 7919) };
      const ox = (v % 2) * size;
      const oy = Math.floor(v / 2) * size;
      for (const ctx of [c, h, mc, ec]) {
        if (!ctx) continue;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.beginPath();
        ctx.rect(0, 0, size, size);
        ctx.clip();
        ctx.scale(size / 256, size / 256);
      }
      def.draw(p, def, v);
      speckle(p, 0.07, 0.16, def.relief ?? 0.6);
      for (const ctx of [c, h, mc, ec]) ctx?.restore();
    }
    const rmt = tex(rmc, false, false);
    m = new THREE.MeshStandardMaterial({
      map: tex(col, true, false),
      normalMap: tex(normalFromHeight(hgt, 3), false, false),
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: rmt,
      metalnessMap: rmt,
      roughness: 1,
      metalness: 1,
    });
    if (emc) {
      m.emissiveMap = tex(emc, true, false);
      m.emissive = new THREE.Color(0xffffff);
      m.emissiveIntensity = 1.6;
    }
    cache.set(key, m);
  }
  return { material: m, turn: def.turn, checker: !!def.checker, rough: def.uneven };
}

/** Lets an instanced mesh pick a cell of an n×n atlas through the `aCell` attribute (x, row from the bottom). */
export function atlas<M extends THREE.Material>(m: M, n: number): M {
  m.onBeforeCompile = (shader) => {
    const maps = ['MAP', 'NORMALMAP', 'ROUGHNESSMAP', 'METALNESSMAP', 'EMISSIVEMAP'];
    const vary = ['vMapUv', 'vNormalMapUv', 'vRoughnessMapUv', 'vMetalnessMapUv', 'vEmissiveMapUv'];
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n' +
          maps.map((d, i) => `#ifdef USE_${d}\n  ${vary[i]} = (clamp(${vary[i]}, 0.004, 0.996) + aCell) / ${n.toFixed(1)};\n#endif`).join('\n')
      );
  };
  m.customProgramCacheKey = () => `atlas${n}`;
  return m;
}

// ---------------------------------------------------------------- walls

/** A wall texture: 2 tiles wide, one wall high (the top of the canvas is the top of the wall). */
export function wallSet(style: WallStyle, stoneCol: string, size = 256): THREE.MeshStandardMaterial {
  const key = `wall:${style}:${stoneCol}:${size}`;
  let m = cache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (m) return m;
  const [col, c] = makeCanvas(size);
  const [hgt, h] = makeCanvas(size);
  const [rmc, mc] = makeCanvas(size);
  c.fillStyle = shade(stoneCol, 0.28);
  c.fillRect(0, 0, size, size);
  h.fillStyle = '#1c1c1c';
  h.fillRect(0, 0, size, size);
  mc.fillStyle = rm(0.97);
  mc.fillRect(0, 0, size, size);
  for (const ctx of [c, h, mc]) ctx.scale(size / 256, size / 256);
  const p: Pen = { c, h, m: mc, e: null, S: 256, r: rng(style.length * 613 + style.charCodeAt(1) * 17 + stoneCol.charCodeAt(2)) };
  WALLS[style](p, stoneCol);
  speckle(p, 0.08, 0.2, 0.7);
  if (!CLEAN_WALLS.has(style)) {
    // soot under the ceiling, damp at the foot
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(8,6,5,0.4)');
    g.addColorStop(0.45, 'rgba(8,6,5,0)');
    g.addColorStop(1, 'rgba(20,24,16,0.3)');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  }
  const rmt = tex(rmc, false);
  m = new THREE.MeshStandardMaterial({
    map: tex(col, true),
    normalMap: tex(normalFromHeight(hgt, 4), false),
    roughnessMap: rmt,
    metalnessMap: rmt,
    roughness: 1,
    metalness: 1,
  });
  cache.set(key, m);
  return m;
}

// ---------------------------------------------------------------- floor marks

/** Sixteen floor marks in a 4×4 atlas, drawn with alpha. */
export function marksMaterial(): THREE.MeshStandardMaterial {
  const hit = cache.get('marks') as THREE.MeshStandardMaterial | undefined;
  if (hit) return hit;
  const t = tex(drawMarks(), true, false);
  const m = new THREE.MeshStandardMaterial({
    map: t,
    roughness: 0.95,
    metalness: 0,
    // blended, yet drawn with the opaque floor so pits can still cut through it
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  cache.set('marks', m);
  return m;
}

// ---------------------------------------------------------------- rock and water

/** Faceted rock for outside the map; `glow` adds lit seams. */
export function rockMaterial(color: string, glow?: string): THREE.MeshStandardMaterial {
  const key = `rock:${color}:${glow ?? ''}`;
  const hit = cache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (hit) return hit;
  const S = 128;
  const [col, c] = makeCanvas(S);
  const [hgt, h] = makeCanvas(S);
  const [, mc] = makeCanvas(S);
  c.fillStyle = shade(color, 1);
  c.fillRect(0, 0, S, S);
  h.fillStyle = grey(140);
  h.fillRect(0, 0, S, S);
  mc.fillStyle = rm(0.95);
  mc.fillRect(0, 0, S, S);
  const p: Pen = { c, h, m: mc, e: null, S, r: rng(color.charCodeAt(1) * 331 + 5) };
  speckle(p, 0.12, 0.3, 0.9);
  for (let i = 0; i < 8; i++) crack(p, p.r() * S, p.r() * S, 30 + p.r() * 40, 6, 1.4);
  const m = new THREE.MeshStandardMaterial({
    map: tex(col, true),
    normalMap: tex(normalFromHeight(hgt, 3), false),
    roughness: 0.95,
    metalness: 0,
    flatShading: true,
  });
  if (glow) {
    const [emc, e] = makeCanvas(S);
    e.fillStyle = '#000';
    e.fillRect(0, 0, S, S);
    e.lineCap = 'round';
    const r = rng(77);
    for (let i = 0; i < 5; i++) {
      let x = r() * S;
      let y = r() * S;
      let a = r() * Math.PI * 2;
      e.strokeStyle = glow;
      e.shadowColor = glow;
      e.shadowBlur = 6;
      e.lineWidth = 1.6;
      e.beginPath();
      e.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        a += (r() - 0.5) * 1.4;
        x += Math.cos(a) * 9;
        y += Math.sin(a) * 9;
        e.lineTo(x, y);
      }
      e.stroke();
    }
    m.emissiveMap = tex(emc, true);
    m.emissive = new THREE.Color(0xffffff);
    m.emissiveIntensity = 1.4;
  }
  cache.set(key, m);
  return m;
}

/** Dark night earth for outside a churchyard: soil, grass in clumps, leaf litter (tiles every 2 units). */
export function earthMaterial(color: string, living = false): THREE.MeshStandardMaterial {
  const key = `earth:${color}:${living}`;
  const hit = cache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (hit) return hit;
  const S = 256;
  const [col, c] = makeCanvas(S);
  const [hgt, h] = makeCanvas(S);
  const [, mc] = makeCanvas(S);
  const p: Pen = { c, h, m: mc, e: null, S, r: rng(color.charCodeAt(2) * 91 + 3) };
  if (living) turf(p, { ...FLOORS.meadow, base: color, alt: shade(color, 1.12), grout: shade(color, 0.8) }, 1);
  else grass(p, { ...FLOORS.grass, base: color, alt: shade(color, 1.25) }, 2);
  speckle(p, 0.06, 0.2, 0.8);
  const m = new THREE.MeshStandardMaterial({
    map: tex(col, true),
    normalMap: tex(normalFromHeight(hgt, 3), false),
    roughness: 0.97,
    metalness: 0,
  });
  cache.set(key, m);
  return m;
}

/** Loose sand, pale: whoever wears it brings its colour (tiles every 2 units). */
export function sandMaterial(): THREE.MeshStandardMaterial {
  const hit = cache.get('sand') as THREE.MeshStandardMaterial | undefined;
  if (hit) return hit;
  const S = 256;
  const [col, c] = makeCanvas(S);
  const [hgt, h] = makeCanvas(S);
  const [, mc] = makeCanvas(S);
  sandy({ c, h, m: mc, e: null, S, r: rng(619) }, { ...FLOORS.sand, base: '#b4b2ac', alt: '#c0beb8', grout: '#9a9892' }, 1);
  const m = new THREE.MeshStandardMaterial({ map: tex(col, true), normalMap: tex(normalFromHeight(hgt, 3), false), roughness: 0.96, metalness: 0 });
  cache.set('sand', m);
  return m;
}

/** Shallow standing water: a dark, glossy sheet with slow ripples (move `normalMap.offset`). */
export function waterMaterial(): THREE.MeshStandardMaterial {
  const hit = cache.get('water') as THREE.MeshStandardMaterial | undefined;
  if (hit) return hit;
  const S = 128;
  const [hgt, h] = makeCanvas(S);
  h.fillStyle = grey(128);
  h.fillRect(0, 0, S, S);
  const r = rng(4711);
  for (let i = 0; i < 26; i++) {
    const x = r() * S;
    const y = r() * S;
    const rr = 8 + r() * 22;
    for (const [ox, oy] of [
      [0, 0],
      [S, 0],
      [-S, 0],
      [0, S],
      [0, -S],
    ]) {
      const g = h.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
      g.addColorStop(0, grey(r() > 0.5 ? 235 : 30, 0.45));
      g.addColorStop(1, grey(128, 0));
      h.fillStyle = g;
      h.beginPath();
      h.arc(x + ox, y + oy, rr, 0, Math.PI * 2);
      h.fill();
    }
  }
  const m = new THREE.MeshStandardMaterial({
    color: 0x1a3236,
    normalMap: tex(normalFromHeight(hgt, 1.6), false),
    normalScale: new THREE.Vector2(0.5, 0.5),
    // (glossier, a lantern over it is a white hole)
    roughness: 0.2,
    envMapIntensity: 0.4,
    metalness: 0,
    opacity: 0.6,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
  });
  cache.set('water', m);
  return m;
}

export function disposeEnviron() {
  textures.forEach((t) => t.dispose());
  textures.length = 0;
  cache.forEach((m) => m.dispose());
  cache.clear();
}
