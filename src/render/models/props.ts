// Procedural scene props with a state of their own: doors, chests, traps, the ward altar, the
// exit stairs and wall torches, built with the geometry kit (kit.ts, kitMaterials.ts). The
// furniture is in furniture.ts; what both share in propShell.ts.

import * as THREE from 'three';
import type { TrapType } from '../../engine/types';
import type { AltarProp, ChestProp, DoorProp, LightAnchor, Prop, Quality, TorchProp } from '../types';
import { WALL_HEIGHT, WALL_THICKNESS } from '../types';
import { excludeFromOverride, flameFlicker } from './flame';
import { rng, smooth01 } from '../../lib/math';
import { modelsReducedMotion } from './motion';
import { cachedGeo, cachedMat, ownTex } from './kitCache';
import {
  archPath,
  box,
  cached,
  chipBlock,
  cyl,
  extrude,
  flatQuad,
  flip,
  INTERIOR_ORDER,
  instance,
  Kit,
  lathe,
  mtx,
  PUNCH_ORDER,
  rbox,
  sphere,
  T,
  torus,
  tube,
  type Shade,
  wallUV,
} from './kit';
import { glowTex, mat } from './kitMaterials';
import { addFlames, finish, shell } from './propShell';

// ---------------------------------------------------------------- textures

/** Procedural runic circle (white on transparent), tinted by the material. */
function glyphTexture(): THREE.Texture {
  return ownTex('glyph', 256, (c, s) => {
    const r = rng(31337);
    const cx = s / 2;
    c.clearRect(0, 0, s, s);
    c.strokeStyle = '#fff';
    c.lineCap = 'round';
    const ring = (rad: number, w: number) => {
      c.lineWidth = w;
      c.beginPath();
      c.arc(cx, cx, rad, 0, Math.PI * 2);
      c.stroke();
    };
    c.shadowColor = '#fff';
    c.shadowBlur = 8;
    ring(118, 4);
    ring(104, 2);
    ring(62, 3);
    // runes between the outer rings
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      c.save();
      c.translate(cx + Math.cos(a) * 111, cx + Math.sin(a) * 111);
      c.rotate(a + Math.PI / 2);
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(0, -6);
      c.lineTo(0, 6);
      const b = Math.floor(r() * 4);
      if (b & 1) {
        c.moveTo(0, -6);
        c.lineTo(5, -1);
      } else {
        c.moveTo(0, 0);
        c.lineTo(-5, -5);
      }
      if (b & 2) {
        c.moveTo(0, 6);
        c.lineTo(-5, 1);
      } else {
        c.moveTo(0, 2);
        c.lineTo(5, 6);
      }
      c.stroke();
      c.restore();
    }
    // seven-pointed star
    c.lineWidth = 2.5;
    c.beginPath();
    for (let i = 0; i <= 7; i++) {
      const a = ((i * 3) / 7) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(a) * 100;
      const y = cx + Math.sin(a) * 100;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    // central eye-of-ember sigil
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(cx - 30, cx);
    c.quadraticCurveTo(cx, cx - 24, cx + 30, cx);
    c.quadraticCurveTo(cx, cx + 24, cx - 30, cx);
    c.stroke();
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(cx, cx, 8, 0, Math.PI * 2);
    c.fill();
  });
}

/** Scorch mark (dark, alpha). */
function scorchTexture(): THREE.Texture {
  return ownTex('scorch', 128, (c, s) => {
    const r = rng(99);
    const g = c.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(10,6,4,0.85)');
    g.addColorStop(0.6, 'rgba(14,8,5,0.5)');
    g.addColorStop(1, 'rgba(14,8,5,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 300; i++) {
      c.fillStyle = `rgba(0,0,0,${r() * 0.25})`;
      const a = r() * Math.PI * 2;
      const d = r() * s * 0.45;
      c.fillRect(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 2, 2);
    }
  });
}

// ================================================================ door

/** The two faces of a secret door: the walls of the rooms on its local +Z (front) and -Z (back) sides. */
export interface SecretDoorWalls {
  front: THREE.Material;
  back: THREE.Material;
}

/**
 * A doorway with its leaf, or a secret door: a piece of wall that sinks into the floor. `walls`
 * are the materials of the room walls a secret door stands between (as the board builds that
 * wall: two half-thick slabs back to back), so it hides in them; the generic ashlar wall without.
 */
