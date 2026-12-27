// The scene's firelight: a small pool of point lights handed to the explored light anchors
// (torches, braziers, altars, shrines, chandeliers, vents...) nearest the view, the active hero's
// lantern, braziers burning low or kindled, torch flames guttering as the Ash Tide rises, and a
// room's ill omen (its lights stutter and run cold).

import * as THREE from 'three';
import type { BiomeDef } from '../biomes';
import type { LightAnchor, Quality } from '../types';

/** A light the pool may light: `gain` scales it (a kindled brazier), `gutter` 0..1 is how much the tide makes it sputter. */
export interface AnchorEntry {
  anchor: LightAnchor;
  tile: number;
  obj: THREE.Object3D;
  gain?: number;
  gutter?: number;
}

/** A prop's flame cards, scaled about their base (braziers burn high or low, torches gutter). */
interface FlameCtl {
  obj: THREE.Object3D;
  pivot: THREE.Vector3;
  s: number;
}

interface Brazier {
  entry: AnchorEntry;
  flame: FlameCtl | null;
  /** 0 burning low … 1 kindled, eased towards `target`. */
  level: number;
  target: number;
  /** A kindling's flare, decaying from 1. */
  flare: number;
}

/** What the lights look at each frame. */
export interface LightView {
  time: number;
  /** The view's centre: the pool goes to the anchors nearest it. */
  target: THREE.Vector3;
  /** The active hero the lantern follows (null: none). */
  hero: { position: THREE.Vector3; shown: boolean } | null;
  /** Null before a quest is loaded. */
  explored: ((i: number) => boolean) | null;
  /** Room of each tile (for a room's omen). */
  region: ArrayLike<number> | null;
  /** 0..1: how far the tide makes the flames gutter. */
  gutter: number;
  reduced: boolean;
}

const TMP = new THREE.Vector3();
const COLD = new THREE.Color(0x7f9cff);

export class LightRig {
  readonly lantern = new THREE.PointLight(0xffb27a, 0, 7.5, 1.6);
  private pool: THREE.PointLight[] = [];
  private anchors: AnchorEntry[] = [];
  /** Braziers by id (`f<index in the quest's furniture>`). */
  private braziers = new Map<string, Brazier>();
  private torchFlames: FlameCtl[] = [];
  /** A room's ill omen: its lights flicker cold. */
  private omen: { t: number; dur: number; room: number } | null = null;
  private timer = 0;
  private biome: BiomeDef;
  private lamp = 1;

  constructor(
    private scene: THREE.Scene,
    biome: BiomeDef,
  ) {
    this.biome = biome;
  }

  /** The quest's setting tints the lantern and the torchlight; under a bright sky the lantern hardly shows (`lamp` 0..1). */
  setBiome(biome: BiomeDef, lamp = 1) {
    this.biome = biome;
    this.lamp = lamp;
    this.lantern.color.setHex(biome.lantern);
    this.pool.forEach((l) => l.color.setHex(biome.torch));
  }

  /** `manual` is a settings change; the FPS governor's steps keep the light count, so no shader recompiles. */
  setQuality(q: Quality, manual: boolean) {
    const size = manual ? (q === 'high' ? 8 : q === 'medium' ? 5 : 2) : this.pool.length;
    while (this.pool.length > size) {
      const l = this.pool.pop()!;
      this.scene.remove(l);
      l.dispose();
    }
    while (this.pool.length < size) {
      const l = new THREE.PointLight(this.biome.torch, 0, 6.5, 1.7);
      l.userData.anchor = null;
      this.scene.add(l);
      this.pool.push(l);
    }
  }

  /** Lets the pool light `anchor` (in `obj`'s space) while `entry.tile` is explored. */
  add(anchor: LightAnchor, tile: number, obj: THREE.Object3D, gutter?: number): AnchorEntry {
    const e: AnchorEntry = gutter === undefined ? { anchor, tile, obj } : { anchor, tile, obj, gutter };
    this.anchors.push(e);
    return e;
  }

  remove(anchor: LightAnchor) {
    this.anchors = this.anchors.filter((a) => a.anchor !== anchor);
    for (const l of this.pool) if ((l.userData.anchor as AnchorEntry | null)?.anchor === anchor) l.userData.anchor = null;
  }

