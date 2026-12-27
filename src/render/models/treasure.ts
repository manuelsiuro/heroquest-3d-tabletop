// Models for treasure: the rarer belt items (lying on a loot heap or
// thrown), the valuables (gems, idols, purses), and the kinds of chest (small, ornate, strongbox,
// a heap of loot, a weapon rack; a trapped chest looks like a plain one). Built from the shared kit
// parts and materials, like every other prop.

import * as THREE from 'three';
import type { RARE_BELT_ITEMS } from '../../content/items';
import type { ChestKind, ValuableId } from '../../engine/types';
import { rng, smooth01 } from '../../lib/math';
import type { ChestProp, LightAnchor, Quality } from '../types';
import { box, cached, cyl, instance, lathe, rbox, sphere, T, torus, type Kit } from './kit';
import { towards } from './motion';
import { glowSprite } from './pieceKit';
import { createChest } from './props';

type ItemBuild = (k: Kit, s: number) => void;

/** The rarer belt items, base at y = 0, about 0.15 tall (as the other belt items). */
export const RARE_ITEM_MODELS: Record<(typeof RARE_BELT_ITEMS)[number], ItemBuild> = {
  poultice: (k, s) => {
    // a linen bundle of herbs tied with twine, green leaves showing at the top
    k.add('cloth|#d6c8a4', T(sphere(0.05, s, s - 4), 0, 0.045, 0, 0, 0, 0, 1.25, 0.85, 1));
    k.add('rope', T(torus(0.04, 0.004, 4, s), 0, 0.07, 0, Math.PI / 2));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      k.add('paint|#4f6b2e|0.8', T(box(0.012, 0.045, 0.004), Math.cos(a) * 0.015, 0.1, Math.sin(a) * 0.015, Math.cos(a) * 0.4, a, Math.sin(a) * 0.4));
    }
  },
  glare_powder: (k, s) => {
    // a small round pouch of pale powder, its neck open and dusted white, a faint glow
    k.add(
      'leather|#7a6a4a',
      lathe(
        [
          [0, 0.002],
          [0.035, 0.006],
          [0.05, 0.035],
          [0.045, 0.07],
          [0.022, 0.09],
          [0.026, 0.105],
          [0, 0.105],
        ],
        s,
      ),
    );
    k.add('rope', T(torus(0.023, 0.004, 4, s), 0, 0.09, 0, Math.PI / 2));
    k.add('glow|#f4f1d8|1.1', T(sphere(0.018, s, 6), 0, 0.105, 0, 0, 0, 0, 1, 0.4, 1));
  },
  warding_salt: (k, s) => {
    // a squat clay jar of grey salt with a wooden stopper and a ring of spilt grains
    k.add(
      'paint|#6e5a48|0.9',
      lathe(
        [
          [0, 0.002],
          [0.04, 0.004],
          [0.048, 0.04],
          [0.04, 0.075],
          [0.024, 0.085],
          [0.026, 0.095],
          [0, 0.095],
        ],
        s,
      ),
    );
    k.add('wood', T(cyl(0.02, 0.022, 0.025, s), 0, 0.1, 0));
    k.add('paint|#b9b6ad|0.95', T(torus(0.07, 0.006, 3, s), 0, 0.003, 0, Math.PI / 2, 0, 0, 1, 1, 0.3));
  },
  cave_flare: (k, s) => {
    // a stick wrapped in pitch-black cloth, its tip bound in brass with a white-hot core
    k.add('wood', T(cyl(0.012, 0.014, 0.17, s), 0.0, 0.02, 0, 0, 0, Math.PI / 2));
    k.add('cloth|#262019', T(cyl(0.02, 0.02, 0.07, s), 0.05, 0.02, 0, 0, 0, Math.PI / 2));
    k.add('bronze', T(torus(0.02, 0.004, 4, s), 0.015, 0.02, 0, 0, Math.PI / 2, 0));
    k.add('glow|#fff4d6|2', T(sphere(0.012, 6, 4), 0.088, 0.02, 0));
  },
  snare_net: (k, s) => {
    // a bundled net of tarred cord with lead weights hanging from it
    k.add('rope', T(sphere(0.05, s, s - 4), 0, 0.04, 0, 0, 0, 0, 1.3, 0.75, 1));
    for (let i = 0; i < 3; i++) k.add('rope', T(torus(0.05, 0.003, 3, s), 0, 0.04, 0, Math.PI / 2 + i * 0.6, i * 1.1, 0, 1.3, 0.75, 1));
    for (const [x, z] of [
      [0.07, 0.02],
      [-0.06, 0.04],
      [0.01, -0.06],
    ])
      k.add('iron', T(sphere(0.012, 8, 6), x, 0.012, z));
  },
  bull_tonic: (k, s) => {
    // a stoneware bottle stoppered with wax, a horn stamped on its side, dark red within
    k.add(
      'paint|#5a3b2a|0.7',
      lathe(
        [
          [0, 0.002],
          [0.035, 0.004],
          [0.042, 0.06],
          [0.03, 0.095],
          [0.014, 0.11],
          [0.015, 0.13],
          [0, 0.13],
        ],
        s,
      ),
    );
    k.add('waxRed', T(cyl(0.017, 0.016, 0.02, s), 0, 0.135, 0));
    k.add('bone', T(torus(0.018, 0.005, 4, 10, Math.PI), 0, 0.055, 0.041, 0, 0, Math.PI));
  },
  mana_vial: (k, s) => {
    // a slim tube of glowing blue water, corked, a silver collar at its neck
    k.add(
      'glow|#2f7dff|1.1',
      lathe(
        [
          [0, 0.002],
          [0.018, 0.004],
          [0.024, 0.02],
          [0.024, 0.095],
          [0.015, 0.11],
          [0.015, 0.125],
          [0, 0.125],
        ],
        s,
      ),
    );
    k.add('steel', T(torus(0.018, 0.004, 4, s), 0, 0.11, 0, Math.PI / 2));
    k.add('wood', T(cyl(0.015, 0.013, 0.025, s), 0, 0.135, 0));
  },
  mana_elixir: (k, s) => {
    // a round flask of blue light in a gilt cage, stoppered with a cut crystal
    k.add('glow|#2a6cff|1.4', T(sphere(0.05, s, s - 4), 0, 0.055, 0));
    k.add('gold', T(torus(0.052, 0.004, 4, s), 0, 0.055, 0, Math.PI / 2));
    for (let i = 0; i < 2; i++) k.add('gold', T(torus(0.052, 0.003, 4, s), 0, 0.055, 0, 0, i * (Math.PI / 2), 0));
    k.add('gold', T(cyl(0.017, 0.02, 0.025, s), 0, 0.11, 0));
    k.add('glow|#a8d4ff|1.6', T(new THREE.OctahedronGeometry(0.018, 0), 0, 0.14, 0, 0, 0, 0, 1, 1.4, 1));
  },
};