export function createDoor(secret: boolean, quality: Quality, walls?: SecretDoorWalls): DoorProp {
  const root = new THREE.Group();
  root.name = secret ? 'secret_door' : 'door';
  const moving = new THREE.Group();
  root.add(moving);
  let state = 0;
  let target = 0;
  if (secret) {
    const half = WALL_THICKNESS / 2 + 0.002;
    for (const side of [1, -1]) {
      const g = cachedGeo(`secret_leaf:${side}`, () => wallUV(box(1.0, WALL_HEIGHT, half).translate(0, WALL_HEIGHT / 2, (side * half) / 2)));
      const leaf = new THREE.Mesh(g, (side > 0 ? walls?.front : walls?.back) ?? mat('wall'));
      leaf.castShadow = leaf.receiveShadow = true;
      leaf.matrixAutoUpdate = false;
      moving.add(leaf);
    }
    const c = cached('secret_door', quality, (k) => {
      // hairline seams of a hidden leaf, faintly proud
      for (const sz of [-1, 1]) {
        const z = sz * (WALL_THICKNESS / 2 + 0.003);
        k.add('soot', T(box(0.008, 0.86, 0.004), -0.4, 0.43, z));
        k.add('soot', T(box(0.008, 0.86, 0.004), 0.4, 0.43, z));
        k.add('soot', T(box(0.81, 0.008, 0.004), 0, 0.86, z));
        k.add('emberDim', T(torus(0.035, 0.004, 4, 16), 0, 0.55, z), { shadow: false });
        k.add('emberDim', T(box(0.004, 0.05, 0.004), 0, 0.55, z));
      }
    });
    instance(c.parts, moving);
  } else {
    const c = cached('door', quality, (k) => {
      // jambs: stacked blocks of varied size, standing proud of the wall
      const D = 0.22;
      const heights = [0.27, 0.25, 0.26];
      for (const sx of [-1, 1]) {
        let y = 0;
        heights.forEach((h, i) => {
          const wide = (i + (sx > 0 ? 1 : 0)) % 2 === 0;
          const w = wide ? 0.2 : 0.16;
          k.add('stoneWarm', T(chipBlock(k, w, h - 0.008, D, i * 3 + sx * 7, 0.018), sx * (0.45 + w / 2), y + h / 2, 0));
          y += h;
        });
      }
      // arch head with a keystone
      const head = new THREE.Shape();
      head.moveTo(-0.62, 0.78);
      head.lineTo(-0.45, 0.78);
      archPath(head, 0.45, 0.78, 0.14, false);
      head.lineTo(0.62, 0.78);
      head.lineTo(0.62, WALL_HEIGHT);
      head.lineTo(-0.62, WALL_HEIGHT);
      head.closePath();
      k.add('stoneWarm', extrude(head, D, 0.015, k.seg(8, 16, 24), k.seg(1, 2, 3)));
      // voussoir joints scored into the head
      for (let i = -2; i <= 2; i++) {
        if (i === 0) continue;
        const a = Math.PI / 2 - i * 0.22;
        for (const sz of [-1, 1]) {
          k.add('soot', T(box(0.006, 0.17, 0.004), Math.cos(a) * 0.88, 0.127 + Math.sin(a) * 0.88, sz * (D / 2 + 0.001), 0, 0, a - Math.PI / 2));
        }
      }
      k.add('stonePale', T(chipBlock(k, 0.15, 0.22, D + 0.05, 99, 0.012), 0, 1.0, 0));
      k.add('stoneDark', T(rbox(k, 1.0, 0.03, D + 0.02, 0.01), 0, 0.012, 0));
      // ember rune on the keystone
      for (const sz of [-1, 1]) {
        k.add('emberDim', T(box(0.01, 0.08, 0.004), 0, 1.0, sz * ((D + 0.05) / 2 + 0.002)));
        k.add('emberDim', T(box(0.05, 0.008, 0.004), 0, 1.02, sz * ((D + 0.05) / 2 + 0.002), 0, 0, 0.5));
      }
    });
    instance(c.parts, root);
    const leaf = cached('door_leaf', quality, (k) => {
      // leaf in hinge space: hinge axis at x = 0, leaf spans x 0.01..0.89, closed in the wall plane
      const sh = new THREE.Shape();
      sh.moveTo(-0.44, 0.012);
      sh.lineTo(0.44, 0.012);
      sh.lineTo(0.44, 0.78);
      archPath(sh, 0.44, 0.78, 0.13, true);
      sh.lineTo(-0.44, 0.012);
      const g = extrude(sh, 0.06, 0.008, k.seg(8, 16, 24), 1);
      g.translate(0.45, 0, -0.04);
      k.add('wood', g, { swap: true, uv: 1.1 });
      // iron straps with strap-hinge knuckles, studs, ring pull and lock plate
      for (const y of [0.14, 0.44, 0.72]) {
        k.add('blackiron', T(rbox(k, 0.8, 0.05, 0.075, 0.008), 0.43, y, -0.04));
        k.add('blackiron', T(cyl(0.022, 0.022, 0.08, 8), 0.0, y, -0.04));
        for (let i = 0; i < 5; i++) {
          for (const sz of [-1, 1]) k.add('iron', T(sphere(0.011, 6, 4), 0.12 + i * 0.16, y, -0.04 + sz * 0.04, 0, 0, 0, 1, 1, 0.6));
        }
      }
      for (const sz of [-1, 1]) {
        k.add('blackiron', T(rbox(k, 0.08, 0.12, 0.012, 0.004), 0.76, 0.5, -0.04 + sz * 0.036));
        k.add('iron', T(torus(0.04, 0.007, 5, 14), 0.76, 0.42, -0.04 + sz * 0.05));
        k.add('soot', T(box(0.012, 0.03, 0.004), 0.76, 0.53, -0.04 + sz * 0.043));
      }
    });
    const pivot = new THREE.Group();
    pivot.position.set(-0.45, 0, 0.04);
    instance(leaf.parts, pivot);
    moving.add(pivot);
  }
  const apply = () => {
    const e = smooth01(state);
    if (secret) {
      moving.position.y = -e * (WALL_HEIGHT + 0.02);
      moving.visible = state < 0.999;
    } else {
      // 85°, nearly flat open: a side wall often starts at the jamb (a corridor, a room corner),
      // and a leaf opened past 90° swings into it
      moving.children[0].rotation.y = -e * ((85 * Math.PI) / 180);
    }
  };
  apply();
  return {
    root,
    setOpen(open: boolean) {
      target = open ? 1 : 0;
    },
    update(dt: number) {
      if (state === target) return;
      const step = dt / (secret ? 0.9 : 0.6);
      state = target > state ? Math.min(target, state + step) : Math.max(target, state - step);
      apply();
    },
    dispose() {
      root.removeFromParent();
    },
  };
}

