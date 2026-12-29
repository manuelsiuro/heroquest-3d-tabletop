// The animals and travellers of the lands' maps, as small painted meshes going to +Z: one draw a kind,
// however many there are (life.ts moves them). The goose may also be met on the road.

import * as THREE from 'three';
import { mergePlain } from '../geometry';
import { lumpy, paint, paintedMaterial } from '../models/nature';
import type { Rig } from '../types';

/** A horse and its loaded cart, about 5 long in the houses' scale, going to +Z. */
export function cart(): THREE.BufferGeometry {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, rx = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), color, color, 3, 0.08);
  const parts = [
    box(0.34, 0.4, 0.95, 0, 0.78, 1.35, '#6d4a30'),
    box(0.2, 0.62, 0.28, 0, 1.1, 1.9, '#6d4a30', 0.6),
    box(0.17, 0.2, 0.45, 0, 1.36, 2.2, '#634229', 0.35),
    box(0.07, 0.5, 0.1, 0, 1.18, 1.76, '#241a14', 0.6),
    box(0.08, 0.5, 0.08, 0, 0.7, 0.84, '#241a14', 0.25),
    box(0.8, 0.12, 1.5, 0, 0.55, -0.45, '#80643e'),
    box(0.06, 0.3, 1.5, -0.4, 0.72, -0.45, '#8f7248'),
    box(0.06, 0.3, 1.5, 0.4, 0.72, -0.45, '#8f7248'),
    // who drives
    box(0.32, 0.45, 0.24, 0, 0.98, 0.18, '#7a3b2c'),
    paint(new THREE.SphereGeometry(0.13, 8, 6).translate(0, 1.32, 0.18), '#d0a486'),
    paint(new THREE.ConeGeometry(0.24, 0.16, 9).translate(0, 1.46, 0.18), '#c2a25a'),
  ];
  for (const x of [-0.12, 0.12]) for (const z of [0.98, 1.72]) parts.push(box(0.09, 0.62, 0.1, x, 0.31, z, '#543823'));
  for (const s of [-1, 1]) {
    parts.push(box(0.05, 0.05, 1.5, s * 0.24, 0.66, 0.95, '#5c4632'));
    parts.push(paint(new THREE.CylinderGeometry(0.4, 0.4, 0.07, 12).rotateZ(Math.PI / 2).translate(s * 0.5, 0.4, -0.45), '#5a4229'));
  }
  for (const [x, z, k] of [[-0.18, -0.2, 0.28], [0.2, -0.35, 0.26], [-0.05, -0.85, 0.32]]) parts.push(paint(lumpy(new THREE.IcosahedronGeometry(k, 1), 0.2, 4).translate(x, 0.8, z), '#c9b382', '#8d7848'));
  return mergePlain(parts);
}

export function sheep(): THREE.BufferGeometry {
  const parts = [
    paint(lumpy(new THREE.IcosahedronGeometry(0.34, 1), 0.22, 8).scale(0.8, 0.78, 1.15).translate(0, 0.46, 0), '#f0eadc', '#b8ae9a', 2, 0.06),
    paint(new THREE.BoxGeometry(0.17, 0.2, 0.26).rotateX(0.4).translate(0, 0.5, 0.45), '#3a322c'),
  ];
  for (const x of [-0.13, 0.13]) for (const z of [-0.2, 0.2]) parts.push(paint(new THREE.BoxGeometry(0.06, 0.26, 0.06).translate(x, 0.13, z), '#3a322c'));
  return mergePlain(parts);
}

/** The goose of the thane's barrow, about one unit high, her bill to +Z. */
export function goose(): THREE.BufferGeometry {
  const white = (g: THREE.BufferGeometry) => paint(g, '#f4f1ea', '#cfc8bb', 4, 0.05);
  const parts = [
    white(new THREE.SphereGeometry(0.3, 10, 7).scale(0.82, 0.8, 1.4).translate(0, 0.42, -0.05)),
    white(new THREE.ConeGeometry(0.14, 0.42, 6).scale(1, 1, 0.5).rotateX(-1.9).translate(0, 0.52, -0.52)),
    white(new THREE.CylinderGeometry(0.065, 0.11, 0.5, 7).rotateX(0.18).translate(0, 0.78, 0.33)),
    white(new THREE.SphereGeometry(0.1, 8, 6).scale(0.9, 0.95, 1.2).translate(0, 1.05, 0.4)),
    paint(new THREE.ConeGeometry(0.055, 0.2, 6).rotateX(Math.PI / 2).translate(0, 1.03, 0.59), '#e58a2c'),
  ];
  for (const s of [-1, 1]) {
    parts.push(white(new THREE.SphereGeometry(0.24, 8, 6).scale(0.28, 0.7, 1.35).rotateX(0.12).translate(s * 0.23, 0.46, -0.12)));
    parts.push(paint(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 5).translate(s * 0.1, 0.1, 0), '#d97b22'));
    parts.push(paint(new THREE.BoxGeometry(0.11, 0.02, 0.17).translate(s * 0.1, 0.012, 0.06), '#e58a2c'));
    parts.push(paint(new THREE.SphereGeometry(0.018, 5, 4).translate(s * 0.075, 1.08, 0.45), '#14110f'));
  }
  return mergePlain(parts);
}

