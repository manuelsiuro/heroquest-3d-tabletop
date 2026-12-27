// The title backdrop's stonework round the Sealed Gate: the floor, the cavern's roof, the ruined
// wall with its rune-cut arch, the broken door, the stair down and the ash throne at its foot.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergePlain, plain, scaleUv, xform } from './geometry';
import { floorMaterial, glowMaterial } from './materials';
import { rng } from '../lib/math';
import { ARCH_R, ARCH_SPRING, brokenColumn, CEILING, type Geo, GX, HALL_Y, STAIR_END, STEP_RISE, STEP_RUN, STEPS, THRONE_X, THRONE_Z, type TitleKit, type TitleStone, WALL_DEPTH } from './titleKit';
import type { TitleRunes } from './titleRunes';

/** Everything of stone behind the forecourt, front to back. */
export function addGate(kit: TitleKit, stone: TitleStone, runes: TitleRunes) {
  addFloor(kit, stone);
  addRoof(kit, stone);
  addWall(kit, stone);
  addArch(kit, stone, runes);
  addDoor(kit, stone);
  addStair(kit, stone);
  addThrone(kit, stone);
  addHallColumns(kit, stone);
}

function addFloor({ scene }: TitleKit, stone: TitleStone) {
  const g = scaleUv(new THREE.PlaneGeometry(80, 40), 80 / 1.6, 40 / 1.6);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, stone.floor);
  m.position.set(GX, 0, 1.2 + 20);
  m.receiveShadow = true;
  scene.add(m);
}

/** The cavern roof: unlit from below, so it reads as a dark lid; a few hanging teeth of rock. */
function addRoof({ scene, q }: TitleKit, stone: TitleStone) {
  const g = scaleUv(new THREE.PlaneGeometry(90, 70), 12);
  g.rotateX(Math.PI / 2);
  g.translate(GX, CEILING, 0);
  const parts: Geo[] = [plain(g)];
  const rand = rng(91);
  for (let i = 0; i < (q === 'low' ? 8 : 18); i++) {
    const h = 1.5 + rand() * 4;
    const c = new THREE.ConeGeometry(0.4 + rand() * 0.9, h, 6);
    c.rotateX(Math.PI);
    parts.push(plain(c, xform([(rand() > 0.5 ? GX + 9 : GX - 30) + rand() * 21, CEILING - h / 2 + 0.1, -6 + rand() * 22], [rand() * 0.2, rand() * 3, rand() * 0.2])));
  }
  scene.add(new THREE.Mesh(mergePlain(parts), stone.dark));
}

/** The gate wall: its top ragged, breached on the right, the arch's opening cut through it. */
function addWall({ scene, q }: TitleKit, stone: TitleStone) {
  const rand = rng(31);
  const shape = new THREE.Shape();
  const W = 28;
  const LEFT = 50; // on past the company, whose wide shot would see round its end
  shape.moveTo(-LEFT, -0.5);
  shape.lineTo(W, -0.5);
  shape.lineTo(W, 9);
  for (let x = W; x >= -LEFT; x -= 1.1 + rand() * 0.9) {
    let h = 12.5 + (rand() - 0.5) * 1.6;
    if (x > 8 && x < 12.5) h = 8.2 + rand() * 1.4; // a collapsed breach on the right
    if (x < -11 && x > -14) h = 9.4 + rand();
    if (Math.abs(x) < 4.2) h = Math.max(h, 12);
    shape.lineTo(x, h);
  }
  shape.lineTo(-LEFT, 10);
  const hole = new THREE.Path();
  hole.moveTo(ARCH_R, -0.45);
  hole.lineTo(ARCH_R, ARCH_SPRING);
  hole.absarc(0, ARCH_SPRING, ARCH_R, 0, Math.PI, false);
  hole.lineTo(-ARCH_R, -0.45);
  hole.closePath();
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, { depth: WALL_DEPTH, bevelEnabled: false, curveSegments: q === 'low' ? 16 : 32 });
  scaleUv(g, 0.32);
  g.translate(GX, 0, -WALL_DEPTH / 2);
  const m = new THREE.Mesh(g, stone.wall);
  m.castShadow = q !== 'low';
  m.receiveShadow = true;
  scene.add(m);
}

