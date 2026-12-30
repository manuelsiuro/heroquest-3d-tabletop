// A modelled door (content/scenery) in place of the game's own, whatever its kind: plain, locked, swollen,
// rune-sealed or secret. The names of its moving parts say what goes when (blender/scenery/walls.py):
// `leaf…` opens and is what falls when the door is broken, `key` and `lock…` drop when it is unlocked,
// `extra…` goes when it is broken, `rune` glows in its rune's colour.

import * as THREE from 'three';
import { smooth01 } from '../../lib/math';
import type { DoorProp, Quality } from '../types';
import { base, disposeBase, tickBase } from './pieceKit';
import { createSecretSign, KEY_LOOK, RUNE_UNSEEN, type WorkedDoor, type WorkedDoorSpec } from './doorworks';
import { modelsReducedMotion } from './motion';
import { createScenery } from './scenery';

/** Gives every mesh under `part` a material of its own. */
function ownMaterial(part: THREE.Object3D, owned: Array<{ dispose(): void }>, change: (m: THREE.MeshStandardMaterial) => void) {
  part.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = (o.material as THREE.MeshStandardMaterial).clone();
    change(m);
    owned.push(m);
    o.material = m;
  });
}

/** The door `d` as its look `id` shows it, or null if that model is not loaded. */
export function createLookDoor(d: WorkedDoorSpec, id: string | undefined, q: Quality): WorkedDoor | null {
  const door = createScenery(id, q);
  if (!door) return null;
  const b = base('look_door');
  door.root.add(b.root);
  const parts: THREE.Object3D[] = [];
  door.root.traverse((o) => void (o.name.startsWith('move_') && parts.push(o)));
  const named = (prefix: string) => parts.filter((o) => o.name.startsWith(`move_${prefix}`));
  const leaves = named('leaf');
  const locks = [...named('key'), ...named('lock')];
  const extras = [...named('extra'), ...locks];
  const rune = door.part('rune');
  const glow: THREE.MeshStandardMaterial[] = [];
  if (d.lock !== undefined) for (const k of named('key')) ownMaterial(k, b.owned, (m) => m.color.set(KEY_LOOK[d.lock!].metal));
  if (rune)
    ownMaterial(rune, b.owned, (m) => {
      m.emissive.set(RUNE_UNSEEN);
      m.emissiveIntensity = 1.2;
      glow.push(m);
    });
  const sign = d.hint && d.secret ? createSecretSign(d.hint, q) : null;
  if (sign) door.root.add(sign.root);

  /** A secret door's light would give it away: none until it is found. */
  let dark = d.secret;
  if (dark && door.light) door.light.intensity = 0;

  let broken = false;
  let unlocked = false;
  let flare = 0;
  const hide = (list: THREE.Object3D[]) => list.forEach((o) => (o.visible = false));
  /** The leaves torn off their hinges, down flat across the doorway. */
  const lie = (k: number) =>
    leaves.forEach((leaf, n) => {
      leaf.rotation.set(-smooth01(k) * (Math.PI / 2) * 0.98, 0, 0);
      leaf.position.y = smooth01(k) * (0.03 + n * 0.02);
    });
  const breakOff = () => {
    broken = true;
    door.hold(true);
    hide(extras);
  };
  const setOpen: DoorProp['setOpen'] = (o) => {
    if (!broken) door.setOpen(o);
  };
  return {
    root: door.root,
    light: door.light,
    setOpen,
    sync(s, color) {
      if (sign) sign.root.visible = !s.found;
      dark = d.secret && !s.found && !s.open;
      if (color) for (const m of glow) m.emissive.set(color);
      if (!broken && (s.broken || (d.stuck && s.open))) {
        breakOff();
        lie(1);
      } else if (s.open) {
        unlocked = true;
        hide(locks);
        setOpen(true);
      }
    },
    unlock() {
      if (unlocked) return Promise.resolve();
      unlocked = true;
      const from = locks.map((o) => o.position.y);
      return b.tasks.play(0.45, (k) => {
        locks.forEach((o, n) => (o.position.y = from[n] - k * k * 0.4));
        if (k >= 1) hide(locks);
      });
    },
    bash() {
      if (broken) return Promise.resolve();
      const calm = modelsReducedMotion() ? 0.3 : 1;
      door.hold(true);
      return b.tasks.play(0.35, (k) => {
        for (const leaf of leaves) leaf.rotation.set(-Math.sin(k * Math.PI) * 0.06 * calm, 0, Math.sin(k * Math.PI * 6) * 0.03 * (1 - k) * calm);
        if (k >= 1 && !broken) door.hold(false);
      });
    },
    smash() {
      if (broken) return Promise.resolve();
      breakOff();
      return b.tasks.play(0.5, (k) => lie(k * k));
    },
    unseal() {
      setOpen(true);
      return b.tasks.play(1.2, (k) => void (flare = k < 0.35 ? k / 0.35 : Math.max(0, 1 - (k - 0.35) * 2)));
    },
    update(dt, t) {
      door.update?.(dt, t);
      if (dark && door.light) door.light.intensity = 0;
      tickBase(b, dt, t);
      if (sign?.root.visible) sign.update(dt, t);
      const pulse = modelsReducedMotion() ? 0 : 0.25 * Math.sin(t * 2.2);
      for (const m of glow) m.emissiveIntensity = 1.1 + pulse + flare * 3;
    },
    dispose() {
      sign?.dispose();
      disposeBase(b);
      door.dispose();
    },
  };
}
