// The material keys of the model kit (kit.ts). A Kit part names its material by key. Textured ones
// (stone, wood, iron, glass, punch, `cloth|#hex`...) resolve to a shared material (`mat`). Small painted
// and glowing details (wax, gold, ember, `leather|#hex`, `paint|#hex|rough|metal`, `glow|#hex|intensity`)
// have none of their own: the Kit bakes their colour into the vertices of one of three shared materials
// (`retint`), so they merge into one draw call per family.

import * as THREE from 'three';
import { boneMaterial, clothMaterial, metalMaterial, normalFromHeight, radialTexture, stoneMaterial, wallMaterial, woodMaterial } from '../materials';
import { rng } from '../../lib/math';
import { canvasTexture, makeCanvas } from '../canvas';
import { cachedMat, cachedTex, ownTex } from './kitCache';

/** Soft radial glow sprite texture (cached per colour). */
export function glowTex(inner: string): THREE.Texture {
  return cachedTex(`glow:${inner}`, () => radialTexture(inner, 'rgba(0,0,0,0)', 64));
}

const NAMED: Record<string, () => THREE.Material> = {
  'sp:rust': rustMaterial,
  'sp:carved': carvedMaterial,
  stone: () => stoneMaterial('#77736c'),
  stoneDark: () => stoneMaterial('#45414a'),
  stoneBlack: () => stoneMaterial('#2d2a30'),
  stoneWarm: () => stoneMaterial('#86796a'),
  stonePale: () => stoneMaterial('#9b958a'),
  wall: () => wallMaterial(),
  wood: () => woodMaterial('dark'),
  woodLight: () => woodMaterial('light'),
  woodRed: () => woodMaterial('red'),
  iron: () => metalMaterial('iron'),
  blackiron: () => metalMaterial('blackiron'),
  steel: () => metalMaterial('steel'),
  bronze: () => metalMaterial('bronze'),
  bone: () => boneMaterial(),
  rope: () => clothMaterial('#7a5e3c'),
  glass: () =>
    cachedMat(
      'glass',
      () =>
        new THREE.MeshStandardMaterial({
          color: '#cfe6ff',
          roughness: 0.06,
          metalness: 0.1,
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
        })
    ),
  water: () =>
    cachedMat(
      'water',
      () =>
        new THREE.MeshStandardMaterial({
          color: '#16252b',
          roughness: 0.04,
          metalness: 0.15,
          transparent: true,
          opacity: 0.92,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
    ),
  coins: () =>
    cachedMat(
      'coins',
      () =>
        new THREE.MeshStandardMaterial({
          color: '#e2b04a',
          metalness: 1,
          roughness: 0.28,
          emissive: new THREE.Color('#ff9d2e'),
          emissiveIntensity: 0.45,
        })
    ),
  mapSheet: () =>
    cachedMat('mapSheet', () => new THREE.MeshStandardMaterial({ map: mapTexture(), roughness: 0.9, side: THREE.DoubleSide })),
  pitStone: () => {
    const base = stoneMaterial('#6a645c');
    return cachedMat(
      'pitStone',
      () =>
        new THREE.MeshStandardMaterial({
          map: base.map,
          normalMap: base.normalMap,
          vertexColors: true,
          roughness: 0.95,
          metalness: 0,
        })
    );
  },
  tint: () => cachedMat('tint', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 })),
  tintm: () => cachedMat('tintm', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.85 })),
  tglow: () => cachedMat('tglow', () => new THREE.MeshBasicMaterial({ vertexColors: true })),
  /** The dark earth round a pit. */
  earth: () => cachedMat('earth', () => new THREE.MeshBasicMaterial({ color: '#040302' })),
  punch: () =>
    cachedMat(
      'punch',
      () =>
        new THREE.ShaderMaterial({
          vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `void main(){
  #ifdef USE_REVERSED_DEPTH_BUFFER
  gl_FragDepth = 0.0;
  #else
  gl_FragDepth = 1.0;
  #endif
  gl_FragColor = vec4(0.0);
}`,
          colorWrite: false,
          depthWrite: true,
          depthTest: true,
          depthFunc: THREE.AlwaysDepth,
        })
    ),
};

