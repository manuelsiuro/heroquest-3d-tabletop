// The scene's own bookkeeping, without a browser: what it leaves clear, what it lets go.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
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
