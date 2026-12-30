// The light a modelled door gives (render/models/sceneryDoors.ts): a secret one keeps it to itself until found.
import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { DoorState } from '../src/engine/types';
import { createLookDoor } from '../src/render/models/sceneryDoors';

vi.mock('../src/render/models/scenery', () => ({
  createScenery: () => {
    const light = { position: new THREE.Vector3(), color: 0xff8844, intensity: 2, flicker: 0 };
    // (a model's light is set anew each frame, for its flicker)
    return { root: new THREE.Group(), light, update: () => void (light.intensity = 2), dispose: () => {}, setOpen: () => {}, part: () => undefined, hold: () => {} };
  },
}));

const shines = (secret: boolean, found: boolean) => {
  const d = { id: 'd', x: 0, y: 0, d: 1, open: false, secret, found } as unknown as DoorState;
  const door = createLookDoor(d, 'any', 'low')!;
  door.sync(d);
  door.update!(0.1, 1);
  const { intensity } = door.light!;
  door.dispose();
  return intensity > 0;
};

it('shines, but for a secret door not found yet', () => {
  expect([shines(false, false), shines(true, false), shines(true, true)]).toEqual([true, false, true]);
});
