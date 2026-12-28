// A modelled pit is drawn into a hole cut in the floor (render/models/kit.ts): the floor, then the cut, then the
// pit. The order of a THREE.Group goes before any mesh's, so no group of the model may have one.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterEach, expect, it, vi } from 'vitest';
import { createScenery, forgetScenery, loadScenery } from '../src/render/models/scenery';
import { BOARD_RENDER_ORDER, INTERIOR_ORDER, PUNCH_ORDER } from '../src/render/models/kit';

afterEach(() => {
  forgetScenery([]);
  vi.restoreAllMocks();
});

it('draws a modelled pit after the hole it is in, and leaves its groups in the common order', async () => {
  const scene = new THREE.Group().add(new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())));
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene } as never);
  await loadScenery(['pit_spiked']);
  const orders: number[] = [];
  createScenery('pit_spiked', 'high')!.root.traverse((o) => {
    if (o instanceof THREE.Mesh) orders.push(o.renderOrder);
    else expect(o.renderOrder, o.name).toBe(0);
  });
  // the model, its earth, and one cut
  expect(orders.sort((a, b) => a - b)).toEqual([PUNCH_ORDER, INTERIOR_ORDER, INTERIOR_ORDER]);
  expect(BOARD_RENDER_ORDER).toBeLessThan(PUNCH_ORDER);
});
