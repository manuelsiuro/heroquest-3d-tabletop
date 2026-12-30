// Shared procedural materials. Every texture is drawn on a canvas at start-up
// (no image files), with a normal map derived from a height field, so stone,
// wood, metal and cloth catch the torchlight. Materials are cached and shared:
// never dispose one from a model; call disposeMaterials() on teardown.

import * as THREE from 'three';
import { rng } from '../lib/math';
import { canvasTexture, makeCanvas, radialCanvas, roundRect } from './canvas';

let anisotropy = 4;
export function setAnisotropy(n: number) {
  anisotropy = n;
}

const textures: THREE.Texture[] = [];
const cache = new Map<string, THREE.Material>();

/** The material kept under `key`, made on its first use; freed by disposeMaterials. */
export function shared(key: string, make: () => THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  let m = cache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) cache.set(key, (m = make()));
  return m;
}

/** A tiling texture of a canvas, freed by disposeMaterials. */
function tex(c: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const t = canvasTexture(c, { srgb, wrap: true, anisotropy });
  textures.push(t);
  return t;
}

/** Normal map from a grey height canvas (Sobel), tiling-safe. */
export function normalFromHeight(h: HTMLCanvasElement, strength = 2.2): HTMLCanvasElement {
  const size = h.width;
  const src = h.getContext('2d')!.getImageData(0, 0, size, size).data;
  const [out, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const H = (x: number, y: number) => src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx =
        (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x - 1, y) - H(x - 1, y + 1)) * strength;
      const dy =
        (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x, y - 1) - H(x + 1, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / len) * 0.5 * 255 + 127;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function noise(ctx: CanvasRenderingContext2D, size: number, r: () => number, alpha: number, dark: boolean, count = 1600) {
  for (let i = 0; i < count; i++) {
    const v = Math.floor(r() * 255);
    ctx.fillStyle = dark ? `rgba(0,0,0,${alpha * r()})` : `rgba(${v},${v},${v},${alpha})`;
    const s = 1 + r() * 2.5;
    ctx.fillRect(r() * size, r() * size, s, s);
  }
}

// ---------------------------------------------------------------- floor stones

// The title screen and the dev pages use these; the game board paves with scene/environ's floorSet.
const FLOOR_TINT = {
  crypt: ['#5c5f63', '#4b4e53'],
  hall: ['#7d6a52', '#6c5a44'],
  throne: ['#3f3a44', '#332f38'],
} satisfies Record<string, [string, string]>;

export type FloorTheme = keyof typeof FLOOR_TINT;

/** One flagstone tile texture (colour + height) per theme; 1 tile = 1 texture repeat. */
export function floorMaterial(theme: FloorTheme): THREE.MeshStandardMaterial {
  const key = `floor:${theme}`;
  const hit = cache.get(key);
  if (hit) return hit as THREE.MeshStandardMaterial;
  const size = 256;
  const r = rng(theme.length * 977 + theme.charCodeAt(0));
  const [col, c] = makeCanvas(size);
  const [hgt, hc] = makeCanvas(size);
  const [base, alt] = FLOOR_TINT[theme];
  c.fillStyle = '#1b1714';
  c.fillRect(0, 0, size, size);
  hc.fillStyle = '#000';
  hc.fillRect(0, 0, size, size);
  // 2×2 irregular flagstones per tile
  const cut = 0.5 + (r() - 0.5) * 0.12;
  const stones: Array<[number, number, number, number]> = [
    [0, 0, cut, 0.5],
    [cut, 0, 1 - cut, 0.5],
    [0, 0.5, 1 - cut, 0.5],
    [1 - cut, 0.5, cut, 0.5],
  ];
  const g = 5;
  for (const [sx, sy, sw, sh] of stones) {
    const x = sx * size + g / 2;
    const y = sy * size + g / 2;
    const w = sw * size - g;
    const h = sh * size - g;
    const grad = c.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, r() > 0.5 ? base : alt);
    grad.addColorStop(1, r() > 0.5 ? alt : base);
    c.fillStyle = grad;
    roundRect(c, x, y, w, h, 7);
    c.fill();
    const hg = hc.createRadialGradient(x + w / 2, y + h / 2, 4, x + w / 2, y + h / 2, Math.max(w, h) * 0.75);
    hg.addColorStop(0, '#d8d8d8');
    hg.addColorStop(0.8, '#b0b0b0');
    hg.addColorStop(1, '#606060');
    hc.fillStyle = hg;
    roundRect(hc, x, y, w, h, 7);
    hc.fill();
  }
  noise(c, size, r, 0.08, false, 2500);
  noise(c, size, r, 0.18, true, 900);
  noise(hc, size, r, 0.12, true, 1400);
  // cracks
  c.strokeStyle = 'rgba(20,16,12,0.55)';
  hc.strokeStyle = 'rgba(0,0,0,0.8)';
  for (let i = 0; i < 4; i++) {
    let x = r() * size;
    let y = r() * size;
    c.beginPath();
    hc.beginPath();
    c.moveTo(x, y);
    hc.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += (r() - 0.5) * 40;
      y += (r() - 0.5) * 40;
      c.lineTo(x, y);
      hc.lineTo(x, y);
    }
    c.lineWidth = hc.lineWidth = 1.2;
    c.stroke();
    hc.stroke();
  }
  const m = new THREE.MeshStandardMaterial({
    map: tex(col, true),
    normalMap: tex(normalFromHeight(hgt, 3), false),
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.86,
    metalness: 0.02,
  });
  cache.set(key, m);
  return m;
}

