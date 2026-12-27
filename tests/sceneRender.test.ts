// The scene's own bookkeeping, without a browser: what it leaves clear, what it lets go.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { aimCutaway, behindTarget, createCutawayUniforms, cutFactor } from '../src/render/scene/cutaway';
import { terrainTiles } from '../src/render/scene/tiles';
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
