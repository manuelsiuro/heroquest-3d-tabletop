// The scene's own bookkeeping, without a browser: what it leaves clear, what it lets go.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { aimCutaway, behindTarget, createCutawayUniforms, cutFactor } from '../src/render/scene/cutaway';
import { terrainTiles } from '../src/render/scene/tiles';
import { BUILDING_MATS } from '../src/render/models/buildings';
import { barkMaterial, disposeMaterials, stoneMaterial } from '../src/render/materials';
import { disposeVeil, veilUniforms } from '../src/render/scene/veil';

afterEach(() => vi.unstubAllGlobals());

describe('terrainTiles', () => {
  // decor of a delve's chunks once read the list of rectangles as if it went tile by tile, and stood over chasms
  it('covers every tile of every rectangle', () => {
    const map = ['.....', '.....', '.....'];
    expect(terrainTiles({ map }).size).toBe(0);
    const tiles = terrainTiles({ map, terrain: [{ type: 'chasm', x: 3, y: 1, w: 2, h: 2 }, { type: 'rubble', x: 0, y: 2 }] });
    expect([...tiles].sort((a, b) => a - b)).toEqual([8, 9, 10, 13, 14]);
  });
});

/** Canvases that draw nothing. */
function blankCanvases() {
  const image = (_: number, __: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const ctx = new Proxy({}, { get: (_, k) => (k === 'getImageData' ? image : k === 'createImageData' ? (w: number, h: number) => image(0, 0, w, h) : () => undefined), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
}

describe("the buildings' own materials", () => {
  // they were kept for good, wearing the textures of a library long freed: each later scene drew with them, and was held by them
  it('go with the library they borrow their textures from', () => {
    blankCanvases();
    const before = (['crag', 'bark', 'paint', 'ice', 'glass'] as const).map((m) => BUILDING_MATS[m]());
    let freed = 0;
    for (const m of before) m.addEventListener('dispose', () => freed++);
    expect(BUILDING_MATS.crag()).toBe(before[0]);
    disposeMaterials();
    expect(freed).toBe(before.length);
    expect(BUILDING_MATS.crag().map).toBe(stoneMaterial('#c8c4bc').map);
    expect(BUILDING_MATS.bark().map).toBe(barkMaterial().map);
    disposeMaterials();
  });
});

describe('the veil', () => {
  // its pattern is shared by every World: left alone at teardown, it kept each old renderer alive
  it('frees its pattern with the World, and uses it again in the next', () => {
    const ctx = new Proxy({}, { get: (_, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(256 * 256 * 4) }) : () => undefined), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    const pattern = veilUniforms().uVeilTex.value;
    let freed = 0;
    pattern.addEventListener('dispose', () => freed++);
    disposeVeil();
    expect(freed).toBe(1);
    expect(veilUniforms().uVeilTex.value).toBe(pattern);
    expect((pattern as THREE.DataTexture).image.data).toBeTruthy();
  });
});

describe('the walls in front of the acting hero', () => {
  const at = (x: number, z: number) => new THREE.Vector3(x, 0, z);
  const camera = new THREE.Vector3(0, 9, 8);

  it('give way as far back as the hero stands, seen from the camera', () => {
    expect(behindTarget(camera, at(0, 0), at(2, -3))).toBeCloseTo(3);
    // nearer than what the view looks at, or gone from the view: nothing more gives way
    expect(behindTarget(camera, at(0, 0), at(0, 2))).toBe(0);
    expect(behindTarget(camera, at(0, 0), at(0, -9))).toBe(0);
  });

  it('are the ones between: what stands behind the hero stays up', () => {
    const u = createCutawayUniforms();
    const back = behindTarget(camera, at(0, 0), at(0, -2));
    aimCutaway(u, { position: camera } as THREE.Camera, at(0, -back), true);
    expect(cutFactor(u, 0, -1.5)).toBeGreaterThan(0.8);
    expect(cutFactor(u, 0, -2.5)).toBe(0);
  });
});