// ---------------------------------------------------------------- wall blocks

/** Ashlar stone blocks, meant for walls in world UVs (1 unit = 0.5 repeat). */
export function wallMaterial(): THREE.MeshStandardMaterial {
  const hit = cache.get('wall');
  if (hit) return hit as THREE.MeshStandardMaterial;
  const size = 256;
  const r = rng(4242);
  const [col, c] = makeCanvas(size);
  const [hgt, hc] = makeCanvas(size);
  c.fillStyle = '#2a2622';
  c.fillRect(0, 0, size, size);
  hc.fillStyle = '#202020';
  hc.fillRect(0, 0, size, size);
  const rows = 4;
  const rh = size / rows;
  for (let row = 0; row < rows; row++) {
    let x = row % 2 ? -rh * 0.7 : 0;
    while (x < size) {
      const w = rh * (1.2 + r() * 0.9);
      const v = 70 + Math.floor(r() * 30);
      c.fillStyle = `rgb(${v + 8},${v + 3},${v - 4})`;
      roundRect(c, x + 2, row * rh + 2, w - 4, rh - 4, 4);
      c.fill();
      const hv = 170 + Math.floor(r() * 60);
      hc.fillStyle = `rgb(${hv},${hv},${hv})`;
      roundRect(hc, x + 2, row * rh + 2, w - 4, rh - 4, 6);
      hc.fill();
      // wrap the block for seamless tiling
      if (x + w > size) {
        c.fillStyle = `rgb(${v + 8},${v + 3},${v - 4})`;
        roundRect(c, x - size + 2, row * rh + 2, w - 4, rh - 4, 4);
        c.fill();
        hc.fillStyle = `rgb(${hv},${hv},${hv})`;
        roundRect(hc, x - size + 2, row * rh + 2, w - 4, rh - 4, 6);
        hc.fill();
      }
      x += w;
    }
  }
  noise(c, size, r, 0.1, false, 3000);
  noise(c, size, r, 0.25, true, 1200);
  noise(hc, size, r, 0.2, true, 2000);
  // soot towards the top, moss at the foot
  const soot = c.createLinearGradient(0, 0, 0, size);
  soot.addColorStop(0, 'rgba(10,8,6,0.35)');
  soot.addColorStop(0.5, 'rgba(10,8,6,0)');
  soot.addColorStop(1, 'rgba(40,52,30,0.18)');
  c.fillStyle = soot;
  c.fillRect(0, 0, size, size);
  const m = new THREE.MeshStandardMaterial({
    map: tex(col, true),
    normalMap: tex(normalFromHeight(hgt, 4), false),
    roughness: 0.92,
    metalness: 0.02,
  });
  cache.set('wall', m);
  return m;
}