/** Pitted, flaking rust over dark iron. */
function rustMaterial(): THREE.MeshStandardMaterial {
  return cachedMat('sp:rust', () => {
    const size = 128;
    const r = rng(7771);
    const [col, c] = makeCanvas(size);
    const [hgt, h] = makeCanvas(size);
    c.fillStyle = '#3b3330';
    c.fillRect(0, 0, size, size);
    h.fillStyle = '#808080';
    h.fillRect(0, 0, size, size);
    for (let i = 0; i < 80; i++) {
      const x = r() * size;
      const y = r() * size;
      const rad = 4 + r() * 16;
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, r() > 0.5 ? 'rgba(156,74,30,0.8)' : 'rgba(112,54,26,0.75)');
      g.addColorStop(1, 'rgba(112,54,26,0)');
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      const hg = h.createRadialGradient(x, y, 0, x, y, rad);
      hg.addColorStop(0, 'rgba(190,190,190,0.6)');
      hg.addColorStop(1, 'rgba(128,128,128,0)');
      h.fillStyle = hg;
      h.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(120,58,24,${0.15 + r() * 0.3})`;
      c.fillRect(r() * size, r() * size, 1 + r() * 2, 8 + r() * 30);
    }
    for (let i = 0; i < 700; i++) {
      const x = r() * size;
      const y = r() * size;
      const s = 1 + r() * 2;
      c.fillStyle = `rgba(20,12,8,${r() * 0.5})`;
      c.fillRect(x, y, s, s);
      h.fillStyle = `rgba(40,40,40,${r() * 0.6})`;
      h.fillRect(x, y, s, s);
    }
    const map = cachedTex('sp:rust:map', () => canvasTexture(col, { wrap: true, anisotropy: 4 }));
    const nrm = cachedTex('sp:rust:nrm', () => canvasTexture(normalFromHeight(hgt, 2.4), { srgb: false, wrap: true }));
    return new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughness: 0.8, metalness: 0.38 });
  });
}

/** Pale carved stone for figures: the props stone with its pitting calmed so the shapes read. */
function carvedMaterial(): THREE.MeshStandardMaterial {
  return cachedMat('sp:carved', () => {
    const m = (mat('stonePale') as THREE.MeshStandardMaterial).clone();
    m.normalScale = new THREE.Vector2(0.18, 0.18);
    m.color = new THREE.Color('#d8ccb4');
    m.roughness = 0.82;
    return m;
  });
}

/** The shared material of a built part's key: a NAMED key, `cloth|#hex` or `stone|#hex`. */
export function mat(key: string): THREE.Material {
  const f = NAMED[key];
  if (f) return f();
  const [kind, color] = key.split('|');
  if (kind === 'cloth') return clothMaterial(color);
  if (kind === 'stone') return stoneMaterial(color);
  throw new Error(`unknown prop material ${key}`);
}

/** Box-projection scale (texture repeats per unit) of a textured material key. */
export function defaultUV(key: string): number {
  if (key.startsWith('wood')) return 1.1;
  if (key.startsWith('stone') || key === 'pitStone') return 1.5;
  if (key === 'wall') return 0.5;
  if (key.startsWith('cloth') || key === 'rope') return 3;
  return 2;
}

/** Keys of the glowing, transparent and depth-only materials: no shadows cast or received. */
export const NO_SHADOW = /^(glass|water|punch|earth|mapSheet|coins|tglow)/;

const TINTS: Record<string, string> = {
  wax: '#e6d8b8',
  waxRed: '#7a1c1c',
  parchment: '#cdb98e',
  pages: '#d8c9a2',
  soot: '#0c0a09',
  void: '#030303',
  ale: '#3b230e',
  blood: '#3e0707',
  coal: '#17110e',
};
const TINTS_METAL: Record<string, string> = { gold: '#e2b04a', blade: '#b4bac2' };
const GLOWS: Record<string, [string, number]> = {
  ember: ['#ff7a2a', 2.4],
  emberDim: ['#ff5a1a', 1.2],
  emberHot: ['#ffb347', 3],
};

function lin(hex: string, k = 1): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r * k, c.g * k, c.b * k];
}

/** The family and vertex colour of a painted or glowing detail's key; null for a textured one. */
export function retint(key: string): ['tint' | 'tintm' | 'tglow', [number, number, number]] | null {
  if (TINTS[key]) return ['tint', lin(TINTS[key])];
  if (TINTS_METAL[key]) return ['tintm', lin(TINTS_METAL[key])];
  if (GLOWS[key]) return ['tglow', lin(GLOWS[key][0], GLOWS[key][1])];
  const [kind, a, b, c] = key.split('|');
  if (kind === 'paint') return [c && Number(c) > 0.5 ? 'tintm' : 'tint', lin(a)];
  if (kind === 'leather') return ['tint', lin(a, 0.9)];
  if (kind === 'glow') return ['tglow', lin(a, (b ? Number(b) : 2.5) * 0.9)];
  return null;
}

/** The parchment map lying on tables. */
function mapTexture(): THREE.Texture {
  return ownTex('mapSheet', 256, (c, s) => {
    const r = rng(777);
    const g = c.createRadialGradient(s / 2, s / 2, s * 0.1, s / 2, s / 2, s * 0.75);
    g.addColorStop(0, '#dcc89a');
    g.addColorStop(1, '#9e8458');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = `rgba(80,50,20,${r() * 0.08})`;
      c.fillRect(r() * s, r() * s, 2, 2);
    }
    c.strokeStyle = 'rgba(60,34,16,0.85)';
    c.lineWidth = 2;
    const rooms: Array<[number, number, number, number]> = [];
    for (let i = 0; i < 6; i++) {
      const w = 30 + r() * 40;
      const h = 24 + r() * 36;
      const x = 18 + r() * (s - w - 36);
      const y = 18 + r() * (s - h - 36);
      rooms.push([x, y, w, h]);
      c.strokeRect(x, y, w, h);
    }
    c.lineWidth = 1.5;
    c.setLineDash([4, 3]);
    for (let i = 1; i < rooms.length; i++) {
      const [ax, ay, aw, ah] = rooms[i - 1];
      const [bx, by, bw, bh] = rooms[i];
      c.beginPath();
      c.moveTo(ax + aw / 2, ay + ah / 2);
      c.lineTo(bx + bw / 2, ay + ah / 2);
      c.lineTo(bx + bw / 2, by + bh / 2);
      c.stroke();
    }
    c.setLineDash([]);
    c.strokeStyle = 'rgba(140,20,10,0.9)';
    c.lineWidth = 3;
    const [tx, ty, tw, th] = rooms[rooms.length - 1];
    c.beginPath();
    c.moveTo(tx + tw / 2 - 7, ty + th / 2 - 7);
    c.lineTo(tx + tw / 2 + 7, ty + th / 2 + 7);
    c.moveTo(tx + tw / 2 + 7, ty + th / 2 - 7);
    c.lineTo(tx + tw / 2 - 7, ty + th / 2 + 7);
    c.stroke();
    // compass flourish
    c.strokeStyle = 'rgba(60,34,16,0.7)';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(s - 34, s - 34, 16, 0, Math.PI * 2);
    c.moveTo(s - 34, s - 56);
    c.lineTo(s - 34, s - 12);
    c.moveTo(s - 56, s - 34);
    c.lineTo(s - 12, s - 34);
    c.stroke();
    // burnt edges
    const e = c.createRadialGradient(s / 2, s / 2, s * 0.38, s / 2, s / 2, s * 0.72);
    e.addColorStop(0, 'rgba(40,20,5,0)');
    e.addColorStop(1, 'rgba(40,20,5,0.75)');
    c.fillStyle = e;
    c.fillRect(0, 0, s, s);
  });
}
