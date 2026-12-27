// The Deep Vaults' doors and secrets: an iron-banded locked door with a padlock (it unlocks, and
// it can be broken down), a swollen door wedged in its frame, a rune-sealed stone slab that glows
// in the colour it shares with its rune stone, an illusory wall that turns to a shimmer once seen
// through, the keys (told apart by colour and the shape of their bow), the rune stone and the
// hidden sconce that open sealed ways, and the faint signs of a secret door (cracks, a draught).
// The doors are built on the ordinary door (createDoor), so its frame and leaf stay as they are.
// Same conventions as in pieceKit.ts: one tile = 1, origin on the floor, update(dt, t) every frame.

import * as THREE from 'three';
import type { DoorState, GameState, KeyColor } from '../../engine/types';
import type { DoorProp, Quality } from '../types';
import { WALL_HEIGHT, WALL_THICKNESS } from '../types';
import { smooth01 } from '../../lib/math';
import { archPath, box, cached, chipBlock, cyl, extrude, instance, Kit, rbox, rock, sphere, T, torus, wallUV } from './kit';
import { cachedGeo } from './kitCache';
import { mat } from './kitMaterials';
import { modelsReducedMotion } from './motion';
import { base, disposeBase, fxDust, glowSprite, poolOf, tickBase, type SetPiece } from './pieceKit';
import { createDoor, type SecretDoorWalls } from './props';

// ---------------------------------------------------------------- colours

/** Each key colour: the metal it is cast in, and the glow that marks it on the floor. */
const KEY_LOOK: Record<KeyColor, { metal: string; glow: string }> = {
  iron: { metal: '#8d97a3', glow: '#9fd0ff' },
  brass: { metal: '#d6a548', glow: '#ffc861' },
  bone: { metal: '#e8dfc6', glow: '#fff1cf' },
};

/** The colours a rune seal and its stone share once both are seen; before that they glow pale. */
const RUNE_PAIRS = ['#6fd3ff', '#c88cff', '#7dffb2', '#ffd36a'];
const RUNE_UNSEEN = '#a9b6c2';

/**
 * The colour of sealed door `doorId` and its switch: its pair's once the party has seen both
 * (`explored`), else a pale one. Hidden passages (secret seals) keep the pale one.
 */
export function runeColor(s: GameState, doorId: string, explored: (i: number) => boolean, w: number): string {
  const seals = s.doors.filter((d) => d.rune && !d.secret);
  const k = seals.findIndex((d) => d.id === doorId);
  if (k < 0) return RUNE_UNSEEN;
  const d = seals[k];
  const stone = s.pieces.find((p) => p.type === 'runestone' && p.door === doorId);
  const doorSeen = explored(d.y * w + d.x) || explored((d.y + [-1, 0, 1, 0][d.d]) * w + d.x + [0, 1, 0, -1][d.d]);
  return stone && doorSeen && explored(stone.y * w + stone.x) ? RUNE_PAIRS[k % RUNE_PAIRS.length] : RUNE_UNSEEN;
}

// ---------------------------------------------------------------- doors

/** A door of the Deep Vaults: the ordinary door's setOpen, and what its kind can do besides. */
export interface WorkedDoor extends DoorProp {
  /** Matches the door's state at once (no animation): unlocked, broken, unsealed, found. */
  sync(d: DoorState, color?: string): void;
  /** The key turns: the padlock drops away (then the door opens as any door). */
  unlock?(): Promise<void>;
  /** A blow: the leaf shudders in its frame. */
  bash?(): Promise<void>;
  /** The leaf gives way and crashes down. */
  smash?(): Promise<void>;
  /** The seal's glow flares and the slab sinks into the floor. */
  unseal?(): Promise<void>;
}

/** The leaf group of an ordinary door (createDoor: root → moving → hinge pivot). */
const leafOf = (door: DoorProp) => door.root.children[0].children[0] as THREE.Group;

/** What tells a door's kind: its state, and the sign a secret one shows (from its DoorDef). */
export type WorkedDoorSpec = Pick<DoorState, 'lock' | 'stuck' | 'rune' | 'illusory' | 'secret'> & { hint?: 'draught' | 'cracks' };