// ---------------------------------------------------------------- generic surfaces

function surface(
  key: string,
  draw: (c: CanvasRenderingContext2D, h: CanvasRenderingContext2D, size: number, r: () => number) => void,
  params: THREE.MeshStandardMaterialParameters,
  normalStrength = 2
): THREE.MeshStandardMaterial {
  const hit = cache.get(key);
  if (hit) return hit as THREE.MeshStandardMaterial;
  const size = 128;
  const [col, c] = makeCanvas(size);
  const [hgt, hc] = makeCanvas(size);
  draw(c, hc, size, rng(key.length * 131 + key.charCodeAt(1)));
  const m = new THREE.MeshStandardMaterial({
    map: tex(col, true),
    normalMap: tex(normalFromHeight(hgt, normalStrength), false),
    ...params,
  });
  cache.set(key, m);
  return m;
}

/** Wood planks / grain. */
export function woodMaterial(tone: 'dark' | 'light' | 'red' = 'dark'): THREE.MeshStandardMaterial {
  const base = { dark: [74, 50, 32], light: [128, 94, 60], red: [104, 52, 36] }[tone];
  return surface(
    `wood:${tone}`,
    (c, h, size, r) => {
      c.fillStyle = `rgb(${base.join(',')})`;
      c.fillRect(0, 0, size, size);
      h.fillStyle = '#888';
      h.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 2) {
        const k = Math.sin(y * 0.35 + r() * 0.4) * 12 + (r() - 0.5) * 10;
        c.fillStyle = `rgba(${base[0] + k},${base[1] + k * 0.7},${base[2] + k * 0.5},0.6)`;
        c.fillRect(0, y, size, 2);
        const hv = 128 + k * 3;
        h.fillStyle = `rgb(${hv},${hv},${hv})`;
        h.fillRect(0, y, size, 2);
      }
      // plank seams
      for (let x = 0; x < size; x += size / 4) {
        c.fillStyle = 'rgba(20,12,6,0.8)';
        c.fillRect(x, 0, 2, size);
        h.fillStyle = '#111';
        h.fillRect(x, 0, 2, size);
      }
      noise(c, size, r, 0.15, true, 300);
    },
    { roughness: 0.72, metalness: 0.02 },
    1.6
  );
}

/** What a house in the vale is roofed and walled with: straw thatch, slate, or limewashed daub. */
export function houseMaterial(kind: 'thatch' | 'slate' | 'daub'): THREE.MeshStandardMaterial {
  const base = { thatch: '#a08448', slate: '#4e5a64', daub: '#cbbd9c' }[kind];
  return surface(
    `house:${kind}`,
    (c, h, size, r) => {
      c.fillStyle = base;
      c.fillRect(0, 0, size, size);
      h.fillStyle = '#808080';
      h.fillRect(0, 0, size, size);
      if (kind === 'thatch') {
        for (let i = 0; i < 2600; i++) {
          const [x, y, len, k] = [r() * size, r() * size, 8 + r() * 22, r()];
          c.strokeStyle = k < 0.5 ? `rgba(70,52,24,${0.2 + r() * 0.4})` : `rgba(222,196,128,${0.2 + r() * 0.45})`;
          h.strokeStyle = k < 0.5 ? 'rgba(30,30,30,0.5)' : 'rgba(230,230,230,0.5)';
          for (const g of [c, h]) {
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(x + (r() - 0.5) * 4, y + len);
            g.stroke();
          }
        }
        // the courses' cut edges
        for (let y = 0; y < size; y += size / 4) {
          c.fillStyle = 'rgba(48,34,14,0.45)';
          c.fillRect(0, y, size, 3);
          h.fillStyle = '#222';
          h.fillRect(0, y, size, 3);
        }
      } else if (kind === 'slate') {
        const rows = 8;
        const s = size / rows;
        for (let j = 0; j < rows; j++)
          for (let i = -1; i < rows; i++) {
            const x = i * s + (j % 2) * (s / 2);
            const k = 0.75 + r() * 0.5;
            c.fillStyle = `rgb(${(78 * k) | 0},${(90 * k) | 0},${(100 * k) | 0})`;
            c.fillRect(x + 1, j * s, s - 2, s - 2);
            const g = h.createLinearGradient(0, j * s, 0, j * s + s);
            g.addColorStop(0, '#404040');
            g.addColorStop(1, '#e8e8e8');
            h.fillStyle = g;
            h.fillRect(x + 1, j * s, s - 2, s - 2);
          }
      } else noise(h, size, r, 0.25, true, 900);
      noise(c, size, r, 0.12, true, 500);
    },
    { roughness: 0.92, metalness: 0 },
    2
  );
}