/** A rarer belt item's model on its own (the props page; the loot layer builds its own copies). */
export function createRareItem(id: keyof typeof RARE_ITEM_MODELS, q: Quality): THREE.Object3D {
  return instance(cached(`loot:${id}`, q, (k) => RARE_ITEM_MODELS[id](k, k.seg(8, 12, 16))).parts);
}

/** The valuables, base at y = 0, about 0.1 across (the props page; in play an opened chest only bursts a glint). */
const VALUABLE_MODELS: Record<ValuableId, ItemBuild> = {
  garnet: (k) => k.add('glow|#9e1626|0.9', T(new THREE.OctahedronGeometry(0.035, 0), 0, 0.035, 0, 0, 0.4, 0, 1, 1.2, 1)),
  moonstone: (k, s) => {
    k.add('glow|#cfe4ff|0.9', T(sphere(0.032, s, s - 4), 0, 0.03, 0, 0, 0, 0, 1, 0.8, 1));
    k.add('steel', T(torus(0.033, 0.004, 4, s), 0, 0.025, 0, Math.PI / 2));
  },
  coin_purse: (k, s) => {
    k.add('leather|#6b4a2a', T(sphere(0.045, s, s - 4), 0, 0.04, 0, 0, 0, 0, 1, 0.9, 1));
    k.add('rope', T(torus(0.02, 0.004, 4, s), 0, 0.075, 0, Math.PI / 2));
    k.add('coins', T(cyl(0.018, 0.018, 0.005, 10), 0.05, 0.003, 0.02, 0.2, 0, 0.1));
  },
  jade_idol: (k, s) => {
    // a squat seated figure of green stone: a body, a round head, a little pedestal
    k.add('paint|#3f8a5c|0.35', T(cyl(0.03, 0.035, 0.012, s), 0, 0.006, 0));
    k.add('paint|#4fa06a|0.3', T(sphere(0.03, s, s - 4), 0, 0.04, 0, 0, 0, 0, 1, 1.1, 0.85));
    k.add('paint|#4fa06a|0.3', T(sphere(0.02, s, s - 4), 0, 0.085, 0));
  },
  gilt_chalice: (k, s) => {
    k.add(
      'gold',
      lathe(
        [
          [0, 0.002],
          [0.035, 0.004],
          [0.03, 0.012],
          [0.008, 0.02],
          [0.008, 0.06],
          [0.03, 0.075],
          [0.038, 0.11],
          [0.034, 0.11],
          [0.026, 0.08],
          [0, 0.075],
        ],
        s,
      ),
    );
    k.add('glow|#c22a3c|0.8', T(sphere(0.007, 6, 4), 0, 0.04, 0.009));
  },
  star_sapphire: (k) => {
    k.add('glow|#2a5cff|1.4', T(new THREE.OctahedronGeometry(0.04, 0), 0, 0.04, 0, 0, 0.3, 0, 1, 0.8, 1));
    k.add('glow|#ffffff|1.6', T(new THREE.OctahedronGeometry(0.012, 0), 0, 0.072, 0));
  },
};