/** Builds the kind of door a Deep Vaults door is (null: an ordinary door, or a secret one without a sign: createDoor's). */
export function createWorkedDoor(d: WorkedDoorSpec, q: Quality, walls?: SecretDoorWalls): WorkedDoor | null {
  let door: WorkedDoor | null = null;
  if (d.illusory) door = createIllusoryWall(walls);
  else if (d.rune && !d.secret) door = createRuneDoor(q);
  else if (d.lock !== undefined) door = createLockedDoor(d.lock, q);
  else if (d.stuck) door = createStuckDoor(q);
  else if (d.hint && d.secret) door = plainSecret(createDoor(true, q, walls));
  if (!door || !d.hint || !d.secret) return door;
  // the sign of a secret door, on both faces of its wall, gone once the door is found
  const sign = createSecretSign(d.hint, q);
  door.root.add(sign.root);
  const inner = door;
  return {
    ...inner,
    sync(ds, c) {
      sign.root.visible = !ds.found;
      inner.sync(ds, c);
    },
    update(dt, t) {
      inner.update?.(dt, t);
      if (sign.root.visible) sign.update(dt, t);
    },
    dispose() {
      sign.dispose();
      inner.dispose();
    },
  };
}

/** A secret door as createDoor makes it, with a sync. */
function plainSecret(door: DoorProp): WorkedDoor {
  return { ...door, setOpen: (o) => door.setOpen(o), sync: (d) => door.setOpen(d.open) };
}

/**
 * What a wooden door that can be broken down shares: the shudder, the fall, the broken state.
 * Broken, the hinge stops (target closed): the leaf lies flat whether or not an open was asked
 * for first (the scene opens a door before it syncs its state), and the hinge never turns it.
 */
function breakable(door: DoorProp, b: ReturnType<typeof base>, extra: THREE.Object3D[]) {
  const leaf = leafOf(door);
  let broken = false;
  const breakOff = () => {
    broken = true;
    door.setOpen(false);
    extra.forEach((o) => (o.visible = false));
  };
  const lie = (k: number) => {
    // the leaf tears off its hinges and slams down flat, across the doorway
    const e = smooth01(k);
    leaf.rotation.set(-e * (Math.PI / 2) * 0.98, 0, 0);
    leaf.position.y = e * 0.03;
  };
  return {
    bash() {
      if (broken) return Promise.resolve();
      const calm = modelsReducedMotion() ? 0.3 : 1;
      const z0 = leaf.rotation.z;
      return b.tasks.play(0.35, (k) => {
        leaf.rotation.z = z0 + Math.sin(k * Math.PI * 6) * 0.03 * (1 - k) * calm;
        leaf.rotation.x = -Math.sin(k * Math.PI) * 0.06 * calm;
      });
    },
    smash() {
      if (broken) return Promise.resolve();
      breakOff();
      return b.tasks.play(0.5, (k) => lie(k * k));
    },
    setBroken() {
      breakOff();
      lie(1);
    },
    get broken() {
      return broken;
    },
  };
}

/** A padlock hung on a hasp, both faces, in the key's metal. */
function padlockParts(color: KeyColor, q: Quality) {
  return cached(`dw:padlock:${color}`, q, (k) => {
    const metal = `paint|${KEY_LOOK[color].metal}|0.35|0.9`;
    for (const sz of [-1, 1]) {
      const z = -0.04 + sz * 0.07;
      k.add('blackiron', T(rbox(k, 0.11, 0.05, 0.016, 0.005), 0.7, 0.5, -0.04 + sz * 0.044));
      k.add(metal, T(rbox(k, 0.085, 0.075, 0.032, 0.008), 0.7, 0.43, z));
      k.add('blackiron', T(torus(0.03, 0.007, 5, 12, Math.PI), 0.7, 0.468, z));
      k.add('soot', T(box(0.01, 0.025, 0.004), 0.7, 0.425, z + sz * 0.017));
    }
    // two crossed iron bands over each face
    for (const sz of [-1, 1]) for (const a of [-0.7, 0.7]) k.add('blackiron', T(rbox(k, 0.95, 0.035, 0.012, 0.004), 0.45, 0.42, -0.04 + sz * 0.04, 0, 0, a));
  });
}

