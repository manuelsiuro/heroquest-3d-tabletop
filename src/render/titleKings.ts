// The title backdrop's forecourt: the two stone kings before the gate, the broken pillars and the rubble.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergePlain, plain, scaleUv, xform } from './geometry';
import { stoneMaterial } from './materials';
import { rng } from '../lib/math';
import { byTier } from './fx/tiers';
import { brokenColumn, carvedHead, gauntlet, type Geo, GX, rock, type TitleKit, type TitleStone } from './titleKit';
import type { TitleRunes } from './titleRunes';

/** The height a king stands at, on his plinth. */
const B = 1.8;

/** The two stone kings either side of the gate, runes on their plinths and down their blades. */
export function addKings({ scene, own, q, segs }: TitleKit, stone: TitleStone, runes: TitleRunes) {
  const lo = q === 'low';
  const statueGeo = own(kingGeometry(segs, lo));
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(statueGeo, stone.statue);
    m.position.set(GX + side * 6.2, 0, 2.6);
    m.rotation.y = -side * 0.16;
    m.scale.setScalar(1.25);
    m.castShadow = !lo;
    m.receiveShadow = true;
    scene.add(m);
    m.updateMatrix();
    // runes on the plinth and inscription down the blade
    runes.add(side > 0 ? 6 : 2, 0.8, 0.8, m.matrix.clone().multiply(xform([0, 0.8, 1.36])), 0.5 + side * 0.2);
    runes.add(7, 0.12, 2.3, m.matrix.clone().multiply(xform([0, B + 1.65, 1.02 + 0.12])), 0.6 + side * 0.1);
  }
}

/** A crowned king in a heavy robe, both hands on the sword he stands behind: one geometry. */
function kingGeometry(segs: number, lo: boolean): Geo {
  const parts: Geo[] = [];
  addRobe(parts, segs);
  addHead(parts, segs, lo);
  addSword(parts);
  addArms(parts, segs, lo);
  // belt and a long mantle falling from the shoulders
  parts.push(plain(new THREE.TorusGeometry(0.76, 0.08, 6, segs), xform([0, B + 3.3, 0], [Math.PI / 2, 0, 0], [1.16, 0.86, 1])));
  const mantle = new THREE.CylinderGeometry(0.95, 1.3, 5.3, segs, 1, true, Math.PI * 0.62, Math.PI * 0.76);
  parts.push(plain(mantle, xform([0, B + 2.65, -0.05], [0, 0, 0], [1.1, 1, 0.82])));
  return scaleUv(mergePlain(parts), 3.5);
}

/** The plinth, and on it the robe. */
function addRobe(parts: Geo[], segs: number) {
  parts.push(plain(new RoundedBoxGeometry(2.9, 1.5, 2.7, 2, 0.08), xform([0, 0.75, 0])));
  parts.push(plain(new RoundedBoxGeometry(2.5, 0.3, 2.3, 1, 0.06), xform([0, 1.65, 0])));
  // robe with heavy folds
  const prof: Array<[number, number]> = [
    [1.08, 0],
    [1.12, 0.18],
    [0.98, 1.0],
    [0.84, 2.4],
    [0.74, 3.4],
    [0.82, 4.2],
    [0.98, 4.9],
    [0.92, 5.3],
    [0.5, 5.62],
    [0.26, 5.8],
  ];
  const robe = new THREE.LatheGeometry(
    prof.map(([r, y]) => new THREE.Vector2(r, y)),
    segs + 8
  );
  const rp = robe.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i);
    const y = rp.getY(i);
    const z = rp.getZ(i);
    const a = Math.atan2(z, x);
    const fold = y < 3.6 ? 1 + 0.06 * Math.sin(a * 9) * (1 - y / 3.6) : 1;
    rp.setXYZ(i, x * fold * 1.18, y, z * fold * 0.86);
  }
  robe.computeVertexNormals();
  scaleUv(robe, 3, 2);
  parts.push(plain(robe, xform([0, B, 0])));
}

