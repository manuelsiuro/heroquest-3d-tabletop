// The hall behind the menu's other stages, the company and the war table: flagstones, a wall of old
// masonry, broken pillars, rubble, low fog and moonlight through the cracks of the roof.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergePlain, plain, scaleUv, xform } from './geometry';
import { floorMaterial, stoneMaterial, wallMaterial } from './materials';
import { rng } from '../lib/math';
import { byTier } from './fx/tiers';
import { addDrift, addFog } from './titleAtmosphere';
import { brokenColumn, type Geo, rock, type TitleKit } from './titleKit';

const CEILING = 15.5;

export function addHall(kit: TitleKit, scaleU: { value: number }) {
  addLights(kit);
  addShell(kit);
  addRuins(kit);
  addRubble(kit);
  addFog(kit);
  addDrift(kit, scaleU, [
    { kind: 'ember', count: 220, min: new THREE.Vector3(-30, 0, -2), size: new THREE.Vector3(56, 11, 13), speed: 0.45, pt: 0.07, seed: 11 },
    { kind: 'ash', count: 260, min: new THREE.Vector3(-30, 0, -2), size: new THREE.Vector3(56, 12, 16), speed: 0.3, pt: 0.06, seed: 41 },
  ]);
}

function addLights({ scene, q }: TitleKit) {
  scene.add(new THREE.HemisphereLight('#3d4468', '#1c130d', 0.55));
  const moon = new THREE.DirectionalLight('#9db4ff', 0.4);
  moon.position.set(-10, 28, -9);
  moon.target.position.set(0, 0, 3);
  scene.add(moon, moon.target);
  if (q !== 'low') {
    moon.castShadow = true;
    moon.shadow.mapSize.setScalar(q === 'high' ? 2048 : 1024);
    Object.assign(moon.shadow.camera, { left: -28, right: 28, top: 16, bottom: -16, near: 5, far: 60 });
    moon.shadow.bias = -0.0008;
    moon.shadow.normalBias = 0.03;
  }
}

/** The floor, the back wall (its top ragged) and the dark lid of the roof. */
function addShell({ scene, q }: TitleKit) {
  const floor = new THREE.Mesh(scaleUv(new THREE.PlaneGeometry(100, 40), 100 / 1.6, 40 / 1.6).rotateX(-Math.PI / 2), floorMaterial('crypt'));
  floor.position.set(0, 0, 21.2);
  floor.receiveShadow = true;
  const roof = new THREE.Mesh(scaleUv(new THREE.PlaneGeometry(100, 70), 12).rotateX(Math.PI / 2), stoneMaterial('#3a3532'));
  roof.position.y = CEILING;
  const rand = rng(31);
  const shape = new THREE.Shape([new THREE.Vector2(-50, -0.5), new THREE.Vector2(50, -0.5)]);
  for (let x = 50; x >= -50; x -= 1.1 + rand() * 0.9) shape.lineTo(x, 12.5 + (rand() - 0.5) * 1.6);
  const wall = new THREE.Mesh(scaleUv(new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelEnabled: false }), 0.32), wallMaterial());
  wall.position.z = -1.2;
  wall.castShadow = q !== 'low';
  wall.receiveShadow = true;
  scene.add(floor, roof, wall);
}

/** Broken pillars, and one fallen across the floor. */
function addRuins({ scene, q, segs }: TitleKit) {
  const parts: Geo[] = [];
  const caps: Geo[] = [];
  const cols: Array<[x: number, z: number, h: number, r: number]> = [
    [-8.6, 6.8, 7.2, 0.8],
    [13.2, 5.8, 4.2, 0.72],
    [-13.5, 3.2, 9.5, 0.8],
    [16.5, 3.4, 10.5, 0.8],
    [-25.5, 3.4, 11, 0.85],
    [27, 4.5, 8.5, 0.8],
  ];
  cols.forEach(([x, z, h, r], i) => {
    parts.push(plain(scaleUv(brokenColumn(r, h, 9 + i * 13, segs), 2.4, h / 2.2), xform([x, 0.35, z])));
    caps.push(plain(new RoundedBoxGeometry(r * 2.6, 0.35, r * 2.6, 1, 0.05), xform([x, 0.175, z])));
  });
  parts.push(plain(scaleUv(brokenColumn(0.62, 4.6, 77, segs), 2, 2), xform([-3.6, 0.6, 9.8], [0, 0.5, Math.PI / 2])));
  for (const [list, color] of [
    [parts, '#5d5850'],
    [caps, '#7d766a'],
  ] as const) {
    const m = new THREE.Mesh(mergePlain(list), stoneMaterial(color));
    m.castShadow = q !== 'low';
    m.receiveShadow = true;
    scene.add(m);
  }
}

/** Rubble at the feet of the pillars and the wall. */
function addRubble({ scene, q }: TitleKit) {
  const rand = rng(2024);
  const parts: Geo[] = [];
  const count = byTier(q, { low: 26, medium: 48, high: 70 });
  const heaps: Array<[x: number, z: number, spread: number, share: number, size: number]> = [
    [12.7, 2.4, 4.5, 0.25, 0.9],
    [-8.4, 7.8, 3.2, 0.2, 0.6],
    [-11, 3, 4, 0.2, 0.8],
    [-26, 3, 5, 0.2, 0.7],
    [25, 4, 5, 0.15, 0.6],
  ];
  for (const [cx, cz, spread, share, size] of heaps)
    for (let i = 0; i < count * share; i++) {
      const s = size * (0.4 + rand());
      parts.push(plain(rock(Math.floor(rand() * 900)), xform([cx + (rand() - 0.5) * spread, s * 0.18, cz + (rand() - 0.5) * spread * 0.7], [rand() * 0.6, rand() * 6, rand() * 0.6], s)));
    }
  const m = new THREE.Mesh(mergePlain(parts), stoneMaterial('#5d5850'));
  m.castShadow = q === 'high';
  m.receiveShadow = true;
  scene.add(m);
}