/** A valuable's model (shared geometry), base at y = 0. */
export function createValuable(id: ValuableId, q: Quality): THREE.Object3D {
  return instance(cached(`valuable:${id}`, q, (k) => VALUABLE_MODELS[id](k, k.seg(8, 12, 16))).parts);
}

// ---------------------------------------------------------------- chest kinds

interface KindParts {
  /** The body (never moves) and, for a box, its lid (hinged at the origin, the back top edge). */
  body: (k: Kit) => void;
  lid?: (k: Kit) => void;
  /** Where the lid's hinge sits (a box), the glow's height, its colours and strength. */
  hinge?: [number, number];
  glowY: number;
  glow: string;
  light: number;
  peak: number;
}

/** A heap of coins on a box top or the floor, seeded so every one looks the same. */
function hoard(k: Kit, y: number, rx: number, rz: number, seed: number, n: number) {
  k.add('coins', T(sphere(0.2, 16, 8), 0, y, 0, 0, 0, 0, rx / 0.2, 0.25, rz / 0.2));
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    k.add('coins', T(cyl(0.018, 0.018, 0.005, 8), Math.cos(a) * d * rx * 0.8, y + 0.04 * (1 - d) + 0.004, Math.sin(a) * d * rz * 0.8, (r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8));
  }
}