/** Voussoirs, keystone, quoined jambs, threshold: one merged mesh. */
function addArch({ scene, own, q }: TitleKit, stone: TitleStone, runes: TitleRunes) {
  const parts: Geo[] = [];
  const ringR = ARCH_R + 0.5;
  const N = q === 'low' ? 11 : 15;
  const front = WALL_DEPTH / 2 + 0.2;
  for (let i = 0; i < N; i++) {
    const a = Math.PI - ((i + 0.5) / N) * Math.PI;
    const key = i === (N - 1) / 2;
    const tang = (Math.PI * ringR) / N - 0.07;
    const radial = key ? 1.5 : 1.0;
    const rc = ARCH_R + radial / 2;
    const g = new RoundedBoxGeometry(tang, radial, WALL_DEPTH + 0.4, 1, 0.05);
    parts.push(plain(g, xform([GX + Math.cos(a) * rc, ARCH_SPRING + Math.sin(a) * rc, 0], [0, 0, a - Math.PI / 2])));
    const rm = xform([GX + Math.cos(a) * rc, ARCH_SPRING + Math.sin(a) * rc, front + 0.012], [0, 0, a - Math.PI / 2]);
    runes.add(key ? 6 : i % 6, key ? 0.9 : 0.5, key ? 0.9 : 0.5, rm, i / N);
  }
  // jambs with alternating quoins
  for (let side = -1; side <= 1; side += 2) {
    for (let j = 0; j < 6; j++) {
      const w = j % 2 ? 1.0 : 1.35;
      const g = new RoundedBoxGeometry(w, 0.96, WALL_DEPTH + 0.4, 1, 0.05);
      const x = GX + side * (ARCH_R + w / 2);
      parts.push(plain(g, xform([x, j + 0.5, 0])));
      if (j % 2 === 1) runes.add((j + (side > 0 ? 3 : 0)) % 6, 0.42, 0.42, xform([x, j + 0.5, front + 0.012]), 0.2 + j * 0.1 + side * 0.05);
    }
    // impost blocks where the arch springs
    parts.push(plain(new RoundedBoxGeometry(1.9, 0.4, WALL_DEPTH + 0.7, 1, 0.06), xform([GX + side * (ARCH_R + 0.75), ARCH_SPRING + 0.05, 0])));
  }
  // threshold slab
  parts.push(plain(new RoundedBoxGeometry(ARCH_R * 2 + 0.6, 0.16, WALL_DEPTH + 0.6, 1, 0.05), xform([GX, 0.04, 0])));
  const m = new THREE.Mesh(mergePlain(parts), stone.arch);
  m.castShadow = q !== 'low';
  m.receiveShadow = true;
  scene.add(m);
  own(m.geometry);
}

/** A broken door leaf hanging open inwards, the other fallen onto the stair. */
function addDoor({ scene, q }: TitleKit, stone: TitleStone) {
  const leaf = (len: number): Geo[] => [plain(new THREE.BoxGeometry(2.5, len, 0.3), xform([1.25, len / 2, 0]))];
  const bands = (len: number): Geo[] => {
    const parts: Geo[] = [];
    for (let y = 0.6; y < len; y += 1.5) parts.push(plain(new THREE.BoxGeometry(2.56, 0.16, 0.36), xform([1.25, y, 0])));
    for (const y of [1.2, len - 1.2]) parts.push(plain(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 8).rotateX(Math.PI / 2), xform([0.15, y, 0])));
    return parts;
  };
  const hinge = xform([GX - ARCH_R + 0.05, 0.02, -WALL_DEPTH / 2 + 0.1], [0, 1.15, 0]);
  const g1 = mergePlain(leaf(7.4)).applyMatrix4(hinge);
  const b1 = mergePlain(bands(7.4)).applyMatrix4(hinge);
  const fallen = xform([GX + 0.15, -0.28, -2.9], [-1.82, 0.0, 0.1]);
  const g2 = mergePlain(leaf(5.2)).applyMatrix4(fallen);
  const b2 = mergePlain(bands(5.2)).applyMatrix4(fallen);
  for (const [g, mtl] of [
    [mergePlain([g1, g2]), stone.dark],
    [mergePlain([b1, b2]), stone.iron],
  ] as const) {
    const m = new THREE.Mesh(g, mtl);
    m.castShadow = q !== 'low';
    m.receiveShadow = true;
    scene.add(m);
  }
}