  /** Forgets what was added for `root` (a prop freed with its chunk): its lights, flames and brazier. */
  forget(root: THREE.Object3D) {
    const gone = this.anchors.filter((a) => a.obj === root);
    for (const a of gone) this.remove(a.anchor);
    this.torchFlames = this.torchFlames.filter((f) => !isInside(f.obj, root));
    for (const [id, br] of this.braziers) if (br.entry.obj === root) this.braziers.delete(id);
  }

  /** A brazier (its light already added): it burns low until kindled. */
  addBrazier(id: string, entry: AnchorEntry, root: THREE.Object3D, lit: boolean) {
    const level = lit ? 1 : 0;
    entry.gutter = 1;
    this.braziers.set(id, { entry, flame: flameCtl(root), level, target: level, flare: 0 });
  }

  /** A torch's flame cards, to gutter with the tide. */
  addTorchFlame(root: THREE.Object3D) {
    const fl = flameCtl(root);
    if (fl) this.torchFlames.push(fl);
  }

  /** Braziers kindled now burn high; the others low. */
  setKindled(ids: string[]) {
    for (const [id, br] of this.braziers) br.target = ids.includes(id) ? 1 : 0;
  }

  /** A brazier kindles: it flares and burns high from now on. Returns where its flame burns (null: no such brazier). */
  kindle(id: string): THREE.Vector3 | null {
    const br = this.braziers.get(id);
    if (!br) return null;
    br.target = 1;
    br.flare = 1;
    const e = br.entry;
    e.obj.updateWorldMatrix(true, false);
    return new THREE.Vector3().copy(e.anchor.position).applyMatrix4(e.obj.matrixWorld);
  }

  /** A room's ill omen: every light in it flickers cold for `dur` seconds. */
  setOmen(room: number, dur: number) {
    this.omen = { t: 0, dur, room };
  }

  /** Forgets the quest's anchors, braziers, flames and omen (a new quest). */
  clear() {
    this.braziers.clear();
    this.torchFlames = [];
    this.omen = null;
    this.anchors = [];
    for (const l of this.pool) {
      l.userData.anchor = null;
      l.intensity = 0;
    }
  }

  /** Braziers burn high once kindled and low before; flames sink as the tide rises. */
  updateFlames(dt: number, gutter: number) {
    const g = gutter;
    for (const br of this.braziers.values()) {
      br.level += (br.target - br.level) * Math.min(1, dt * 2.5);
      br.flare = Math.max(0, br.flare - dt * 0.8);
      br.entry.gain = 0.45 + 0.85 * br.level + 1.6 * br.flare;
      br.entry.gutter = 1 - br.level;
      if (br.flame) setFlame(br.flame, (0.6 + 0.6 * br.level + 0.7 * br.flare) * (1 - 0.2 * g * (1 - br.level)));
    }
    const ts = 1 - 0.28 * g;
    for (const f of this.torchFlames) setFlame(f, ts);
  }

  /** Gives the pooled lights to the lit, explored anchors (torches, braziers, altars, open chests) nearest the view's centre. */
  private handOut(explored: (i: number) => boolean, centre: THREE.Vector3) {
    const active = new Set<AnchorEntry>();
    for (const l of this.pool) if (l.userData.anchor) active.add(l.userData.anchor as AnchorEntry);
    const ranked = this.anchors
      .filter((a) => a.anchor.intensity > 0 && explored(a.tile))
      .map((a) => {
        a.obj.updateWorldMatrix(true, false);
        const wp = a.anchor.position.clone().applyMatrix4(a.obj.matrixWorld);
        // Slight hysteresis (0.6 units) prevents pooled lights popping while panning
        const raw = Math.sqrt(wp.distanceToSquared(centre));
        return { a, wp, d: active.has(a) ? raw - 0.6 : raw };
      })
      .sort((x, y) => x.d - y.d)
      .slice(0, this.pool.length);
    this.pool.forEach((l, i) => {
      const r = ranked[i];
      if (!r) {
        l.userData.anchor = null;
        return;
      }
      if (l.userData.anchor !== r.a) {
        l.userData.anchor = r.a;
        l.intensity = 0;
        l.color.set(r.a.anchor.color);
      }
      l.position.copy(r.wp);
    });
  }