const KINDS: Record<Exclude<ChestKind, 'trapped'>, KindParts> = {
  small: {
    // a plain little box of pale wood, two iron bands, a flat lid
    body: (k) => {
      k.add('woodLight', T(rbox(k, 0.4, 0.18, 0.28, 0.015), 0, 0.11, 0), { uv: 1.3 });
      for (const sx of [-1, 1]) k.add('iron', T(rbox(k, 0.035, 0.19, 0.29, 0.005), sx * 0.12, 0.11, 0));
      k.add('iron', T(rbox(k, 0.06, 0.06, 0.012, 0.004), 0, 0.17, 0.145));
      hoard(k, 0.16, 0.15, 0.1, 11, k.seg(5, 10, 14));
    },
    lid: (k) => {
      k.add('woodLight', T(rbox(k, 0.4, 0.04, 0.28, 0.012), 0, 0.02, 0.14), { uv: 1.3 });
      for (const sx of [-1, 1]) k.add('iron', T(rbox(k, 0.035, 0.045, 0.29, 0.005), sx * 0.12, 0.02, 0.14));
    },
    hinge: [0.2, -0.14],
    glowY: 0.35,
    glow: '#ffcf73',
    light: 0xffc66a,
    peak: 0.8,
  },
  ornate: {
    // dark red wood under gilt bands and studs, lion-paw feet, a gem on the lock plate
    body: (k) => {
      k.add('woodRed', T(rbox(k, 0.58, 0.26, 0.38, 0.02), 0, 0.17, 0), { uv: 1.3 });
      for (const sx of [-1, 0, 1]) k.add('gold', T(rbox(k, 0.04, 0.27, 0.39, 0.006), sx * 0.2, 0.17, 0));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add('gold', T(sphere(0.03, 10, 8), sx * 0.26, 0.03, sz * 0.16, 0, 0, 0, 1, 0.8, 1));
      k.add('gold', T(rbox(k, 0.1, 0.11, 0.014, 0.005), 0, 0.24, 0.195));
      k.add('glow|#2a7cff|1.4', T(new THREE.OctahedronGeometry(0.022, 0), 0, 0.25, 0.206, 0, 0.4, 0));
      for (let i = -2; i <= 2; i++) k.add('gold', T(sphere(0.01, 6, 4), i * 0.09, 0.07, 0.192));
      hoard(k, 0.3, 0.24, 0.15, 17, k.seg(8, 18, 26));
      k.add('glow|#ff4d6d|1.6', T(new THREE.OctahedronGeometry(0.025, 0), 0.07, 0.36, 0.02, 0.4, 0.2, 0));
    },
    lid: (k) => {
      // a rounded lid: a low half cylinder along x, gilt bands over it
      const half = (r: number, len: number) => new THREE.CylinderGeometry(r, r, len, k.seg(8, 12, 16), 1, false, 0, Math.PI);
      k.add('woodRed', T(half(0.19, 0.58), 0, 0, 0.19, 0, 0, Math.PI / 2, 0.5, 1, 1), { uv: 1.3 });
      for (const sx of [-1, 0, 1]) k.add('gold', T(half(0.196, 0.04), sx * 0.2, 0, 0.19, 0, 0, Math.PI / 2, 0.52, 1, 1));
    },
    hinge: [0.3, -0.19],
    glowY: 0.5,
    glow: '#ffd27a',
    light: 0xffc05a,
    peak: 1.4,
  },
  strongbox: {
    // a squat iron box studded with rivets, a heavy padlock on its hasp
    body: (k) => {
      k.add('blackiron', T(rbox(k, 0.46, 0.24, 0.32, 0.012), 0, 0.14, 0));
      for (const sx of [-1, 1]) for (const sy of [0.06, 0.22]) for (let i = -2; i <= 2; i++) k.add('iron', T(sphere(0.008, 6, 4), sx * 0.231, sy, i * 0.06));
      for (let i = -3; i <= 3; i++) for (const sy of [0.06, 0.22]) k.add('iron', T(sphere(0.008, 6, 4), i * 0.06, sy, 0.161));
      // the padlock: a heavy body and a shackle through the hasp
      k.add('bronze', T(rbox(k, 0.08, 0.07, 0.03, 0.008), 0, 0.16, 0.18));
      k.add('iron', T(torus(0.025, 0.007, 5, 12, Math.PI), 0, 0.195, 0.18));
      k.add('soot', T(box(0.012, 0.025, 0.004), 0, 0.155, 0.196));
      hoard(k, 0.22, 0.17, 0.11, 23, k.seg(6, 14, 20));
    },
    lid: (k) => {
      k.add('blackiron', T(rbox(k, 0.47, 0.04, 0.33, 0.01), 0, 0.02, 0.165));
      k.add('iron', T(rbox(k, 0.06, 0.07, 0.012, 0.004), 0, -0.01, 0.33));
    },
    hinge: [0.26, -0.165],
    glowY: 0.45,
    glow: '#ffcf73',
    light: 0xffc66a,
    peak: 1.1,
  },
  pile: {
    // a heap of loot on the floor: coins, a split sack, a goblet, a dented helm
    body: (k) => {
      hoard(k, 0.0, 0.32, 0.26, 31, k.seg(10, 22, 32));
      k.add('cloth|#8a7553', T(sphere(0.12, 10, 8), -0.17, 0.09, -0.08, 0, 0, 0.3, 1, 0.8, 0.9));
      k.add('rope', T(torus(0.04, 0.006, 4, 10), -0.2, 0.17, -0.09, Math.PI / 2 - 0.3));
      k.add(
        'gold',
        T(
          lathe(
            [
              [0, 0.002],
              [0.035, 0.004],
              [0.01, 0.02],
              [0.01, 0.06],
              [0.035, 0.09],
              [0.03, 0.09],
              [0, 0.075],
            ],
            10,
          ),
          0.18,
          0.03,
          0.05,
          0.6,
          0,
          0.9,
        ),
      );
      k.add('steel', T(sphere(0.08, 12, 8), 0.1, 0.04, -0.14, 0, 0, 0.5, 1, 0.75, 1));
    },
    glowY: 0.25,
    glow: '#ffd27a',
    light: 0xffc66a,
    peak: 0.7,
  },
  rack: {
    // an upright wooden rack against the wall: two spears, a sword and a round shield
    body: (k) => {
      for (const sx of [-1, 1]) k.add('wood', T(rbox(k, 0.05, 0.9, 0.05, 0.01), sx * 0.3, 0.45, -0.12));
      for (const y of [0.25, 0.7]) k.add('wood', T(rbox(k, 0.66, 0.05, 0.05, 0.01), 0, y, -0.12));
      k.add('wood', T(rbox(k, 0.7, 0.06, 0.2, 0.01), 0, 0.03, -0.06));
      for (const sx of [-0.18, 0.18]) {
        k.add('wood', T(cyl(0.012, 0.012, 1.0, 6), sx, 0.52, -0.08, -0.05, 0, 0));
        k.add('steel', T(cyl(0, 0.022, 0.1, 6), sx, 1.06, -0.1, -0.05, 0, 0));
      }
      k.add('blade', T(box(0.035, 0.55, 0.008), 0.0, 0.42, -0.06));
      k.add('bronze', T(box(0.14, 0.02, 0.02), 0.0, 0.7, -0.06));
      k.add('leather|#3a2a1c', T(cyl(0.014, 0.014, 0.12, 6), 0.0, 0.77, -0.06));
    },
    lid: (k) => {
      // the shield leaning in front: it falls aside when the rack is searched
      k.add('woodRed', T(cyl(0.17, 0.17, 0.025, 16), 0, 0.17, 0.0, Math.PI / 2 - 0.15, 0, 0), { uv: 1.3 });
      k.add('iron', T(torus(0.17, 0.012, 4, 16), 0, 0.17, 0.0, -0.15, 0, 0));
      k.add('iron', T(sphere(0.04, 8, 6), 0, 0.17, 0.02, 0, 0, 0, 1, 1, 0.6));
    },
    hinge: [0, 0.05],
    glowY: 0.4,
    glow: '#ffcf73',
    light: 0xffc66a,
    peak: 0.6,
  },
};

