// Canvas helpers for the procedural textures: a canvas of a given size, a rounded rectangle, a
// radial gradient, and a canvas turned into a texture. Imports only three (no state), so any render module can use it.

import * as THREE from 'three';

/** A w×h canvas and its 2D context. */
export function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** Starts a path around a rectangle with rounded corners (`r` at most half the shorter side). */
export function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** A square canvas filled with a radial gradient from its centre to its edge (stops: offset 0..1, colour). */
export function radialCanvas(stops: ReadonlyArray<readonly [number, string]>, size = 64): HTMLCanvasElement {
  const [c, g] = makeCanvas(size);
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export interface TextureOptions {
  /** Colour data in sRGB (the default); false for data such as normal maps. */
  srgb?: boolean;
  /** Repeat in both directions (default: clamp to the edge). */
  wrap?: boolean;
  /** Anisotropic filtering (default: three's, 1). */
  anisotropy?: number;
}

/** A texture of a canvas. */
export function canvasTexture(c: HTMLCanvasElement, o: TextureOptions = {}): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (o.wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (o.anisotropy) t.anisotropy = o.anisotropy;
  return t;
}

/** A texture drawn once on a w×h canvas. */
export function drawTexture(
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void,
  o?: TextureOptions
): THREE.CanvasTexture {
  const [c, g] = makeCanvas(w, h);
  draw(g, w, h);
  return canvasTexture(c, o);
}
