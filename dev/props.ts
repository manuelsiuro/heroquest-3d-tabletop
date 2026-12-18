// Dev preview for props, furniture and decor (dashboard: /dev/#/props, or /dev/props.html?q=low).
// The front rows and the front wall hold the Deep Vaults' own furniture, decor and treasure (generated floors only).
import { panel, readout } from './kit/page';
import * as THREE from 'three';
import { CHEST_KINDS, VALUABLES, type FurnitureType } from '../src/engine/types';
import { DELVE_BELT_ITEMS } from '../src/content/delveLoot';
import { DELVE_ITEM_MODELS, createChestKind, createDelveItem, createValuable } from '../src/render/models/delveLoot';
import { createDecor, DECOR_FLOOR, DECOR_FLOOR_ALL, DECOR_WALL, DECOR_WALL_ALL, WALL_DECOR_MOUNT_Y, setDecorQuality } from '../src/render/models/decor';
import {
  createAltar,
  createChest,
  createDoor,
  createFurniture,
  createStairs,
  createTorch,
  createTrap,
} from '../src/render/models/props';
import type { LightAnchor, Prop } from '../src/render/types';
import { WALL_THICKNESS } from '../src/render/types';
import { addBoardSlab, addPreviewLights, addWallSegment, createStage, qualitySelect, stagePost, startQuality, syncLight } from './stage';

let quality = startQuality('high');

const { renderer, scene, camera, controls } = createStage(40);
camera.position.set(0, 15, 17);
controls.target.set(0, 0.3, 3.6);
controls.update();

addBoardSlab(scene, 18, 20);
// Back wall at z = -4.5 with two door gaps (x = -6 and x = -4).
const WZ = -4.5;
addWallSegment(scene, -9, -6.5, WZ);
addWallSegment(scene, -5.5, -4.5, WZ);
addWallSegment(scene, -3.5, 9, WZ);
// a front wall for the Deep Vaults' wall decor (hung on its outer face, towards the camera)
const FZ = 9.6;
addWallSegment(scene, -9, 9, FZ);
addPreviewLights(scene);
const post = stagePost(renderer, scene, camera, quality);

interface Placed {
  prop: Prop;
  light?: { anchor: LightAnchor; pl: THREE.PointLight };
}
let placed: Placed[] = [];
const doors: Array<ReturnType<typeof createDoor>> = [];
const chests: Array<ReturnType<typeof createChest> | ReturnType<typeof createChestKind>> = [];
let altar: ReturnType<typeof createAltar> | null = null;

function place(prop: Prop, x: number, z: number, ry = 0, y = 0) {
  prop.root.position.set(x, y, z);
  prop.root.rotation.y = ry;
  scene.add(prop.root);
  const p: Placed = { prop };
  const anchor = (prop as Partial<{ light: LightAnchor }>).light;
  if (anchor) {
    const pl = new THREE.PointLight(anchor.color, anchor.intensity * 3, 4.5, 2);
    syncLight(pl, anchor, prop.root);
    scene.add(pl);
    p.light = { anchor, pl };
  }
  placed.push(p);
  return prop;
}