/** Forged metal with hammer marks. */
export function metalMaterial(kind: 'iron' | 'steel' | 'bronze' | 'gold' | 'blackiron' = 'iron'): THREE.MeshStandardMaterial {
  const p = {
    iron: { c: [118, 118, 122], rough: 0.42, metal: 0.85 },
    steel: { c: [190, 194, 200], rough: 0.26, metal: 0.95 },
    bronze: { c: [176, 120, 62], rough: 0.36, metal: 0.9 },
    gold: { c: [222, 176, 72], rough: 0.24, metal: 1 },
    blackiron: { c: [52, 50, 54], rough: 0.5, metal: 0.8 },
  }[kind];
  return surface(
    `metal:${kind}`,
    (c, h, size, r) => {
      c.fillStyle = `rgb(${p.c.join(',')})`;
      c.fillRect(0, 0, size, size);
      h.fillStyle = '#909090';
      h.fillRect(0, 0, size, size);
      for (let i = 0; i < 90; i++) {
        const x = r() * size;
        const y = r() * size;
        const rad = 3 + r() * 7;
        const g = h.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, '#6a6a6a');
        g.addColorStop(1, 'rgba(144,144,144,0)');
        h.fillStyle = g;
        h.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      noise(c, size, r, 0.12, true, 500);
      for (let i = 0; i < 40; i++) {
        c.strokeStyle = `rgba(255,255,255,${0.04 + r() * 0.05})`;
        c.beginPath();
        const y = r() * size;
        c.moveTo(0, y);
        c.lineTo(size, y + (r() - 0.5) * 10);
        c.stroke();
      }
    },
    { roughness: p.rough, metalness: p.metal },
    1.2
  );
}

/** Woven cloth tinted with `color` (hex string). */
export function clothMaterial(color: string): THREE.MeshStandardMaterial {
  return surface(
    `cloth:${color}`,
    (c, h, size, r) => {
      c.fillStyle = color;
      c.fillRect(0, 0, size, size);
      h.fillStyle = '#808080';
      h.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 2) {
        for (let x = 0; x < size; x += 2) {
          const on = (x / 2 + y / 2) % 2 === 0;
          c.fillStyle = on ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
          c.fillRect(x, y, 2, 2);
          h.fillStyle = on ? '#9a9a9a' : '#6a6a6a';
          h.fillRect(x, y, 2, 2);
        }
      }
      noise(c, size, r, 0.08, true, 400);
    },
    { roughness: 0.95, metalness: 0 },
    0.8
  );
}

/** Leather with creases. */
export function leatherMaterial(color = '#5a3a22'): THREE.MeshStandardMaterial {
  return surface(
    `leather:${color}`,
    (c, h, size, r) => {
      c.fillStyle = color;
      c.fillRect(0, 0, size, size);
      h.fillStyle = '#888';
      h.fillRect(0, 0, size, size);
      for (let i = 0; i < 60; i++) {
        h.strokeStyle = 'rgba(40,40,40,0.5)';
        c.strokeStyle = 'rgba(0,0,0,0.12)';
        const x = r() * size;
        const y = r() * size;
        h.beginPath();
        c.beginPath();
        h.moveTo(x, y);
        c.moveTo(x, y);
        const ex = x + (r() - 0.5) * 30;
        const ey = y + (r() - 0.5) * 30;
        h.lineTo(ex, ey);
        c.lineTo(ex, ey);
        h.stroke();
        c.stroke();
      }
      noise(c, size, r, 0.1, true, 600);
    },
    { roughness: 0.68, metalness: 0.02 },
    1.4
  );
}

