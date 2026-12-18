// Dev preview for props, furniture and decor: `npx vite --port 5302 --strictPort`, open /dev/props.html.
import * as THREE from 'three';
import type { FurnitureType } from '../src/engine/types';
import { createDecor, DECOR_FLOOR, DECOR_WALL, WALL_DECOR_MOUNT_Y, setDecorQuality } from '../src/render/models/decor';
import {
  createAltar,
  createChest,
  createDoor,
  createFurniture,
  createStairs,
  createTorch,
  createTrap,
} from '../src/render/models/props';
import type { LightAnchor, Prop, Quality } from '../src/render/types';
import { WALL_THICKNESS } from '../src/render/types';
import { addBoardSlab, addPreviewLights, addWallSegment, button, createStage, qualitySelect, stagePost, syncLight } from './stage';

const params = new URLSearchParams(location.search);
let quality: Quality = (params.get('q') as Quality) || 'high';

const { renderer, scene, camera, controls } = createStage(40);
camera.position.set(0, 9, 11);
controls.target.set(0, 0.3, 0);
controls.update();

addBoardSlab(scene, 18, 12);
// Back wall at z = -4.5 with two door gaps (x = -6 and x = -4).
const WZ = -4.5;
addWallSegment(scene, -9, -6.5, WZ);
addWallSegment(scene, -5.5, -4.5, WZ);
addWallSegment(scene, -3.5, 9, WZ);
addPreviewLights(scene);
const post = stagePost(renderer, scene, camera, quality);

interface Placed {
  prop: Prop;
  light?: { anchor: LightAnchor; pl: THREE.PointLight };
}
let placed: Placed[] = [];
const doors: Array<ReturnType<typeof createDoor>> = [];
const chests: Array<ReturnType<typeof createChest>> = [];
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
}
build();

const ui = document.getElementById('ui')!;
let open = false;
button(ui, 'doors/chests open', () => {
  open = !open;
  doors.forEach((d) => d.setOpen(open));
  chests.forEach((c) => c.setOpen(open));
});
let sealed = false;
button(ui, 'seal altar', () => {
  sealed = !sealed;
  altar?.setSealed(sealed);
});
qualitySelect(ui, quality, (q) => {
  quality = q;
  post.setQuality(quality);
  build();
});

(window as unknown as Record<string, unknown>).propsDebug = {
  view(x: number, y: number, z: number, tx = 0, ty = 0.3, tz = 0) {
    camera.position.set(x, y, z);
    controls.target.set(tx, ty, tz);
    controls.update();
  },
  setOpen(v: boolean) {
    doors.forEach((d) => d.setOpen(v));
    chests.forEach((c) => c.setOpen(v));
  },
  seal(v: boolean) {
    altar?.setSealed(v);
  },
  stats: () => renderer.info.render,
  scene,
};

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
  post.render(dt);
  requestAnimationFrame(frame);
}
frame();