  update(dt: number, v: LightView) {
    const time = v.time;
    // the lantern follows the active hero
    const f = v.hero;
    const want = f && f.shown ? 1 : 0;
    // the hero's lantern shrinks a little as the tide rises
    this.lantern.intensity += ((want ? 5.5 * this.lamp * (1 - 0.25 * v.gutter) : 0) - this.lantern.intensity) * Math.min(1, dt * 5);
    if (f) {
      this.lantern.position.copy(f.position).add(TMP.set(0.15, 1.25, 0.1));
    }
    this.timer -= dt;
    if (this.timer <= 0 && v.explored) {
      this.timer = 0.3;
      this.handOut(v.explored, v.target);
    }
    const reduced = v.reduced;
    const tide = v.gutter;
    // a room's ill omen: its lights stutter and run cold
    let omenEnv = 0;
    const om = this.omen;
    if (om) {
      om.t += dt;
      const u = om.t / om.dur;
      omenEnv = u < 0.15 ? u / 0.15 : 1 - THREE.MathUtils.smoothstep(u, 0.6, 1);
      if (u >= 1) {
        this.omen = null;
        omenEnv = 0;
        for (const l of this.pool) {
          const a = l.userData.anchor as AnchorEntry | null;
          if (a) l.color.set(a.anchor.color);
        }
        this.lantern.color.setHex(this.biome.lantern);
      }
    }
    this.pool.forEach((l, i) => {
      const a = l.userData.anchor as AnchorEntry | null;
      let target = 0;
      if (a) {
        // the rising tide makes torches and low braziers sputter and sink
        const gut = tide * (a.gutter ?? 0);
        const fl = reduced ? 0 : a.anchor.flicker * (1 + 2.2 * gut);
        const n = Math.sin(time * 11 + i * 3.1) * 0.5 + Math.sin(time * 23.7 + i) * 0.3 + Math.sin(time * 5.3 + i * 1.7) * 0.2;
        const dip = reduced ? 0 : gut * 0.3 * Math.max(0, Math.sin(time * 1.7 + i * 2.3) * Math.sin(time * 0.9 + i));
        target = a.anchor.intensity * (a.gain ?? 1) * (1 - 0.3 * gut - dip) * (1 + n * 0.18 * fl);
        if (omenEnv > 0 && v.region?.[a.tile] === om!.room) {
          const stutter = reduced ? 0.45 : Math.sin(time * 41 + i * 7) * Math.sin(time * 17.3 + i * 3) > 0.05 ? 1 : 0.1;
          target *= 1 - omenEnv * (1 - stutter) * 0.9 - omenEnv * 0.15;
          l.color.set(a.anchor.color).lerp(COLD, omenEnv * 0.75);
        }
      }
      l.intensity += (target - l.intensity) * Math.min(1, dt * (omenEnv > 0 ? 20 : 8));
    });
    if (omenEnv > 0) {
      this.lantern.color.setHex(this.biome.lantern).lerp(COLD, omenEnv * 0.6);
      const stutter = reduced ? 0.6 : Math.sin(time * 37) * Math.sin(time * 13.1 + 1) > 0.1 ? 1 : 0.25;
      this.lantern.intensity *= 1 - omenEnv * (1 - stutter) * 0.8;
    }
  }

  dispose() {
    this.pool.forEach((l) => l.dispose());
  }
}

function isInside(o: THREE.Object3D, root: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true;
  return false;
}

/** The flame cards of a prop (torch, brazier), to scale about their base; null if it has none. */
function flameCtl(root: THREE.Object3D): FlameCtl | null {
  const obj = root.getObjectByName('flames');
  const mesh = obj?.children.find((c) => (c as THREE.Mesh).geometry?.getAttribute('aCenter')) as THREE.Mesh | undefined;
  if (!obj || !mesh) return null;
  const a = mesh.geometry.getAttribute('aCenter');
  const pivot = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) pivot.add(TMP.set(a.getX(i), a.getY(i), a.getZ(i)));
  // where the flames stand (scaling about it keeps them in their bowl or on their torch)
  pivot.divideScalar(Math.max(1, a.count)).applyMatrix4(obj.matrix);
  return { obj, pivot, s: 1 };
}

function setFlame(f: FlameCtl, s: number) {
  if (Math.abs(s - f.s) < 0.004) return;
  f.s = s;
  f.obj.scale.setScalar(s);
  f.obj.position.copy(f.pivot).multiplyScalar(1 - s);
  f.obj.updateMatrix();
}