export const GOOSE = 'goose';
/** The goose, met on the road: she looks about, stretches her neck, and beats the ground when she is cross. */
export function createGoose(): Rig {
  const root = new THREE.Group();
  const [geo, mat] = [goose(), paintedMaterial()];
  const it = new THREE.Mesh(geo, mat);
  it.castShadow = it.receiveShadow = true;
  it.scale.setScalar(0.8);
  root.add(it);
  let still = false;
  let since = 9;
  return {
    root,
    height: 0.9,
    play: () => ((since = 0), 1.2),
    setMoving() {},
    setHighlight() {},
    setReducedMotion: (v) => (still = v),
    update(dt, time) {
      since += dt;
      const cross = since < 1.2 && !still ? Math.sin((since / 1.2) * Math.PI) : 0;
      it.rotation.y = still ? 0 : Math.sin(time * 0.7) * 0.22 + Math.sin(time * 2.3) * 0.05;
      it.position.y = Math.abs(Math.sin(since * 14)) * 0.12 * cross;
      it.rotation.x = cross * 0.3;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** A hull along +Z, `len` long, open, its rim rising at both ends. */
function openHull(len: number, beam: number, tall: number, color: string, foot: string): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 0.6, tall, 10, 1).scale(beam / 2, 1, len / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) pos.setY(i, tall / 2 + (Math.abs(pos.getZ(i)) / (len / 2)) ** 3 * tall * 0.6);
  return paint(g.translate(0, tall * 0.3, 0), color, foot, 3, 0.06);
}

/** The company's own boat, wherever its road is water: a unit is a tile. */
export function ferry(): THREE.BufferGeometry {
  const parts = [openHull(3.7, 2.9, 0.42, '#7d5f40', '#46351f'), paint(new THREE.CylinderGeometry(1, 1, 0.05, 12).scale(1.28, 1, 1.66).translate(0, 0.26, 0), '#a08560')];
  for (const s of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.035, 0.035, 2.5, 4).rotateZ(Math.PI / 2 - 0.28).translate(s * 2, 0.4, -0.3), '#c0a878'));
  return mergePlain(parts);
}

/** A fishing boat under one brown sail. */
export function sailboat(): THREE.BufferGeometry {
  const sail = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0.05, 0.7, 0.35, 0.05, 3, 0.3, 0.42, 0.75, -1.35, 0.05, 3, 0.3, 0.34, 2.1, -0.95, 0.42, 0.75, -1.35, 0, 0.7, 0.5, 0, 2.6, 0.45, 0.1, 0.6, 1.6], 3));
  return mergePlain([
    openHull(3.3, 1.1, 0.6, '#4a6470', '#2d2a26'),
    paint(new THREE.CylinderGeometry(1, 1, 0.05, 8).scale(0.45, 1, 1.4).translate(0, 0.35, 0), '#8a7454'),
    paint(new THREE.CylinderGeometry(0.04, 0.06, 3, 5).translate(0, 1.6, 0.38), '#7a6244'),
    paint(sail, '#b86a42', '#8f4c32'),
    paint(new THREE.BoxGeometry(0.26, 0.4, 0.22).translate(0.05, 0.62, -0.9), '#3a5a6c'),
    paint(new THREE.SphereGeometry(0.12, 6, 4).translate(0.05, 0.92, -0.9), '#d0a486'),
  ]);
}