/** The shoulders, the hood with the bearded face in it, and the crown. */
function addHead(parts: Geo[], segs: number, lo: boolean) {
  // layered pauldrons and a high collar
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      parts.push(
        plain(
          new THREE.SphereGeometry(0.66 - k * 0.05, segs, segs / 2),
          xform([sx * (0.88 + k * 0.07), B + 5.18 - k * 0.2, 0.02], [0, 0, -sx * (0.34 + k * 0.16)], [1.02, 0.5, 1.05])
        )
      );
    }
  }
  parts.push(plain(new THREE.CylinderGeometry(0.46, 0.62, 0.42, segs), xform([0, B + 5.62, 0])));
  // the hood, open at the front, and the bearded face inside it
  parts.push(
    plain(
      new THREE.SphereGeometry(0.62, segs, segs, Math.PI / 2 + 0.75, Math.PI * 2 - 1.5, 0, Math.PI * 0.78),
      xform([0, B + 6.32, -0.02], [0, 0, 0], [1, 1.15, 1.05])
    )
  );
  parts.push(plain(carvedHead(lo ? 40 : 72, lo ? 36 : 64), xform([0, B + 6.32, 0.14], [0.1, 0, 0], [0.42, 0.52, 0.46])));
  // crown of nine tines resting on the hood
  parts.push(plain(new THREE.CylinderGeometry(0.56, 0.53, 0.3, segs), xform([0, B + 6.98, -0.02])));
  parts.push(plain(new THREE.TorusGeometry(0.55, 0.045, 6, segs), xform([0, B + 6.85, -0.02], [Math.PI / 2, 0, 0])));
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + Math.PI / 2;
    const tall = k === 0 ? 0.72 : k % 2 ? 0.36 : 0.5;
    parts.push(plain(new THREE.ConeGeometry(0.075, tall, 5), xform([Math.cos(a) * 0.53, B + 7.13 + tall / 2, Math.sin(a) * 0.51 - 0.02])));
  }
}

/** The sword, point down before him. */
function addSword(parts: Geo[]) {
  const blade = new THREE.Shape();
  blade.moveTo(0, 0);
  blade.lineTo(0.22, 0.55);
  blade.lineTo(0.18, 3.05);
  blade.lineTo(-0.18, 3.05);
  blade.lineTo(-0.22, 0.55);
  blade.closePath();
  const bg = new THREE.ExtrudeGeometry(blade, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
  parts.push(plain(bg, xform([0, B, 1.02])));
  parts.push(plain(new RoundedBoxGeometry(1.55, 0.18, 0.24, 1, 0.05), xform([0, B + 3.12, 1.06])));
  for (const sx of [-1, 1]) parts.push(plain(new THREE.ConeGeometry(0.1, 0.3, 6), xform([sx * 0.84, B + 3.12, 1.06], [0, 0, -sx * Math.PI / 2])));
  parts.push(plain(new THREE.CylinderGeometry(0.08, 0.09, 1.0, 8), xform([0, B + 3.7, 1.06])));
  parts.push(plain(new THREE.SphereGeometry(0.17, 10, 8), xform([0, B + 4.3, 1.06], [0, 0, 0], [1, 1.2, 1])));
}

/** Both arms, down to the gauntlets closed on the sword's grip. */
function addArms(parts: Geo[], segs: number, lo: boolean) {
  for (const sx of [-1, 1]) {
    const shoulder = new THREE.Vector3(sx * 0.95, B + 5.0, 0.05);
    const elbow = new THREE.Vector3(sx * 1.22, B + 4.15, 0.38);
    const wrist = new THREE.Vector3(sx * 0.3, B + (sx > 0 ? 3.95 : 3.6), 0.98);
    parts.push(limb(shoulder, elbow, 0.27, 0.3, lo));
    parts.push(plain(new THREE.SphereGeometry(0.3, segs / 2, segs / 4), xform([elbow.x, elbow.y, elbow.z])));
    // a wide sleeve, its hem rolled, and out of it the gauntlet's flared cuff
    const hem = elbow.clone().lerp(wrist, 0.62);
    const cuff = elbow.clone().lerp(wrist, 0.86);
    parts.push(limb(elbow, hem, 0.3, 0.37, lo));
    const along = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), wrist.clone().sub(elbow).normalize());
    parts.push(plain(new THREE.TorusGeometry(0.34, 0.06, 6, segs), new THREE.Matrix4().compose(hem, along, new THREE.Vector3(1, 1, 1))));
    parts.push(limb(hem, cuff, 0.27, 0.23, lo));
    parts.push(limb(cuff, wrist, 0.25, 0.15, lo));
    parts.push(...gauntlet(sx, wrist.y, lo));
  }
}