/** The stair into the dark, and the deep hall's floor at its foot. */
function addStair({ scene }: TitleKit, stone: TitleStone) {
  const parts: Geo[] = [];
  for (let i = 1; i <= STEPS; i++) {
    const top = -i * STEP_RISE;
    const h = top - HALL_Y + 0.6; // solid flight down to the hall floor
    const g = new RoundedBoxGeometry(ARCH_R * 2 + 0.2, h, STEP_RUN + 0.04, 1, 0.03);
    scaleUv(g, 3, 0.6);
    parts.push(plain(g, xform([GX, top - h / 2, -WALL_DEPTH / 2 - (i - 0.5) * STEP_RUN])));
  }
  const m = new THREE.Mesh(mergePlain(parts), stone.dark);
  m.receiveShadow = true;
  scene.add(m);
  // the hall floor far below
  const hg = scaleUv(new THREE.PlaneGeometry(50, 34), 50 / 1.6, 34 / 1.6);
  hg.rotateX(-Math.PI / 2);
  const hall = new THREE.Mesh(hg, floorMaterial('throne'));
  hall.position.set(THRONE_X - 3, HALL_Y, STAIR_END - 17 + 0.5);
  hall.receiveShadow = true;
  scene.add(hall);
}

/** The ash throne, embers smouldering in its cracks. */
function addThrone({ scene, own }: TitleKit, stone: TitleStone) {
  const parts: Geo[] = [];
  // dais
  for (let i = 0; i < 3; i++) {
    parts.push(plain(new THREE.BoxGeometry(7 - i * 1.6, 0.45, 5.5 - i * 1.3), xform([0, 0.225 + i * 0.45, 0])));
  }
  const base = 1.35;
  // spired back
  const half: Array<[number, number]> = [
    [1.5, 0],
    [1.5, 3.4],
    [1.95, 4.6],
    [1.3, 4.2],
    [1.15, 6.2],
    [0.75, 5.1],
    [0.5, 7.4],
    [0.22, 6.3],
    [0, 8.6],
  ];
  const s = new THREE.Shape();
  s.moveTo(-half[0][0], half[0][1]);
  for (const [x, y] of half) s.lineTo(x, y);
  for (let i = half.length - 2; i >= 0; i--) s.lineTo(-half[i][0], half[i][1]);
  const back = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 });
  scaleUv(back, 0.4);
  parts.push(plain(back, xform([0, base, -0.9])));
  parts.push(plain(new THREE.BoxGeometry(2.8, 1.0, 1.9), xform([0, base + 0.5, 0.3])));
  for (const sx of [-1, 1]) {
    parts.push(plain(new THREE.BoxGeometry(0.45, 1.9, 1.9), xform([sx * 1.4, base + 0.95, 0.3])));
    parts.push(plain(new THREE.ConeGeometry(0.22, 1.1, 5), xform([sx * 1.4, base + 2.4, 1.0])));
  }
  const m = new THREE.Mesh(mergePlain(parts), stone.throne);
  m.position.set(THRONE_X, HALL_Y, THRONE_Z);
  m.rotation.y = -0.3;
  scene.add(m);
  // embers smouldering in the throne's cracks
  const cracks = new THREE.Mesh(
    plain(new THREE.PlaneGeometry(0.08, 5.5), xform([0, base + 3.4, -0.25])),
    glowMaterial('#ff5a1e', 2.2)
  );
  cracks.position.copy(m.position);
  cracks.rotation.copy(m.rotation);
  scene.add(cracks);
  own(cracks.geometry);
}

/** Deep hall columns, silhouetted against the glow. */
function addHallColumns({ scene, q }: TitleKit, stone: TitleStone) {
  const parts: Geo[] = [];
  for (const [dx, dz] of [
    [-5.5, -3],
    [5.5, -3],
    [-6.5, -9],
    [6.5, -9],
    [-7.5, -15],
    [7.5, -15],
  ]) {
    parts.push(plain(brokenColumn(0.75, 14, 50 + dx * 3 + dz, q === 'low' ? 10 : 16), xform([THRONE_X + dx, HALL_Y, THRONE_Z + 8 + dz])));
  }
  scene.add(new THREE.Mesh(mergePlain(parts), stone.dark));
}