/** A seal, half up on its flippers. */
export function seal(): THREE.BufferGeometry {
  const grey = (g: THREE.BufferGeometry) => paint(g, '#8b8f92', '#4c5257', 5, 0.08);
  const parts = [
    grey(new THREE.SphereGeometry(0.32, 8, 5).scale(0.85, 0.75, 2).translate(0, 0.22, -0.1)),
    grey(new THREE.SphereGeometry(0.23, 8, 5).scale(0.9, 1.15, 1).translate(0, 0.42, 0.42)),
    grey(new THREE.SphereGeometry(0.17, 7, 5).scale(1, 0.9, 1.15).translate(0, 0.66, 0.54)),
    paint(new THREE.SphereGeometry(0.05, 5, 4).translate(0, 0.64, 0.74), '#22262a'),
  ];
  for (const s of [-1, 1]) {
    parts.push(grey(new THREE.BoxGeometry(0.34, 0.05, 0.18).rotateZ(s * -0.3).translate(s * 0.34, 0.1, 0.3)));
    parts.push(grey(new THREE.BoxGeometry(0.13, 0.05, 0.3).rotateY(s * 0.35).translate(s * 0.1, 0.12, -0.82)));
  }
  return mergePlain(parts);
}

/** A camel under its load, its head going before it along +Z. */
export function camel(): THREE.BufferGeometry {
  const hide = (g: THREE.BufferGeometry) => paint(g, '#c49a5c', '#8a6636', 7, 0.08);
  const parts = [
    hide(new THREE.SphereGeometry(0.36, 8, 5).scale(0.8, 0.85, 1.55).translate(0, 1.15, 0)),
    hide(new THREE.SphereGeometry(0.22, 7, 5).scale(0.9, 1.2, 1).translate(0, 1.55, 0.02)),
    hide(new THREE.CylinderGeometry(0.08, 0.14, 0.75, 6).rotateX(0.75).translate(0, 1.4, 0.72)),
    hide(new THREE.SphereGeometry(0.13, 6, 4).scale(0.8, 0.8, 1.6).translate(0, 1.72, 1.08)),
  ];
  for (const [x, z] of [[-0.18, 0.38], [0.18, 0.42], [-0.18, -0.4], [0.18, -0.36]]) parts.push(hide(new THREE.CylinderGeometry(0.055, 0.045, 0.95, 4).translate(x, 0.47, z)));
  for (const s of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.24, 0.42, 0.62).translate(s * 0.4, 1.2, -0.05), s > 0 ? '#a8443a' : '#3f7a80'), paint(new THREE.CylinderGeometry(0.1, 0.12, 0.3, 6).rotateX(1.57).translate(s * 0.42, 1.48, 0.05), '#d8c49a'));
  return mergePlain(parts);
}

