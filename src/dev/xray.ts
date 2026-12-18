// Developer x-ray (dev server only): markers drawn through walls for what the
// players cannot see yet: secret doors not found, hidden traps, closed chests.

import * as THREE from 'three';
import { boardOfState } from '../engine/queries';
import { DX, DY, GameState } from '../engine/types';
import { tileToWorld } from '../render/scene/tiles';
import type { World } from '../render/scene/world';

export const XRAY_COLORS = { door: '#c77dff', trap: '#ff4d4d', chest: '#ffc94d', chestTrap: '#ff8a3d' } as const;

const mat = (color: string) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, toneMapped: false });

export class XRay {
  private group = new THREE.Group();
  private geo = {
    ring: new THREE.RingGeometry(0.28, 0.4, 32).rotateX(-Math.PI / 2),
    pillar: new THREE.BoxGeometry(0.16, 1.1, 0.16).translate(0, 0.55, 0),
    gem: new THREE.OctahedronGeometry(0.16),
  };
  private mats = {
    door: mat(XRAY_COLORS.door),
    trap: mat(XRAY_COLORS.trap),
    chest: mat(XRAY_COLORS.chest),
    chestTrap: mat(XRAY_COLORS.chestTrap),
  };

  constructor(private world: World) {
    this.group.name = 'dev-xray';
    this.group.renderOrder = 999;
    world.scene.add(this.group);
  }

  update(s: GameState) {
    this.group.clear();
    const b = boardOfState(s);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Vector3) => {
      const o = new THREE.Mesh(g, m);
      o.position.copy(p);
      o.renderOrder = 999;
      this.group.add(o);
    };
    for (const d of s.doors) {
      if (!d.secret || d.found) continue;
      const p = tileToWorld(b, d.x, d.y);
      p.x += DX[d.d] * 0.5;
      p.z += DY[d.d] * 0.5;
      add(this.geo.pillar, this.mats.door, p);
    }
    for (const t of s.traps) if (!t.found && !t.spent) add(this.geo.ring, this.mats.trap, tileToWorld(b, t.x, t.y).setY(0.06));
    for (const c of s.chests) {
      if (c.opened) continue;
      add(this.geo.gem, c.trap ? this.mats.chestTrap : this.mats.chest, tileToWorld(b, c.x, c.y).setY(1.25));
    }
  }

  dispose() {
    this.world.scene.remove(this.group);
    Object.values(this.geo).forEach((g) => g.dispose());
    Object.values(this.mats).forEach((m) => m.dispose());
  }
}

/**
 * Looks straight down on the whole board. The zoom limit is lifted for it, and comes back as
 * soon as the camera is within the usual limit again (the player zooms in, or a view preset).
 */
export function frameWholeMap(world: World, s: GameState) {
  const b = boardOfState(s);
  const cam = world.camera;
  const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const dist = Math.max(b.h / 2 / tan, b.w / 2 / (tan * cam.aspect)) * 1.12 + 2;
  const controls = world.controls;
  const limit = controls.maxDistance;
  if (dist + 1 > limit) {
    controls.maxDistance = dist + 1;
    const restore = () => {
      if (cam.position.distanceTo(controls.target) > limit) return;
      controls.maxDistance = limit;
      controls.removeEventListener('change', restore);
    };
    controls.addEventListener('change', restore);
  }
  world.pan(0, 0); // stop following the active hero
  world.controls.target.set(0, 0, 0);
  cam.position.set(0, dist * Math.cos(0.12), dist * Math.sin(0.12));
  world.controls.update();
}