/** A locked door: the ordinary door, banded in iron, a padlock of its key's colour on each face. */
function createLockedDoor(color: KeyColor, q: Quality): WorkedDoor {
  const door = createDoor(false, q);
  const b = base('locked_door');
  door.root.add(b.root);
  const leaf = leafOf(door);
  const lock = new THREE.Group();
  instance(padlockParts(color, q).parts, lock);
  leaf.add(lock);
  const brk = breakable(door, b, [lock]);
  let unlocked = false;
  return {
    root: door.root,
    setOpen: (open) => {
      if (!brk.broken) door.setOpen(open);
    },
    sync(d) {
      if (d.broken) brk.setBroken();
      else if (d.open) {
        unlocked = true;
        lock.visible = false;
        door.setOpen(true);
      }
    },
    unlock() {
      if (unlocked) return Promise.resolve();
      unlocked = true;
      const y0 = lock.position.y;
      return b.tasks.play(0.45, (k) => {
        // the shackle springs and the lock drops away
        lock.position.y = y0 - k * k * 0.4;
        lock.rotation.z = k * 0.6;
        if (k >= 1) lock.visible = false;
      });
    },
    bash: () => brk.bash(),
    smash: () => brk.smash(),
    update(dt, t) {
      door.update?.(dt, t);
      tickBase(b, dt, t);
    },
    dispose() {
      disposeBase(b);
      door.dispose();
    },
  };
}

/** A swollen door: wedged a little askew in its frame, planks nailed across, grit at its foot. */
function createStuckDoor(q: Quality): WorkedDoor {
  const door = createDoor(false, q);
  const b = base('stuck_door');
  door.root.add(b.root);
  const leaf = leafOf(door);
  const planks = new THREE.Group();
  instance(
    cached('dw:stuck_planks', q, (k) => {
      for (const sz of [-1, 1]) {
        k.add('wood', T(rbox(k, 0.86, 0.07, 0.02, 0.006), 0.45, 0.3, -0.04 + sz * 0.045, 0, 0, 0.12), { swap: true });
        k.add('wood', T(rbox(k, 0.86, 0.07, 0.02, 0.006), 0.45, 0.62, -0.04 + sz * 0.045, 0, 0, -0.08), { swap: true });
        for (const [x, y] of [
          [0.1, 0.25],
          [0.8, 0.35],
          [0.1, 0.65],
          [0.8, 0.59],
        ])
          k.add('iron', T(sphere(0.012, 6, 4), x, y, -0.04 + sz * 0.057));
      }
    }).parts,
    planks,
  );
  leaf.add(planks);
  // wedged: a slight tilt, and grit heaped at the foot of the leaf
  leaf.rotation.z = 0.02;
  const grit = new THREE.Group();
  instance(
    cached('dw:stuck_grit', q, (k) => {
      for (let i = 0; i < 5; i++) k.add('stoneDark', T(rock(i * 7 + 3, 0.045, 0), -0.3 + i * 0.15, 0.02, (i % 2 ? 1 : -1) * 0.12));
    }).parts,
    grit,
  );
  door.root.add(grit);
  const brk = breakable(door, b, [planks, grit]);
  return {
    root: door.root,
    setOpen: (open) => {
      if (!brk.broken) door.setOpen(open);
    },
    sync(d) {
      if (d.open) brk.setBroken();
    },
    bash: () => brk.bash(),
    smash: () => brk.smash(),
    update(dt, t) {
      door.update?.(dt, t);
      tickBase(b, dt, t);
    },
    dispose() {
      disposeBase(b);
      door.dispose();
    },
  };
}

/** The rune glyph cut into a seal or a stone: a ring and three strokes (one geometry, tinted by its material). */
function runeGlyph(): THREE.BufferGeometry {
  return cachedGeo('dw:rune_glyph', () => {
    const k = new Kit('medium');
    k.add('tint', torus(0.11, 0.009, 4, 28));
    k.add('tint', T(box(0.012, 0.2, 0.006), 0, 0, 0));
    k.add('tint', T(box(0.012, 0.11, 0.006), 0.035, 0.04, 0, 0, 0, -0.7));
    k.add('tint', T(box(0.012, 0.11, 0.006), -0.035, -0.04, 0, 0, 0, -0.7));
    return k.build()[0].geo;
  });
}