// ================================================================ chest

export function createChest(relic: boolean, quality: Quality): ChestProp & { light: LightAnchor } {
  const W = 0.56;
  const D = 0.36;
  const BH = 0.25;
  const wood = relic ? 'woodRed' : 'wood';
  const band = relic ? 'blackiron' : 'iron';
  const trim = relic ? 'gold' : 'blackiron';
  const lidProfile = () => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.lineTo(-D, 0);
    sh.absellipse(-D / 2, 0, D / 2, 0.11, Math.PI, 0, true, 0);
    sh.closePath();
    return sh;
  };
  const body = cached(`chest:${relic ? 1 : 0}`, quality, (k) => {
    k.add(wood, T(rbox(k, W, BH, D, 0.02), 0, BH / 2 + 0.02, 0), { uv: 1.3 });
    for (const sx of [-1, 1]) {
      k.add(band, T(rbox(k, 0.05, BH + 0.012, D + 0.014, 0.006), sx * 0.17, BH / 2 + 0.02, 0));
      for (const sz of [-1, 1]) {
        k.add(trim, T(rbox(k, 0.06, BH + 0.016, 0.06, 0.008), sx * (W / 2 - 0.02), BH / 2 + 0.02, sz * (D / 2 - 0.02)));
        k.add(trim, T(rbox(k, 0.07, 0.03, 0.07, 0.01), sx * (W / 2 - 0.03), 0.015, sz * (D / 2 - 0.03)));
      }
      k.add('iron', T(torus(0.035, 0.007, 5, 12, Math.PI), sx * (W / 2 + 0.012), BH - 0.02, 0, Math.PI, Math.PI / 2, 0));
    }
    k.add(trim, T(rbox(k, 0.09, 0.1, 0.014, 0.006), 0, BH - 0.03, D / 2 + 0.008));
    k.add('soot', T(box(0.014, 0.03, 0.004), 0, BH - 0.04, D / 2 + 0.016));
    if (relic) {
      for (const sx of [-1, 0, 1]) {
        if (sx === 0) continue;
        k.add('ember', T(box(0.01, 0.09, 0.004), sx * 0.09, BH / 2 + 0.02, D / 2 + 0.003));
        k.add('ember', T(box(0.05, 0.008, 0.004), sx * 0.09, BH / 2 + 0.04, D / 2 + 0.003, 0, 0, sx * 0.6));
        k.add('ember', T(torus(0.02, 0.004, 4, 12), sx * 0.09, BH / 2 - 0.02, D / 2 + 0.003));
      }
    }
    // the hoard: a heaped mound with coins and a gem
    k.add('coins', T(sphere(0.2, 16, 8, ), 0, BH + 0.0, 0, 0, 0, 0, 1.25, 0.28, 0.75));
    const r = rng(relic ? 7 : 3);
    for (let i = 0; i < k.seg(8, 18, 26); i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 0.16;
      const x = Math.cos(a) * d * 1.3;
      const z = Math.sin(a) * d * 0.7;
      const y = BH + 0.054 * Math.sqrt(Math.max(0, 1 - (x / 0.25) ** 2 - (z / 0.15) ** 2)) + 0.003;
      k.add('coins', T(cyl(0.018, 0.018, 0.005, 8), x, y, z, (r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8));
    }
    k.add(relic ? 'glow|#b48cff|2.2' : 'glow|#ff4d6d|1.6', T(new THREE.OctahedronGeometry(0.025, 0), 0.06, BH + 0.065, 0.02, 0.4, 0.2, 0));
  });
  const lid = cached(`chest_lid:${relic ? 1 : 0}`, quality, (k) => {
    // lid space: hinge at origin (back top edge), closed lid extends towards +Z
    const g = extrude(lidProfile(), W, 0.012, k.seg(6, 12, 16), 1);
    g.rotateY(Math.PI / 2);
    k.add(wood, g, { uv: 1.3 });
    for (const sx of [-1, 1]) {
      const bandG = extrude(lidProfile(), 0.05, 0.004, k.seg(6, 12, 16), 1);
      bandG.scale(1.04, 1.12, 1);
      bandG.rotateY(Math.PI / 2);
      bandG.translate(sx * 0.17, -0.002, -0.007);
      k.add(band, bandG);
      const edge = extrude(lidProfile(), 0.04, 0.004, k.seg(6, 12, 16), 1);
      edge.scale(1.04, 1.1, 1);
      edge.rotateY(Math.PI / 2);
      edge.translate(sx * (W / 2 - 0.02), -0.002, -0.007);
      k.add(trim, edge);
    }
    k.add(trim, T(rbox(k, 0.06, 0.07, 0.012, 0.005), 0, -0.01, D + 0.01));
    if (relic) {
      k.add('ember', T(torus(0.035, 0.005, 4, 16), 0, 0.085, D / 2 + 0.03, -0.75, 0, 0));
      k.add('ember', T(box(0.008, 0.06, 0.004), 0, 0.085, D / 2 + 0.03, -0.75, 0, 0));
    }
  });
  const root = new THREE.Group();
  root.name = relic ? 'relic_chest' : 'chest';
  instance(body.parts, root);
  const pivot = new THREE.Group();
  pivot.position.set(0, BH + 0.02, -D / 2);
  instance(lid.parts, pivot);
  root.add(pivot);
  const glowColor = relic ? '#ffb347' : '#ffcf73';
  const glowMat = new THREE.SpriteMaterial({
    map: glowTex('rgba(255,255,255,1)'),
    color: glowColor,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    opacity: 0,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.setScalar(relic ? 0.9 : 0.7);
  glow.position.set(0, BH + 0.2, 0.02);
  glow.renderOrder = 10;
  root.add(glow);
  excludeFromOverride(glow);
  const light: LightAnchor = {
    position: new THREE.Vector3(0, BH + 0.3, 0),
    color: relic ? 0xffa040 : 0xffc66a,
    intensity: 0,
    flicker: 0.15,
  };
  const peak = relic ? 1.8 : 1.1;
  let state = 0;
  let target = 0;
  const apply = (t: number) => {
    const e = smooth01(state);
    pivot.rotation.x = -e * 1.95;
    const pulse = relic ? 0.85 + 0.15 * Math.sin(t * 2.2) : 1;
    glowMat.opacity = e * (relic ? 0.55 : 0.4) * pulse;
    glow.visible = e > 0.01;
    light.intensity = e * peak * pulse;
  };
  apply(0);
  return {
    root,
    light,
    setOpen(open: boolean) {
      target = open ? 1 : 0;
    },
    update(dt: number, t: number) {
      if (state !== target) {
        const step = dt / 0.7;
        state = target > state ? Math.min(target, state + step) : Math.max(target, state - step);
      }
      if (state > 0) apply(t);
    },
    dispose() {
      glowMat.dispose();
      root.removeFromParent();
    },
  };
}

// ================================================================ holes (pit, stairs)

/** Depth punch over an opening of half-size `hs` at y = +0.002 (drawn after the board). */
function addPunch(k: Kit, hs: number) {
  const g = new THREE.PlaneGeometry(hs * 2, hs * 2);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.002, 0);
  k.add('punch', g, { order: PUNCH_ORDER, shadow: false });
}

/** Stone lip around an opening of half-size `hs`, outer half-size `os`. */
function addLip(k: Kit, hs: number, os: number, top: number, mat: string, seed: number, chipped = true) {
  const t = os - hs;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const len = 2 * os - (chipped ? 0.01 : 0);
    const g = chipped ? chipBlock(k, len, top, t, seed + i, 0.015) : rbox(k, len, top, t, 0.012);
    // place on side i, rotated so its length runs along the side
    const off = hs + t / 2;
    const x = Math.sin(a) * off;
    const z = Math.cos(a) * off;
    k.add(mat, T(g, x, top / 2 - 0.004, z, 0, a, 0));
  }
}