/** A tapered cylinder from a to b (radius ra at a, rb at b). */
function limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, lo: boolean): Geo {
  const d = new THREE.Vector3().subVectors(a, b);
  const g = new THREE.CylinderGeometry(ra, rb, d.length(), lo ? 8 : 14, 1, false);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5),
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
    new THREE.Vector3(1, 1, 1)
  );
  return plain(g, m);
}

/** Broken pillars, and one fallen across the floor. */
export function addRuins({ scene, q, segs }: TitleKit, stone: TitleStone) {
  const parts: Geo[] = [];
  const caps: Geo[] = [];
  const cols: Array<[number, number, number, number]> = [
    [-8.6, 6.8, 7.2, 0.8],
    [13.2, 5.8, 4.2, 0.72],
    [8.8, 9.6, 1.3, 0.66],
    [-13.5, 3.2, 9.5, 0.8],
    [16.5, 3.4, 10.5, 0.8],
  ];
  cols.forEach(([x, z, h, r], i) => {
    parts.push(plain(brokenColumn(r, h, 9 + i * 13, segs), xform([x, 0.35, z])));
    caps.push(plain(new RoundedBoxGeometry(r * 2.6, 0.35, r * 2.6, 1, 0.05), xform([x, 0.175, z])));
  });
  // a fallen drum section lying across the floor
  parts.push(plain(brokenColumn(0.62, 4.6, 77, segs), xform([-3.6, 0.6, 9.8], [0, 0.5, Math.PI / 2])));
  parts.push(plain(new THREE.CylinderGeometry(0.62, 0.62, 1.1, segs), xform([-0.8, 0.6, 11.2], [0.2, 1.1, Math.PI / 2])));
  const m = new THREE.Mesh(mergePlain(parts), stoneMaterial('#5d5850'));
  m.castShadow = q !== 'low';
  m.receiveShadow = true;
  scene.add(m);
  const c = new THREE.Mesh(mergePlain(caps), stone.arch);
  c.receiveShadow = true;
  scene.add(c);
}

/** Rubble: three rock shapes, instanced. */
export function addRubble({ scene, own, q }: TitleKit, stone: TitleStone) {
  const rand = rng(2024);
  const count = byTier(q, { low: 26, medium: 48, high: 70 });
  const spots: Array<[number, number, number]> = [];
  const heap = (cx: number, cz: number, spread: number, n: number, size: number) => {
    for (let i = 0; i < n; i++) spots.push([cx + (rand() - 0.5) * spread, cz + (rand() - 0.5) * spread * 0.7, size * (0.4 + rand())]);
  };
  heap(GX + 10.5, 2.4, 4.5, Math.round(count * 0.3), 0.9); // under the breach
  heap(-8.4, 7.8, 3.2, Math.round(count * 0.15), 0.6);
  heap(GX - 3.4, 1.9, 2.2, Math.round(count * 0.12), 0.45);
  heap(GX + 3.4, 1.9, 2.2, Math.round(count * 0.12), 0.45);
  heap(-11, 3, 4, Math.round(count * 0.16), 0.8);
  heap(4, 9, 10, Math.round(count * 0.15), 0.35);
  const shapes = [rock(1), rock(2), rock(3)];
  const dummy = new THREE.Object3D();
  shapes.forEach((g, k) => {
    own(g);
    const mine = spots.filter((_, i) => i % 3 === k);
    const im = new THREE.InstancedMesh(g, k === 2 ? stone.arch : stoneMaterial('#5d5850'), mine.length);
    mine.forEach(([x, z, s], i) => {
      dummy.position.set(x, s * 0.18, z);
      dummy.rotation.set(rand() * 0.6, rand() * Math.PI * 2, rand() * 0.6);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.castShadow = q === 'high';
    im.receiveShadow = true;
    scene.add(im);
  });
}