/** A rune-sealed door: a stone slab in the doorway's frame, a glowing rune on each face. */
function createRuneDoor(q: Quality): WorkedDoor {
  const door = createDoor(false, q);
  const b = base('rune_door');
  door.root.add(b.root);
  leafOf(door).visible = false;
  const slab = new THREE.Group();
  b.root.add(slab);
  instance(
    cached('dw:rune_slab', q, (k) => {
      const sh = new THREE.Shape();
      sh.moveTo(-0.45, 0.005);
      sh.lineTo(0.45, 0.005);
      sh.lineTo(0.45, 0.78);
      archPath(sh, 0.45, 0.78, 0.135, true);
      sh.lineTo(-0.45, 0.005);
      const g = extrude(sh, 0.13, 0.01, k.seg(8, 16, 24), 1);
      g.translate(0, 0, -0.065);
      k.add('stoneDark', g);
      // weathered banding across the slab
      for (const y of [0.22, 0.5]) for (const sz of [-1, 1]) k.add('soot', T(box(0.86, 0.006, 0.004), 0, y, sz * 0.071));
    }).parts,
    slab,
  );
  const runeMat = new THREE.MeshStandardMaterial({ color: '#141418', emissive: new THREE.Color(RUNE_UNSEEN), emissiveIntensity: 1.2, roughness: 0.5 });
  b.owned.push(runeMat);
  const glows: THREE.Sprite[] = [];
  for (const sz of [-1, 1]) {
    const g = new THREE.Mesh(runeGlyph(), runeMat);
    g.position.set(0, 0.5, sz * 0.077);
    slab.add(g);
    const halo = glowSprite(RUNE_UNSEEN, 0.6, 0.35);
    halo.position.set(0, 0.5, sz * 0.12);
    slab.add(halo);
    glows.push(halo);
  }
  const dust = poolOf(b, 40, 'normal');
  let open = false;
  let flare = 0;
  const color = (c: string) => {
    runeMat.emissive.set(c);
    for (const g of glows) g.material.color.set(c);
  };
  const sink = (k: number) => {
    slab.position.y = -smooth01(k) * (WALL_HEIGHT + 0.05);
    slab.visible = k < 0.999;
  };
  return {
    root: door.root,
    setOpen(o) {
      if (o && !open) {
        open = true;
        sink(1);
      }
    },
    sync(d, c) {
      if (c) color(c);
      if (d.open && !open) {
        open = true;
        sink(1);
      }
    },
    unseal() {
      if (open) return Promise.resolve();
      open = true;
      const calm = modelsReducedMotion();
      return b.tasks.play(1.2, (k) => {
        flare = k < 0.35 ? k / 0.35 : Math.max(0, 1 - (k - 0.35) * 2);
        if (k > 0.3) sink((k - 0.3) / 0.7);
        if (!calm && k > 0.3 && Math.random() < 0.5) fxDust(dust, (Math.random() - 0.5) * 0.9, 0.05, (Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.4, 0.6);
      });
    },
    update(dt, t) {
      door.update?.(dt, t);
      tickBase(b, dt, t);
      const pulse = modelsReducedMotion() ? 0 : 0.25 * Math.sin(t * 2.2);
      runeMat.emissiveIntensity = 1.1 + pulse + flare * 3;
      for (const g of glows) g.material.opacity = 0.3 + pulse * 0.4 + flare * 0.6;
    },
    dispose() {
      disposeBase(b);
      door.dispose();
    },
  };
}

/** An illusory wall: wall-faced leaves like a secret door's; once found it turns to a faint shimmer. */
function createIllusoryWall(walls?: SecretDoorWalls): WorkedDoor {
  const root = new THREE.Group();
  root.name = 'illusory_wall';
  const half = WALL_THICKNESS / 2 + 0.002;
  const owned: THREE.Material[] = [];
  const leaves: THREE.MeshStandardMaterial[] = [];
  const meshes: THREE.Mesh[] = [];
  for (const side of [1, -1]) {
    // faced like a secret door's leaf (props.ts createDoor): the wall's own brick scale
    const g = cachedGeo(`dw:illusion_leaf:${side}`, () => wallUV(box(1.0, WALL_HEIGHT, half).translate(0, WALL_HEIGHT / 2, (side * half) / 2)));
    const src = ((side > 0 ? walls?.front : walls?.back) ?? mat('wall')) as THREE.MeshStandardMaterial;
    const m = src.clone();
    m.transparent = true;
    owned.push(m);
    leaves.push(m);
    const leaf = new THREE.Mesh(g, m);
    leaf.castShadow = leaf.receiveShadow = true;
    root.add(leaf);
    meshes.push(leaf);
  }
  let seen = 0;
  let target = 0;
  const apply = (t: number) => {
    for (const m of leaves) {
      const shimmer = modelsReducedMotion() ? 0 : 0.06 * Math.sin(t * 2.6);
      m.opacity = 1 - seen * (0.72 - shimmer);
      m.depthWrite = seen < 0.5;
    }
    // a wall casts a shadow; the shimmer it turns into does not
    for (const leaf of meshes) leaf.castShadow = seen < 0.5;
  };
  apply(0);
  return {
    root,
    setOpen(o) {
      target = o ? 1 : 0;
    },
    sync(d) {
      if (d.open) seen = target = 1;
    },
    update(dt, t) {
      if (seen !== target) seen = target > seen ? Math.min(target, seen + dt / 0.8) : Math.max(target, seen - dt / 0.8);
      if (seen > 0) apply(t);
    },
    dispose() {
      owned.forEach((m) => m.dispose());
      root.removeFromParent();
    },
  };
}

// ---------------------------------------------------------------- the signs of a secret door

/**
 * A faint sign at a secret door, on both faces of its wall: hairline cracks and grit at the foot
 * (`cracks`), or a thin draught of dust drifting out of the seam (`draught`). Hidden once found.
 */
export function createSecretSign(kind: 'draught' | 'cracks', q: Quality): SetPiece {
  const b = base(`secret_${kind}`);
  const z = WALL_THICKNESS / 2 + 0.004;
  if (kind === 'cracks') {
    instance(
      cached('dw:cracks', q, (k) => {
        for (const sz of [-1, 1]) {
          // a jagged crack climbing from the floor, and a branch
          const pts = [
            [0.36, 0.0],
            [0.31, 0.14],
            [0.35, 0.27],
            [0.28, 0.41],
            [0.31, 0.55],
          ];
          for (let i = 0; i + 1 < pts.length; i++) {
            const [x0, y0] = pts[i];
            const [x1, y1] = pts[i + 1];
            const len = Math.hypot(x1 - x0, y1 - y0);
            k.add('soot', T(box(0.008, len, 0.004), sz * ((x0 + x1) / 2), (y0 + y1) / 2, sz * z, 0, 0, Math.atan2(x0 - x1, y1 - y0) * sz));
          }
          k.add('soot', T(box(0.006, 0.12, 0.004), sz * 0.24, 0.31, sz * z, 0, 0, 0.9 * sz));
          for (let i = 0; i < 3; i++) k.add('stone', T(rock(i * 5 + (sz > 0 ? 1 : 2), 0.025, 0), sz * (0.3 - i * 0.06), 0.012, sz * (z + 0.05 + i * 0.03)));
        }
      }).parts,
      b.root,
    );
    return { root: b.root, update: (dt, t) => tickBase(b, dt, t), dispose: () => disposeBase(b) };
  }
  // the draught: a few motes leaking along the floor out of the seam, both ways
  const N = q === 'low' ? 6 : 12;
  const pos = new Float32Array(N * 3);
  const seed = Array.from({ length: N }, (_, i) => ((i * 0.618) % 1) + 0.001);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pm = new THREE.PointsMaterial({ color: '#d8d0c0', size: 0.035, transparent: true, opacity: 0.45, depthWrite: false, sizeAttenuation: true });
  const pts = new THREE.Points(geo, pm);
  pts.frustumCulled = false;
  pts.userData.noAO = true;
  b.root.add(pts);
  b.owned.push(geo, pm);
  return {
    root: b.root,
    update(dt, t) {
      tickBase(b, dt, t);
      const speed = modelsReducedMotion() ? 0.15 : 0.35;
      for (let i = 0; i < N; i++) {
        const k = (seed[i] + t * speed * (0.6 + seed[i] * 0.6)) % 1;
        const side = i % 2 ? 1 : -1;
        pos[i * 3] = (seed[i] - 0.5) * 0.7 + Math.sin(t + i) * 0.03;
        pos[i * 3 + 1] = 0.04 + k * 0.12 + seed[i] * 0.05;
        pos[i * 3 + 2] = side * (z + k * 0.45);
      }
      geo.attributes.position.needsUpdate = true;
      pm.opacity = 0.4 * (modelsReducedMotion() ? 0.7 : 1);
    },
    dispose: () => disposeBase(b),
  };
}

// ---------------------------------------------------------------- keys

/** A key lying on the floor: bow, shaft and bit in its colour's metal, a soft glow, a slow turn. */
export function createKey(color: KeyColor, q: Quality): SetPiece {
  const b = base(`key_${color}`);
  const inner = new THREE.Group();
  inner.scale.setScalar(1.6);
  b.root.add(inner);
  instance(keyParts(color, q).parts, inner);
  const halo = glowSprite(KEY_LOOK[color].glow, 0.55, 0.45);
  halo.position.y = 0.08;
  b.root.add(halo);
  return {
    root: b.root,
    update(dt, t) {
      tickBase(b, dt, t);
      const calm = modelsReducedMotion();
      inner.position.y = calm ? 0.03 : 0.03 + Math.sin(t * 2) * 0.01;
      inner.rotation.y = calm ? 0.4 : t * 0.6;
      halo.material.opacity = calm ? 0.4 : 0.35 + 0.12 * Math.sin(t * 3);
    },
    dispose: () => disposeBase(b),
  };
}

/** The key's parts, lying flat: the bow's shape tells the colours apart (ring, trefoil, diamond). */
function keyParts(color: KeyColor, q: Quality) {
  return cached(`dw:key:${color}`, q, (k) => {
    const metal = `paint|${KEY_LOOK[color].metal}|0.35|0.9`;
    const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
    if (color === 'iron') k.add(metal, T(flat(torus(0.04, 0.009, 5, 14)), -0.07, 0.01, 0));
    else if (color === 'brass')
      for (let i = 0; i < 3; i++)
        k.add(metal, T(flat(torus(0.022, 0.007, 5, 10)), -0.075 + Math.cos((i * Math.PI * 2) / 3) * 0.024, 0.01, Math.sin((i * Math.PI * 2) / 3) * 0.024));
    else k.add(metal, T(box(0.06, 0.014, 0.06), -0.07, 0.01, 0, 0, Math.PI / 4, 0));
    k.add(metal, T(cyl(0.007, 0.007, 0.13, 6), 0.03, 0.01, 0, 0, 0, Math.PI / 2));
    k.add(metal, T(box(0.014, 0.012, 0.03), 0.085, 0.01, 0.016));
    k.add(metal, T(box(0.014, 0.012, 0.02), 0.06, 0.01, 0.012));
  });
}

// ---------------------------------------------------------------- switches

/** A switch on the board: worked (glows, then dims, its door opening elsewhere), and its colour. */
export interface SwitchPiece extends SetPiece {
  work(): Promise<void>;
  setUsed(used: boolean): void;
  setColor(c: string): void;
}

/** A rune stone: a standing stone on a plinth, a rune cut into its face that glows in its seal's colour. */
export function createRunestone(q: Quality): SwitchPiece {
  const b = base('runestone');
  const stone = new THREE.Group();
  b.root.add(stone);
  instance(
    cached('dw:runestone', q, (k) => {
      k.add('stoneDark', T(chipBlock(k, 0.5, 0.1, 0.4, 11, 0.02), 0, 0.05, 0));
      k.add('stone', T(chipBlock(k, 0.36, 0.72, 0.2, 23, 0.03), 0, 0.46, 0, 0, 0, 0.03));
      k.add('stone', T(chipBlock(k, 0.3, 0.12, 0.18, 31, 0.03), 0.01, 0.86, 0, 0, 0, -0.12));
      for (const y of [0.26, 0.7]) k.add('soot', T(box(0.37, 0.006, 0.004), 0, y, 0.102));
    }).parts,
    stone,
  );
  const runeMat = new THREE.MeshStandardMaterial({ color: '#141418', emissive: new THREE.Color(RUNE_UNSEEN), emissiveIntensity: 1.2, roughness: 0.5 });
  b.owned.push(runeMat);
  const glyph = new THREE.Mesh(runeGlyph(), runeMat);
  glyph.position.set(0, 0.5, 0.106);
  glyph.scale.setScalar(0.9);
  stone.add(glyph);
  const halo = glowSprite(RUNE_UNSEEN, 0.7, 0.35);
  halo.position.set(0, 0.5, 0.18);
  stone.add(halo);
  let used = false;
  let flare = 0;
  return {
    root: b.root,
    work() {
      return b.tasks.play(0.8, (k) => {
        flare = Math.sin(k * Math.PI);
        if (k >= 1) used = true;
      });
    },
    setUsed(u) {
      used = u;
    },
    setColor(c) {
      runeMat.emissive.set(c);
      halo.material.color.set(c);
    },
    update(dt, t) {
      tickBase(b, dt, t);
      const pulse = modelsReducedMotion() || used ? 0 : 0.25 * Math.sin(t * 2.2 + 1);
      runeMat.emissiveIntensity = (used ? 0.25 : 1.1 + pulse) + flare * 3;
      halo.material.opacity = (used ? 0.06 : 0.3 + pulse * 0.4) + flare * 0.6;
    },
    dispose: () => disposeBase(b),
  };
}

/**
 * A sconce on the wall behind its tile (local -Z): an iron bracket holding an unlit torch, like the
 * lit ones but cold. Found, a glint marks it; worked, the torch swings down like a lever.
 */
export function createSconce(q: Quality): SwitchPiece {
  const b = base('sconce');
  const at = new THREE.Group();
  at.position.set(0, 0.62, -0.5 + WALL_THICKNESS / 2);
  b.root.add(at);
  instance(
    cached('dw:sconce_bracket', q, (k) => {
      k.add('blackiron', T(rbox(k, 0.1, 0.16, 0.02, 0.006), 0, 0, 0.01));
      k.add('blackiron', T(cyl(0.008, 0.008, 0.12, 6), 0, -0.02, 0.07, Math.PI / 2 - 0.5, 0, 0));
      k.add('blackiron', T(torus(0.03, 0.006, 4, 12), 0, 0.02, 0.12, Math.PI / 2, 0, 0));
    }).parts,
    at,
  );
  const torch = new THREE.Group();
  torch.position.set(0, 0.02, 0.12);
  at.add(torch);
  instance(
    cached('dw:sconce_torch', q, (k) => {
      k.add('wood', T(cyl(0.016, 0.012, 0.3, 6), 0, 0.06, 0), { swap: true });
      k.add('cloth|#3b2e24', T(cyl(0.028, 0.022, 0.07, 8), 0, 0.2, 0));
      k.add('coal', T(sphere(0.022, 6, 4), 0, 0.24, 0, 0, 0, 0, 1, 0.6, 1));
    }).parts,
    torch,
  );
  const glint = glowSprite('#ffe9b0', 0.35, 0);
  glint.position.set(0, 0.2, 0.15);
  at.add(glint);
  let found = false;
  let used = false;
  let tilt = 0;
  return {
    root: b.root,
    work() {
      used = true;
      return b.tasks.play(0.5, (k) => {
        tilt = smooth01(k);
      });
    },
    setUsed(u) {
      used = u;
      tilt = u ? 1 : 0;
    },
    setColor(c) {
      // a found sconce glints; the colour is its seal's (always the pale one: a hidden way)
      found = c !== '';
    },
    update(dt, t) {
      tickBase(b, dt, t);
      torch.rotation.x = tilt * 0.9;
      const show = found && !used;
      glint.material.opacity = show ? (modelsReducedMotion() ? 0.4 : 0.3 + 0.2 * Math.sin(t * 4)) : 0;
    },
    dispose: () => disposeBase(b),
  };
}