/** A chest of some kind; it opens (a box), is picked over (a heap) or emptied (a rack). */
export function createChestKind(kind: ChestKind, quality: Quality): ChestProp & { light: LightAnchor } {
  // a trapped chest looks like any chest: that is the trap
  if (kind === 'trapped') return createChest(false, quality);
  const def = KINDS[kind];
  const root = new THREE.Group();
  root.name = `chest_${kind}`;
  instance(cached(`chestKind:${kind}`, quality, def.body).parts, root);
  const pivot = new THREE.Group();
  if (def.lid && def.hinge) {
    pivot.position.set(0, def.hinge[0], def.hinge[1]);
    instance(cached(`chestKindLid:${kind}`, quality, def.lid).parts, pivot);
    root.add(pivot);
  }
  const glow = glowSprite(def.glow, 0.7, 0);
  glow.position.set(0, def.glowY, 0.02);
  root.add(glow);
  const light: LightAnchor = { position: new THREE.Vector3(0, def.glowY + 0.1, 0), color: def.light, intensity: 0, flicker: 0.15 };
  let state = 0;
  let target = 0;
  const apply = () => {
    const e = smooth01(state);
    if (kind === 'rack') {
      // the shield slides aside and lies down
      pivot.rotation.z = e * 1.2;
      pivot.position.x = e * 0.25;
    } else if (kind === 'pile') {
      // the heap is picked over: a brief glint, then it settles lower
      root.scale.y = 1 - e * 0.45;
    } else pivot.rotation.x = -e * (kind === 'ornate' ? 1.7 : 1.95);
    glow.material.opacity = e * 0.45 * (kind === 'pile' || kind === 'rack' ? 1 - e * 0.6 : 1);
    glow.visible = e > 0.01;
    light.intensity = e * def.peak;
  };
  apply();
  return {
    root,
    light,
    setOpen(open: boolean) {
      target = open ? 1 : 0;
    },
    update(dt: number) {
      if (state === target) return;
      state = towards(state, target, dt / 0.7);
      apply();
    },
    dispose() {
      glow.material.dispose();
      root.removeFromParent();
    },
  };
}