export function createTrap(type: TrapType): Prop {
  const quality: Quality = 'medium';
  switch (type) {
    case 'pit': {
      const HS = 0.4;
      const DEPTH = 0.62;
      const c = cached('trap_pit', quality, (k) => {
        const shade: Shade = (_x, y) => {
          const t = Math.min(1, Math.max(0, -y / DEPTH));
          const v = 0.8 * (1 - t) ** 1.2 + 0.14;
          return [v, v * 0.95, v * 0.9];
        };
        const o = { order: INTERIOR_ORDER, shade, shadow: false };
        addPunch(k, HS);
        addLip(k, HS, 0.5, 0.045, 'stoneDark', 3);
        // inner walls, seen from inside
        const walls = flip(T(new THREE.BoxGeometry(HS * 2, DEPTH, HS * 2, 2, 3, 2), 0, -DEPTH / 2, 0));
        k.add('pitStone', walls, o);
        // floor spikes, darkened bones
        const r = rng(5);
        const spikes = 16;
        for (let i = 0; i < spikes; i++) {
          const gx = ((i % 4) - 1.5) * 0.18 + (r() - 0.5) * 0.05;
          const gz = (Math.floor(i / 4) - 1.5) * 0.18 + (r() - 0.5) * 0.05;
          const h = 0.18 + r() * 0.12;
          k.add('pitStone', T(cyl(0.002, 0.022, h, 6), gx, -DEPTH + h / 2, gz, (r() - 0.5) * 0.25, 0, (r() - 0.5) * 0.25), o);
        }
        for (let i = 0; i < 3; i++) {
          const a = r() * Math.PI * 2;
          k.add('pitStone', T(cyl(0.012, 0.012, 0.2, 6), Math.cos(a) * 0.2, -DEPTH + 0.02, Math.sin(a) * 0.2, Math.PI / 2, a, 0), o);
        }
      });
      const b = shell(c.parts, 'trap_pit');
      return finish(b);
    }
    case 'spear': {
      const c = cached('trap_spear', quality, (k) => {
        k.add('stoneDark', T(chipBlock(k, 0.86, 0.03, 0.86, 8, 0.01), 0, 0.012, 0));
        k.add('blackiron', T(rbox(k, 0.88, 0.02, 0.03, 0.006), 0, 0.025, 0.43));
        k.add('blackiron', T(rbox(k, 0.88, 0.02, 0.03, 0.006), 0, 0.025, -0.43));
        k.add('blackiron', T(rbox(k, 0.03, 0.02, 0.88, 0.006), 0.43, 0.025, 0));
        k.add('blackiron', T(rbox(k, 0.03, 0.02, 0.88, 0.006), -0.43, 0.025, 0));
        const r = rng(9);
        for (let row = 0; row < 3; row++) {
          for (let col = 0; col < 3; col++) {
            const x = (col - 1) * 0.26;
            const z = (row - 1) * 0.26;
            k.add('void', T(box(0.16, 0.004, 0.04), x, 0.029, z));
            for (const dx of [-0.04, 0.04]) {
              const h = 0.12 + r() * 0.08;
              const tip = new THREE.Shape();
              tip.moveTo(-0.018, 0);
              tip.lineTo(0.018, 0);
              tip.lineTo(0, h);
              tip.closePath();
              k.add('blade', T(extrude(tip, 0.008, 0.002, 1, 1), x + dx, 0.02, z, 0, (r() - 0.5) * 0.4, (r() - 0.5) * 0.15), { uv: 6 });
              if (r() < 0.3) k.add('blood', T(box(0.03, 0.03, 0.01), x + dx, 0.03 + h * 0.3, z));
            }
          }
        }
      });
      return finish(shell(c.parts, 'trap_spear'));
    }
    case 'glyph': {
      const root = new THREE.Group();
      root.name = 'trap_glyph';
      const scorchGeo = cachedGeo('decal:0.98', () => flatQuad(0.98));
      const glyphGeo = cachedGeo('decal:0.9', () => flatQuad(0.9));
      const scorchMat = cachedMat(
        'scorchMat',
        () =>
          new THREE.MeshBasicMaterial({
            map: scorchTexture(),
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          })
      );
      const scorch = new THREE.Mesh(scorchGeo, scorchMat);
      scorch.position.y = 0.003;
      scorch.receiveShadow = true;
      root.add(scorch);
      const glyphMat = new THREE.MeshBasicMaterial({
        map: glyphTexture(),
        color: new THREE.Color('#ff6a24').multiplyScalar(2.2),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const glyph = new THREE.Mesh(glyphGeo, glyphMat);
      glyph.position.y = 0.006;
      glyph.renderOrder = 2;
      root.add(glyph);
      excludeFromOverride(glyph);
      const base = new THREE.Color('#ff6a24');
      const hot = new THREE.Color('#ffb347');
      return {
        root,
        update(_dt: number, t: number) {
          const p = modelsReducedMotion() ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.1);
          glyphMat.color.copy(base).lerp(hot, p * 0.5).multiplyScalar(1.6 + p * 1.4);
          glyph.rotation.y = modelsReducedMotion() ? 0 : t * 0.08;
        },
        dispose() {
          glyphMat.dispose();
          root.removeFromParent();
        },
      };
    }
  }
}


// ================================================================ ward altar

export function createAltar(): AltarProp & { light: LightAnchor } {
  const quality: Quality = 'high';
  const c = cached('ward_altar', quality, (k) => {
    const pts: Array<[number, number]> = [
      [0, 0],
      [0.44, 0],
      [0.44, 0.07],
      [0.38, 0.08],
      [0.38, 0.14],
      [0.3, 0.15],
      [0.27, 0.18],
      [0.26, 0.58],
      [0.3, 0.6],
      [0.35, 0.64],
      [0.35, 0.7],
      [0.2, 0.72],
      [0, 0.72],
    ];
    const g = lathe(pts, 8, Math.PI / 8).toNonIndexed();
    g.computeVertexNormals();
    k.add('stoneDark', g, { uv: 2 });
    // dark channels around the shaft faces
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8 + Math.PI / 8;
      const ap = 0.26 * Math.cos(Math.PI / 8);
      k.add('stoneBlack', T(box(0.15, 0.36, 0.01), Math.sin(a) * ap, 0.38, Math.cos(a) * ap, 0, a, 0));
    }
    // three blackiron prongs cradling the crystal
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const P = (rr: number, y: number): [number, number, number] => [Math.cos(a) * rr, y, Math.sin(a) * rr];
      k.add('blackiron', tube([P(0.2, 0.7), P(0.23, 0.8), P(0.19, 0.9), P(0.14, 0.95)], 0.014, 12, 6));
      k.add('blackiron', T(sphere(0.022, 8, 6), ...P(0.14, 0.95)));
    }
  });
  // runes: own geometry cache, own animated material
  const runes = cached('ward_runes', quality, (k) => {
    const r = rng(2024);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 4;
      const ap = 0.26 * Math.cos(Math.PI / 8) + 0.007;
      k.push(mtx(Math.sin(a) * ap, 0.38, Math.cos(a) * ap, 0, a, 0));
      k.add('glow|#ffffff|1', T(box(0.012, 0.2, 0.004), 0, 0, 0));
      const n = 2 + Math.floor(r() * 3);
      for (let j = 0; j < n; j++) {
        const y = (r() - 0.5) * 0.16;
        const side = r() < 0.5 ? -1 : 1;
        k.add('glow|#ffffff|1', T(box(0.008, 0.06, 0.004), side * 0.02, y, 0, 0, 0, side * (0.5 + r() * 0.5)));
      }
      k.pop();
    }
    // top ring of runes
    k.add('glow|#ffffff|1', T(torus(0.27, 0.006, 4, 32), 0, 0.705, 0, Math.PI / 2));
  });
  const root = new THREE.Group();
  root.name = 'ward_altar';
  instance(c.parts, root);
  const runeMat = new THREE.MeshStandardMaterial({ color: '#111', emissive: new THREE.Color('#b48cff'), emissiveIntensity: 1.5, roughness: 0.4 });
  for (const p of runes.parts) {
    const m = new THREE.Mesh(p.geo, runeMat);
    m.matrixAutoUpdate = false;
    root.add(m);
  }
  const crystalGeo = cachedGeo('ward_crystal', () => {
    const g = new THREE.OctahedronGeometry(0.11, 0);
    g.scale(0.75, 1.9, 0.75);
    return g;
  });
  const shardGeo = cachedGeo('ward_shard', () => {
    const g = new THREE.OctahedronGeometry(0.03, 0);
    g.scale(0.6, 1.6, 0.6);
    return g;
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#2a1840',
    emissive: new THREE.Color('#b48cff'),
    emissiveIntensity: 1.8,
    roughness: 0.12,
    metalness: 0.2,
    flatShading: true,
    transparent: true,
    opacity: 0.92,
  });
  const float = new THREE.Group();
  float.position.set(0, 1.02, 0);
  root.add(float);
  const crystal = new THREE.Mesh(crystalGeo, crystalMat);
  float.add(crystal);
  const shards: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(shardGeo, crystalMat);
    float.add(s);
    shards.push(s);
  }
  const haloMat = new THREE.SpriteMaterial({
    map: glowTex('rgba(255,255,255,1)'),
    color: '#b48cff',
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    opacity: 0.7,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.setScalar(0.75);
  halo.renderOrder = 10;
  float.add(halo);
  excludeFromOverride(halo);
  excludeFromOverride(crystal);
  const light: LightAnchor = { position: new THREE.Vector3(0, 1.02, 0), color: 0xb48cff, intensity: 1.6, flicker: 0.6 };
  const violet = new THREE.Color('#b48cff');
  const blue = new THREE.Color('#7fb8ff');
  const tmp = new THREE.Color();
  let sealed = false;
  let mix = 0;
  const apply = (t: number) => {
    const m = smooth01(mix);
    tmp.copy(violet).lerp(blue, m);
    const calm = modelsReducedMotion() ? 0.3 : 1;
    const unstable = (1 - m) * calm;
    const fl = 1 - unstable * (0.35 * (0.5 + 0.5 * Math.sin(t * 13.1)) * (0.5 + 0.5 * Math.sin(t * 5.3 + 1)) + 0.2 * Math.max(0, Math.sin(t * 29)));
    runeMat.emissive.copy(tmp);
    runeMat.emissiveIntensity = (0.9 + m * 1.6) * fl;
    crystalMat.emissive.copy(tmp);
    crystalMat.emissiveIntensity = (1.5 + m * 0.8) * fl;
    haloMat.color.copy(tmp);
    haloMat.opacity = (0.55 + m * 0.3) * fl;
    light.color = tmp.getHex();
    light.intensity = (1.4 + m * 0.6) * fl;
    light.flicker = 0.6 * (1 - m) + 0.05;
    const spin = modelsReducedMotion() ? 0.15 : 1;
    crystal.rotation.y = t * (0.6 - m * 0.4) * spin;
    float.position.y = 1.02 + (modelsReducedMotion() ? 0 : Math.sin(t * 1.4) * 0.025 * (1 - m * 0.5));
    crystal.position.x = unstable * 0.006 * Math.sin(t * 37);
    shards.forEach((s, i) => {
      const a = t * (1.6 - m * 1.2) * spin + (i * Math.PI * 2) / 3;
      const rr = 0.17 - m * 0.03;
      s.position.set(Math.cos(a) * rr, Math.sin(t * 2 + i) * 0.04 * (1 - m) - m * 0.02, Math.sin(a) * rr);
      s.rotation.set(t * 1.3 + i, t * 0.7, 0);
    });
  };
  apply(0);
  return {
    root,
    light,
    setSealed(s: boolean) {
      sealed = s;
    },
    update(dt: number, t: number) {
      const target = sealed ? 1 : 0;
      if (mix !== target) {
        const step = dt / 0.8;
        mix = target > mix ? Math.min(1, mix + step) : Math.max(0, mix - step);
      }
      apply(t);
    },
    dispose() {
      runeMat.dispose();
      crystalMat.dispose();
      haloMat.dispose();
      root.removeFromParent();
    },
  };
}

// ================================================================ stairs (exit)

export function createStairs(): TorchProp {
  const quality: Quality = 'high';
  const HS = 0.42;
  const N = 6;
  const RISE = 0.11;
  const c = cached('stairs', quality, (k) => {
    addPunch(k, HS);
    addLip(k, HS, 0.5, 0.05, 'stoneWarm', 11, true);
    // newel blocks at the corners
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add('stonePale', T(chipBlock(k, 0.1, 0.09, 0.1, sx * 3 + sz, 0.012), sx * 0.45, 0.045, sz * 0.45));
    const DEPTH = 0.95;
    const blueBelow: Shade = (_x, y, z) => {
      const t = Math.min(1, Math.max(0, -y / 0.8));
      const front = Math.min(1, Math.max(0, (z + HS) / (2 * HS)));
      const warm = 0.85 * (1 - t) ** 1.8;
      const cold = 0.55 * t ** 1.5 * (0.4 + 0.6 * front);
      return [warm + cold * 0.35, warm * 0.95 + cold * 0.55, warm * 0.9 + cold * 1.0];
    };
    const o = { order: INTERIOR_ORDER, shade: blueBelow, shadow: false };
    // side and back walls (seen from inside); the front opens into a tunnel
    const walls = new THREE.BoxGeometry(HS * 2, DEPTH, HS * 2, 2, 4, 2);
    walls.translate(0, -DEPTH / 2, 0);
    const nonIdx = walls.toNonIndexed();
    walls.dispose();
    // drop the +Z (front) face below the lintel so the stair runs into a tunnel
    const pos = nonIdx.getAttribute('position');
    const keep: number[] = [];
    for (let i = 0; i < pos.count; i += 3) {
      const z0 = pos.getZ(i);
      const z1 = pos.getZ(i + 1);
      const z2 = pos.getZ(i + 2);
      const ymax = Math.max(pos.getY(i), pos.getY(i + 1), pos.getY(i + 2));
      const front = z0 > HS - 1e-4 && z1 > HS - 1e-4 && z2 > HS - 1e-4;
      const top = pos.getY(i) > -1e-4 && pos.getY(i + 1) > -1e-4 && pos.getY(i + 2) > -1e-4;
      if (top) continue;
      if (front && ymax < -0.2) continue;
      keep.push(i);
    }
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const a = nonIdx.getAttribute(name);
      const arr = new Float32Array(keep.length * 3 * a.itemSize);
      keep.forEach((i, j) => {
        for (let v = 0; v < 3; v++) for (let c2 = 0; c2 < a.itemSize; c2++) arr[(j * 3 + v) * a.itemSize + c2] = a.array[(i + v) * a.itemSize + c2];
      });
      out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
    }
    nonIdx.dispose();
    k.add('pitStone', flip(out), o);
    // the steps, worn and slightly irregular
    const run = (2 * HS) / N;
    for (let i = 0; i < N; i++) {
      const top = -(i + 1) * RISE;
      const z0 = -HS + i * run;
      const h = DEPTH + top;
      k.add('pitStone', T(chipBlock(k, HS * 2 - 0.004, h, run + 0.02, i * 13, 0.012), 0, top - h / 2, z0 + run / 2 + 0.01), o);
    }
    // tunnel beyond: a dark void
    k.add('void', T(new THREE.PlaneGeometry(HS * 2, 0.8), 0, -0.6, HS + 0.25), { order: INTERIOR_ORDER, shadow: false });
    k.add('pitStone', flip(T(new THREE.BoxGeometry(HS * 2, 0.8, 0.5, 1, 1, 1), 0, -0.6, HS + 0.25)), o);
  });
  const b = shell(c.parts, 'stairs');
  // cold light rising from below: a glow card at the tunnel mouth and rising shafts
  const shaftMat = new THREE.MeshBasicMaterial({
    map: ownTex('shaft', 64, (cx, s) => {
      const g = cx.createLinearGradient(0, s, 0, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.25)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      cx.fillStyle = g;
      cx.fillRect(0, 0, s, s);
      const h = cx.createLinearGradient(0, 0, s, 0);
      h.addColorStop(0, 'rgba(0,0,0,1)');
      h.addColorStop(0.5, 'rgba(0,0,0,0)');
      h.addColorStop(1, 'rgba(0,0,0,1)');
      cx.globalCompositeOperation = 'destination-out';
      cx.fillStyle = h;
      cx.fillRect(0, 0, s, s);
    }),
    color: new THREE.Color('#7fb8ff').multiplyScalar(0.45),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const shafts = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const g = cachedGeo('stair_shaft', () => new THREE.PlaneGeometry(0.7, 1.0));
    const m = new THREE.Mesh(g, shaftMat);
    m.position.set((i - 1) * 0.15, -0.1, 0.05 + i * 0.05);
    m.rotation.y = (i - 1) * 0.6;
    m.renderOrder = 7;
    shafts.add(m);
  }
  b.inner.add(shafts);
  const glowMat = new THREE.SpriteMaterial({
    map: glowTex('rgba(255,255,255,1)'),
    color: '#7fb8ff',
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    opacity: 0.9,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.position.set(0, -0.5, HS - 0.08);
  glow.scale.setScalar(0.7);
  glow.renderOrder = 7;
  b.inner.add(glow);
  excludeFromOverride(shafts);
  excludeFromOverride(glow);
  b.owned.push(shaftMat, glowMat);
  const light: LightAnchor = { position: new THREE.Vector3(0, 0.05, 0.15), color: 0x7fb8ff, intensity: 1.4, flicker: 0.08 };
  const prop = finish(b, (_dt, t) => {
    const p = modelsReducedMotion() ? 0.85 : 0.8 + 0.2 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1);
    shaftMat.opacity = 0.5 * p;
    glowMat.opacity = 0.55 * p;
    light.intensity = 1.4 * p;
  }) as TorchProp;
  prop.light = light;
  return prop;
}

// ================================================================ torch sconce

let torchCount = 0;

export function createTorch(): TorchProp {
  const quality: Quality = 'high';
  const c = cached('torch', quality, (k) => {
    const s = 8;
    // wall plate with rivets
    const plate = new THREE.Shape();
    plate.moveTo(-0.04, -0.09);
    plate.lineTo(0.04, -0.09);
    plate.lineTo(0.05, 0.02);
    plate.lineTo(0, 0.08);
    plate.lineTo(-0.05, 0.02);
    plate.closePath();
    k.add('blackiron', T(extrude(plate, 0.016, 0.004, 1, 1), 0, 0, 0.008));
    for (const [x, y] of [[0, 0.05], [-0.025, -0.06], [0.025, -0.06]]) k.add('iron', T(sphere(0.008, 6, 4), x, y, 0.018, 0, 0, 0, 1, 1, 0.6));
    // bracket arm with a curl, and the holding ring
    k.add('blackiron', tube([[0, -0.05, 0.015], [0, -0.06, 0.07], [0, -0.03, 0.12], [0, 0.0, 0.13]], 0.009, 12, 5));
    k.add('blackiron', tube([[0, -0.03, 0.015], [0, 0.0, 0.05], [0, 0.03, 0.06], [0, 0.04, 0.045], [0, 0.03, 0.035]], 0.006, 12, 5));
    k.add('blackiron', T(torus(0.03, 0.007, 5, 14), 0, 0.0, 0.135, Math.PI / 2 - 0.3, 0, 0));
    k.add('blackiron', T(lathe([[0.015, -0.05], [0.028, -0.01], [0.032, 0.02], [0.028, 0.02], [0.012, -0.04]], s), 0, 0.0, 0.135, -0.3, 0, 0));
    // torch: wooden stick tilted outward, charred head wrapped in cloth
    k.push(mtx(0, 0, 0.135, 0.3, 0, 0));
    k.add('wood', T(cyl(0.022, 0.016, 0.3, s), 0, 0.05, 0), { swap: true });
    k.add('cloth|#2a1d14', T(lathe([[0.0, 0.17], [0.03, 0.18], [0.04, 0.21], [0.038, 0.25], [0.028, 0.275], [0, 0.28]], 10), 0, 0, 0));
    for (const y of [0.19, 0.225, 0.255]) k.add('rope', T(torus(0.038 - Math.abs(y - 0.22) * 0.2, 0.006, 4, 12), 0, y, 0, Math.PI / 2 + 0.15, 0, 0.1));
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3;
      k.add('emberHot', T(sphere(0.008, 6, 4), Math.cos(a) * 0.033, 0.25 + (i % 2) * 0.02, Math.sin(a) * 0.033));
    }
    k.pop();
  });
  const b = shell(c.parts, 'torch');
  // flame base at the top of the tilted head
  const tilt = 0.3;
  const base = new THREE.Vector3(0, 0.27, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt).add(new THREE.Vector3(0, 0, 0.135));
  addFlames(b, [
    { x: base.x, y: base.y - 0.02, z: base.z, w: 0.13, h: 0.3, seed: 1.7 },
    { x: base.x + 0.012, y: base.y - 0.01, z: base.z - 0.01, w: 0.08, h: 0.2, seed: 4.1 },
  ]);
  const light: LightAnchor = { position: new THREE.Vector3(base.x, base.y + 0.1, base.z + 0.02), color: 0xff9a4a, intensity: 1.8, flicker: 0.7 };
  const seed = (torchCount++ * 2.39) % 10;
  const prop = finish(b, (_dt, t) => {
    light.intensity = 1.8 * flameFlicker(t, seed);
  }) as TorchProp;
  prop.light = light;
  return prop;
}