function build() {
  for (const p of placed) {
    p.prop.dispose();
    p.light?.pl.removeFromParent();
  }
  placed = [];
  doors.length = 0;
  chests.length = 0;
  setDecorQuality(quality);
  const q = quality;
  // wall row
  doors.push(place(createDoor(false, q), -6, WZ) as ReturnType<typeof createDoor>);
  doors.push(place(createDoor(true, q), -4, WZ) as ReturnType<typeof createDoor>);
  const face = WZ + WALL_THICKNESS / 2;
  for (const x of [-7.5, -2.5, 3.5, 7.5]) place(createTorch(), x, face, 0, 0.72);
  place(createFurniture('bookcase', 3, 1, 1, q), -1.0, WZ + 0.5);
  place(createFurniture('bookcase', 2, 1, 2, q), 1.5, WZ + 0.5);
  let dx = 5;
  for (const k of DECOR_WALL) {
    place(createDecor(k, 3), dx, face, 0, WALL_DECOR_MOUNT_Y[k] ?? 0);
    dx += 0.9;
  }
  // furniture row
  const row1: Array<[FurnitureType, number, number, number]> = [
    ['table', 3, 2, -7],
    ['altar', 2, 1, -4.2],
    ['sarcophagus', 1, 2, -2.4],
    ['throne', 1, 1, -1],
    ['weapon_rack', 2, 1, 0.8],
    ['alchemy_bench', 2, 1, 3.2],
    ['well', 1, 1, 5.2],
    ['cage', 1, 1, 7],
  ];
  for (const [t, w, h, x] of row1) place(createFurniture(t, w, h, 5, q), x, -2.4);
  // second row
  place(createFurniture('brazier', 1, 1, 2, q), -7.5, 0.2);
  place(createFurniture('pillar', 1, 1, 3, q), -6, 0.2);
  place(createFurniture('pillar', 1, 1, 4, q), -5, 0.2);
  place(createFurniture('rubble', 2, 2, 6, q), -3.3, 0.2);
  chests.push(place(createChest(false, q), -1.4, 0.2, 0.3) as ReturnType<typeof createChest>);
  chests.push(place(createChest(true, q), -0.4, 0.2, -0.3) as ReturnType<typeof createChest>);
  altar = place(createAltar(), 1.2, 0.2) as ReturnType<typeof createAltar>;
  place(createStairs(), 3, 0.5);
  place(createTrap('pit'), 4.5, 0.5);
  place(createTrap('spear'), 6, 0.5);
  place(createTrap('glyph'), 7.5, 0.5);
  place(createFurniture('table', 2, 1, 9, q), 4.5, 2.2);
  // decor row
  let x = -7.5;
  for (const k of DECOR_FLOOR) {
    place(createDecor(k, 11), x, 2.6);
    place(createDecor(k, 29), x, 3.9);
    x += 1.2;
  }
  // the Deep Vaults: furniture, floor decor (two seeds), wall decor on the front wall
  const delve: Array<[FurnitureType, number, number, number]> = [
    ['fountain', 1, 1, -7.5],
    ['broken_statue', 1, 1, -6],
    ['broken_statue', 1, 1, -4.8],
    ['candelabrum', 1, 1, -3.5],
    ['crate_stack', 1, 1, -2.2],
    ['crate_stack', 2, 1, -0.4],
  ];
  delve.forEach(([t, w, h, dxF], i) => place(createFurniture(t, w, h, 5 + i * 3, q), dxF, 5.2));
  x = 1.4;
  for (const k of DECOR_FLOOR_ALL.filter((kk) => !DECOR_FLOOR.includes(kk))) {
    place(createDecor(k, 11), x, 5.0);
    place(createDecor(k, 29), x, 6.2);
    x += 1.2;
  }
  // (on the front wall's outer face, the one the default camera sees)
  x = -7.5;
  const front = FZ + WALL_THICKNESS / 2;
  for (const k of DECOR_WALL_ALL.filter((kk) => !DECOR_WALL.includes(kk))) {
    place(createDecor(k, 3), x, front, 0, WALL_DECOR_MOUNT_Y[k] ?? 0);
    place(createDecor(k, 8), x + 1.4, front, 0, WALL_DECOR_MOUNT_Y[k] ?? 0);
    x += 3.2;
  }
  // the Deep Vaults' treasure: a chest of each kind (a trapped one looks plain), then the
  // valuables and the belt items found down there, shown twice their size as on a loot heap
  CHEST_KINDS.forEach((kind, i) => chests.push(place(createChestKind(kind, q), -7.5 + i * 1.3, 7.7) as ReturnType<typeof createChestKind>));
  const small = (o: THREE.Object3D, px: number, pz: number) => {
    o.scale.setScalar(2);
    const g = new THREE.Group();
    g.add(o);
    place({ root: g, dispose: () => g.removeFromParent() }, px, pz);
  };
  VALUABLES.forEach((v, i) => small(createValuable(v, q), 0.6 + i * 0.5, 7.4));
  DELVE_BELT_ITEMS.forEach((id, i) => small(createDelveItem(id as keyof typeof DELVE_ITEM_MODELS, q), 0.6 + i * 0.5, 8.3));
}
build();

const ui = panel('Props');
const states = ui.section('States');
const openBtn = states.button('Doors and chests open', (on) => propsDebug.setOpen(on), { toggle: true });
const sealBtn = states.button('Altar sealed', (on) => propsDebug.seal(on), { toggle: true });
qualitySelect(ui.section('Render'), quality, (q) => {
  quality = q;
  post.setQuality(quality);
  build();
  // the rebuilt props start closed: put them back as the buttons say
  propsDebug.setOpen(openBtn.classList.contains('is-on'));
  propsDebug.seal(sealBtn.classList.contains('is-on'));
});

const propsDebug = {
  view(x: number, y: number, z: number, tx = 0, ty = 0.3, tz = 0) {
    camera.position.set(x, y, z);
    controls.target.set(tx, ty, tz);
    controls.update();
  },
  setOpen(v: boolean) {
    openBtn.classList.toggle('is-on', v);
    doors.forEach((d) => d.setOpen(v));
    chests.forEach((c) => c.setOpen(v));
  },
  seal(v: boolean) {
    sealBtn.classList.toggle('is-on', v);
    altar?.setSealed(v);
  },
  stats: () => renderer.info.render,
  scene,
};
Object.assign(window, { propsDebug });

const info = readout();
let frames = 0;
// count the whole frame (every post pass), not only the last one
renderer.info.autoReset = false;
const clock = new THREE.Timer();
function frame() {
  clock.update();
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsed();
  for (const p of placed) {
    p.prop.update?.(dt, t);
    if (p.light) syncLight(p.light.pl, p.light.anchor, p.prop.root);
  }
  controls.update();
  renderer.info.reset();
  post.render(dt);
  if (frames++ % 30 === 0) info(`quality ${quality} · ${placed.length} props · ${renderer.info.render.calls} draw calls · ${renderer.info.render.triangles} triangles`);
  requestAnimationFrame(frame);
}
frame();
