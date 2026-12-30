// The pieces on the board (render/scene/pieces.ts) as the state has them, without a browser.
import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { Board } from '../src/engine/board';
import type { GameState } from '../src/engine/types';
import { PieceLayer } from '../src/render/scene/pieces';

const open = vi.hoisted(() => ({ now: false }));
vi.mock('../src/render/models/scenery', () => ({
  createScenery: () => ({ root: new THREE.Group(), update: () => {}, dispose: () => {}, setOpen: (o: boolean) => void (open.now = o) }),
}));

// a table that takes the game up again gets the state whole, with no event to play: the coffin stayed shut
it('shows a tool worked while nobody watched as it is now', () => {
  const b = { w: 3, h: 3, region: new Array(9).fill(0), edge: new Uint8Array(36) } as unknown as Board;
  const host = { explored: () => true, facing: () => 0, addLight: () => {}, removeLight: () => {}, reduced: () => false } as never;
  const layer = new PieceLayer(b, 'low', host, () => false);
  const state = (on: boolean) => ({ pieces: [{ id: 'c', type: 'coffin', x: 1, y: 1, on }], bones: [], monsters: [], round: 1 }) as unknown as GameState;
  layer.sync(state(false));
  expect(open.now).toBe(false);
  layer.sync(state(true));
  expect(open.now).toBe(true);
  layer.dispose();
});