/** A reindeer: `harnessed` to a low sledge with its driver behind it, or grazing on its own. */
function deer(z: number, coat = '#8f7a66', foot = '#5a4a3e', horn = '#d8ccb4'): THREE.BufferGeometry[] {
  const hide = (g: THREE.BufferGeometry) => paint(g.translate(0, 0, z), coat, foot, 5, 0.08);
  const parts = [
    hide(new THREE.SphereGeometry(0.3, 8, 5).scale(0.75, 0.85, 1.55).translate(0, 0.82, 0)),
    hide(new THREE.CylinderGeometry(0.1, 0.15, 0.42, 6).rotateX(0.7).translate(0, 1.02, 0.5)),
    hide(new THREE.SphereGeometry(0.14, 6, 4).scale(0.8, 0.85, 1.45).translate(0, 1.2, 0.72)),
  ];
  for (const [x, s] of [[-0.14, 0.32], [0.14, 0.34], [-0.14, -0.34], [0.14, -0.3]]) parts.push(hide(new THREE.CylinderGeometry(0.05, 0.035, 0.7, 4).translate(x, 0.35, s)));
  for (const s of [-1, 1]) for (const [x0, y0, z0, x1, y1, z1] of [[0.05, 1.3, 0.66, 0.26, 1.65, 0.45], [0.26, 1.65, 0.45, 0.3, 1.95, 0.72], [0.2, 1.55, 0.5, 0.34, 1.6, 0.85]]) {
    const [a, b] = [new THREE.Vector3(x0 * s, y0, z0 + z), new THREE.Vector3(x1 * s, y1, z1 + z)];
    parts.push(paint(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, 0.028, 3), horn));
  }
  return parts;
}
export const reindeer = (): THREE.BufferGeometry => mergePlain(deer(0));
/** The white one that leads astray. */
export const whiteStag = (): THREE.BufferGeometry => mergePlain(deer(0, '#ffffff', '#d4e2f0', '#f4f0e4'));
export function sledge(): THREE.BufferGeometry {
  const parts = deer(1.15);
  for (const s of [-1, 1]) {
    parts.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.3, 0.05, -1.7], [0.3, 0.05, -0.3], [0.3, 0.32, 0.1]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z))), 5, 0.035, 3), '#7a5a3a'));
    parts.push(paint(new THREE.BoxGeometry(0.025, 0.025, 1.35).translate(s * 0.27, 0.72, 0.55), '#5a3f2a'));
  }
  parts.push(paint(new THREE.BoxGeometry(0.72, 0.08, 1.4).translate(0, 0.22, -0.95), '#8a6a44'), paint(new THREE.BoxGeometry(0.6, 0.34, 0.7).translate(0, 0.42, -0.7), '#a8443a'));
  parts.push(paint(new THREE.CylinderGeometry(0.15, 0.24, 0.6, 6).translate(0, 0.62, -1.4), '#3f5a70'), paint(new THREE.SphereGeometry(0.14, 6, 4).translate(0, 1.02, -1.4), '#d8ccb4'));
  return mergePlain(parts);
}
/** A sledge dog, lying or standing about. */
export function dog(): THREE.BufferGeometry {
  const fur = (g: THREE.BufferGeometry) => paint(g, '#6c6f78', '#e4e4e4', 3, 0.1);
  const parts = [
    fur(new THREE.SphereGeometry(0.2, 7, 4).scale(0.8, 0.85, 1.6).translate(0, 0.42, 0)),
    fur(new THREE.SphereGeometry(0.14, 6, 4).scale(0.9, 0.9, 1.3).translate(0, 0.62, 0.36)),
    fur(new THREE.CylinderGeometry(0.05, 0.03, 0.4, 4).rotateX(-0.7).translate(0, 0.65, -0.38)),
  ];
  for (const s of [-1, 1]) parts.push(fur(new THREE.ConeGeometry(0.05, 0.12, 3).translate(s * 0.08, 0.77, 0.3)));
  for (const [x, z] of [[-0.09, 0.2], [0.09, 0.2], [-0.09, -0.2], [0.09, -0.2]]) parts.push(fur(new THREE.CylinderGeometry(0.035, 0.03, 0.34, 4).translate(x, 0.17, z)));
  return mergePlain(parts);
}

/** A punt with a lamp at its bow and somebody who poles it. */
export function punt(): THREE.BufferGeometry {
  const parts = [paint(new THREE.BoxGeometry(0.8, 0.26, 2.6).translate(0, 0.12, 0), '#5e4a34', '#2f2a1e'), paint(new THREE.BoxGeometry(0.62, 0.04, 2.3).translate(0, 0.26, 0), '#8a7252')];
  parts.push(paint(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 4).translate(0, 0.65, 1.15), '#4a3a28'), paint(new THREE.IcosahedronGeometry(0.13, 0).translate(0, 1.12, 1.15), '#ffcf70'));
  parts.push(paint(new THREE.ConeGeometry(0.24, 0.8, 6).translate(0, 0.66, -0.85), '#7a5a8a'), paint(new THREE.SphereGeometry(0.13, 6, 4).translate(0, 1.12, -0.85), '#c8986c'));
  parts.push(paint(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 4).rotateX(0.35).translate(0.28, 1, -0.75), '#b09468'));
  return mergePlain(parts);
}
/** A hind of the deep wood. */
export const hind = (): THREE.BufferGeometry => mergePlain(deer(0, '#a8683c', '#6a4026'));
/** A toad as large as a cart. */
export function toad(): THREE.BufferGeometry {
  const skin = (g: THREE.BufferGeometry) => paint(g, '#7c8a4a', '#c8c088', 4, 0.16);
  const parts = [skin(new THREE.SphereGeometry(0.5, 8, 5).scale(1, 0.7, 1.15).translate(0, 0.36, 0)), skin(new THREE.SphereGeometry(0.34, 7, 4).scale(1.15, 0.65, 0.9).translate(0, 0.42, 0.5))];
  for (const s of [-1, 1]) {
    parts.push(paint(new THREE.SphereGeometry(0.1, 6, 4).translate(s * 0.22, 0.66, 0.52), '#e0a83c'));
    parts.push(skin(new THREE.SphereGeometry(0.26, 6, 4).scale(0.7, 0.6, 1.3).translate(s * 0.5, 0.18, -0.2)));
    parts.push(skin(new THREE.BoxGeometry(0.14, 0.12, 0.4).rotateY(s * 0.5).translate(s * 0.46, 0.08, 0.52)));
  }
  return mergePlain(parts);
}