/** Rough natural stone (props, statues, the sentinel). */
export function stoneMaterial(color = '#77736c'): THREE.MeshStandardMaterial {
  return surface(
    `stone:${color}`,
    (c, h, size, r) => {
      c.fillStyle = color;
      c.fillRect(0, 0, size, size);
      h.fillStyle = '#888';
      h.fillRect(0, 0, size, size);
      noise(c, size, r, 0.12, false, 1500);
      noise(c, size, r, 0.25, true, 800);
      noise(h, size, r, 0.3, true, 1500);
      noise(h, size, r, 0.2, false, 1000);
    },
    { roughness: 0.9, metalness: 0.02 },
    2.5
  );
}

/** The furrowed bark of a very old tree, pale: whoever wears it brings its colour (vertex colours). Its grain runs up. */
export function barkMaterial(): THREE.MeshStandardMaterial {
  return surface(
    'bark',
    (c, h, size, r) => {
      c.fillStyle = '#c4beb4';
      c.fillRect(0, 0, size, size);
      h.fillStyle = '#a0a0a0';
      h.fillRect(0, 0, size, size);
      for (let i = 0; i < 90; i++) {
        const [x, y, len, wide] = [r() * size, r() * size, size * (0.2 + r() * 0.5), 1 + r() * 4];
        for (const oy of [0, -size]) {
          c.strokeStyle = `rgba(30,24,18,${0.25 + r() * 0.35})`;
          h.strokeStyle = 'rgba(10,10,10,0.75)';
          for (const g of [c, h]) {
            g.lineWidth = wide;
            g.beginPath();
            g.moveTo(x, y + oy);
            g.bezierCurveTo(x + (r() - 0.5) * 14, y + oy + len * 0.3, x + (r() - 0.5) * 14, y + oy + len * 0.7, x + (r() - 0.5) * 8, y + oy + len);
            g.stroke();
          }
        }
      }
      noise(c, size, r, 0.14, true, 700);
    },
    { roughness: 0.96, metalness: 0 },
    3
  );
}

/** Old bone, slightly glossy. */
export function boneMaterial(): THREE.MeshStandardMaterial {
  return surface(
    'bone',
    (c, h, size, r) => {
      c.fillStyle = '#d8cfb4';
      c.fillRect(0, 0, size, size);
      h.fillStyle = '#909090';
      h.fillRect(0, 0, size, size);
      noise(c, size, r, 0.18, true, 700);
      noise(h, size, r, 0.2, true, 900);
    },
    { roughness: 0.6, metalness: 0 },
    1.5
  );
}

/** Self-lit material for flames, runes, eyes and magic (pairs with bloom). */
export function glowMaterial(color: string | number, intensity = 2.5): THREE.MeshStandardMaterial {
  const make = () =>
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(color).multiplyScalar(0.4),
      emissive: new THREE.Color(color),
      emissiveIntensity: intensity,
      roughness: 0.4,
      metalness: 0,
    });
  return shared(`glow:${color}:${intensity}`, make);
}

/** Plain painted colour (for small details where a texture would be wasted). */
export function paintMaterial(color: string, roughness = 0.6, metalness = 0): THREE.MeshStandardMaterial {
  return shared(`paint:${color}:${roughness}:${metalness}`, () => new THREE.MeshStandardMaterial({ color, roughness, metalness }));
}

/** The plain soft white dot, shared: the air of every board, smoke and shades all draw with it. */
let softDot: THREE.CanvasTexture | null = null;

/** A soft radial sprite texture (contact shadows, glows, particles); with no arguments, the shared white dot. */
export function radialTexture(inner?: string, outer = 'rgba(255,255,255,0)', size = 64): THREE.CanvasTexture {
  if (inner === undefined) return (softDot ??= radialTexture('rgba(255,255,255,1)'));
  const t = canvasTexture(radialCanvas([[0, inner], [1, outer]], size), { anisotropy });
  textures.push(t);
  return t;
}

export function disposeMaterials() {
  cache.forEach((m) => m.dispose());
  cache.clear();
  textures.forEach((t) => t.dispose());
  textures.length = 0;
  softDot = null;
}
