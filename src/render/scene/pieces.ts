// The room pieces of 0.8 on the board: powder barrels, chandeliers, levers, warden statues and
// rope bridges (GameState.pieces), the bones a fallen skeleton leaves (GameState.bones) and the
// ritual circles under chanting cultists. Built from the state at load, kept in step by `sync`
// and played by the animator through the methods below. Nothing here is picked: the board's
// ground-plane pick finds the tile under a piece, so tall parts never steal another tile's tap.

import * as THREE from 'three';
import type { Board } from '../../engine/board';
import type { GameState, PieceState, PieceType } from '../../engine/types';
import {
  createBarrel,
  createBonePile,
  createBridge,
  createChandelier,
  createLever,
  createRitualCircle,
  createStatue,
  decal,
  decalMaterial,
  scorchTex,
  type BarrelProp,
  type BonePileProp,
  type BridgeProp,
  type ChandelierProp,
  type LeverProp,
  type RitualCircleProp,
  type SetPiece,
  type StatueProp,
  type Tile,
} from '../models/setpieces';
import type { FxSystem, LightAnchor, Quality } from '../types';
import { tileToWorld } from './board';

/** What the pieces need from the scene that owns them. */
export interface PieceHost {
  fx: FxSystem;
  addLight(anchor: LightAnchor, tile: number, obj: THREE.Object3D): void;
  removeLight(anchor: LightAnchor): void;
  shake(amount: number): void;
  reduced(): boolean;
  explored(i: number): boolean;
  /** Rotation that turns a prop's front away from the nearest wall. */
  facing(x: number, y: number): number;
}

interface Entry {
  type: PieceType;
  prop: SetPiece;
  tiles: number[];
  x: number;
  y: number;
  /** Barrel blown, chandelier fallen, bridge cut. */
  spent: boolean;
  /** An animation of its own is running: sync leaves it alone. */
  busy: boolean;
  /** Its light is in the scene's pool. */
  lit: boolean;
}

interface Circle {
  prop: RitualCircleProp;
  tile: number;
  busy: boolean;
}

interface Tween {
  t: number;
  dur: number;
  fn(k: number): void;
  done(): void;
}

/** The scorch a blown barrel leaves (built when a quest loads with the barrel already gone). */
function scorchMark(): SetPiece {
  const root = new THREE.Group();
  root.name = 'scorch';
  const mat = decalMaterial(scorchTex(), '#ffffff', false, 0.85);
  root.add(decal(1.1, mat, 0.004, 1));
  return { root, update() {}, dispose: () => mat.dispose() };
}

/** Runs a set piece's update for `sec` seconds at once (a state reached without watching it). */
function fastForward(p: SetPiece, sec: number) {
  for (let t = 0; t < sec; t += 0.05) p.update(0.05, t);
}

export class PieceLayer {
  readonly root = new THREE.Group();
  private entries = new Map<string, Entry>();
  private bones = new Map<string, { prop: BonePileProp; tile: number; busy: boolean }>();
  private circles = new Map<string, Circle>();
  /** Circles breaking or flaring out: played to the end, then dropped. */
  private dying: Circle[] = [];
  private tweens: Tween[] = [];

  constructor(
    private b: Board,
    private quality: Quality,
    private host: PieceHost,
  ) {
    this.root.name = 'pieces';
  }

  private at(x: number, y: number) {
    return tileToWorld(this.b, x, y);
  }

  private tile(x: number, y: number) {
    return y * this.b.w + x;
  }

  private tween(dur: number, fn: (k: number) => void): Promise<void> {
    return new Promise((done) => {
      if (dur <= 0.011) {
        fn(1);
        done();
        return;
      }
      this.tweens.push({ t: 0, dur, fn, done });
    });
  }

  // ---------------------------------------------------------------- building

  private build(p: PieceState): Entry {
    const q = this.quality;
    const tile = this.tile(p.x, p.y);
    let prop: SetPiece;
    let tiles = [tile];
    let spent = false;
    switch (p.type) {
      case 'barrel':
        if (p.gone) {
          prop = scorchMark();
          spent = true;
        } else prop = createBarrel(q);
        break;
      case 'chandelier': {
        const c = createChandelier(q);
        if (p.gone) {
          void c.fall();
          fastForward(c, 2.2);
          spent = true;
        }
        prop = c;
        break;
      }
      case 'lever': {
        const l = createLever(q);
        l.setOn(Boolean(p.on));
        prop = l;
        break;
      }
      case 'statue':
        prop = createStatue(q);
        break;
      case 'bridge': {
        tiles = p.tiles?.length ? p.tiles.slice() : [tile];
        const grid: Tile[] = tiles.map((i) => [i % this.b.w, Math.floor(i / this.b.w)]);
        const br = createBridge(grid, q);
        if (p.gone) {
          void br.cut();
          fastForward(br, 1.9);
          spent = true;
        }
        prop = br;
        break;
      }
    }
    if (p.type === 'bridge') prop.root.position.copy(this.at(0, 0));
    else {
      prop.root.position.copy(this.at(p.x, p.y));
      // levers and statues turn their face into the room; barrels and chandeliers get a little variety
      prop.root.rotation.y = p.type === 'lever' || p.type === 'statue' ? this.host.facing(p.x, p.y) : ((tile * 2654435761) % 628) / 100;
    }
    this.root.add(prop.root);
    const e: Entry = { type: p.type, prop, tiles, x: p.x, y: p.y, spent, busy: false, lit: false };
    // a chandelier's candles light the room; a barrel lights only while it blows
    if (p.type === 'chandelier' && prop.light) {
      this.host.addLight(prop.light, tile, prop.root);
      e.lit = true;
    }
    prop.root.visible = tiles.some((i) => this.host.explored(i));
    return e;
  }

  private drop(id: string) {
    const e = this.entries.get(id);
    if (!e) return;
    if (e.lit && e.prop.light) this.host.removeLight(e.prop.light);
    e.prop.dispose();
    e.prop.root.removeFromParent();
    this.entries.delete(id);
  }

  // ---------------------------------------------------------------- state

  /** Makes every piece, bone pile and ritual circle match the state (no animation). */
  sync(s: GameState) {
    const seen = new Set<string>();
    for (const p of s.pieces ?? []) {
      seen.add(p.id);
      let e = this.entries.get(p.id);
      if (e?.busy) continue;
      if (p.type === 'statue' && p.gone) {
        // sunk into a chasm: the tile is rubble now
        this.drop(p.id);
        continue;
      }
      // a barrel or chandelier gone, or a bridge cut, without its event played: rebuild as it is now
      if (e && p.gone && !e.spent) {
        this.drop(p.id);
        e = undefined;
      }
      if (!e) {
        e = this.build(p);
        this.entries.set(p.id, e);
      }
      if (p.type === 'lever') {
        const l = e.prop as LeverProp;
        if (l.on !== Boolean(p.on)) l.setOn(Boolean(p.on));
      }
      if (p.type === 'statue' && (e.x !== p.x || e.y !== p.y)) {
        e.x = p.x;
        e.y = p.y;
        e.tiles = [this.tile(p.x, p.y)];
        e.prop.root.position.copy(this.at(p.x, p.y));
      }
    }
    for (const id of [...this.entries.keys()]) if (!seen.has(id)) this.drop(id);

    // skeleton bones waiting to rise
    const bones = new Set<string>();
    for (const bn of s.bones ?? []) {
      bones.add(bn.id);
      if (!this.bones.has(bn.id)) this.addBones(bn.id, bn.x, bn.y, false);
    }
    for (const [id, bp] of this.bones) if (!bones.has(id) && !bp.busy) this.dropBones(id);

    // ritual circles under chanting cultists
    const rites = new Set<string>();
    for (const m of s.monsters) {
      if (!m.alive || m.ritual === undefined) continue;
      rites.add(m.id);
      const c = this.circles.get(m.id) ?? this.addCircle(m.id, m.x, m.y);
      if (!c.busy) {
        c.prop.root.position.copy(this.at(m.x, m.y));
        c.tile = this.tile(m.x, m.y);
        c.prop.progress(ritualProgress(s.round, m.ritual));
      }
    }
    for (const [id, c] of this.circles) if (!rites.has(id) && !c.busy) this.dropCircle(id);
    this.gate();
  }

  /** Only what stands on explored ground shows. */
  gate() {
    const ex = (i: number) => this.host.explored(i);
    for (const e of this.entries.values()) e.prop.root.visible = e.busy || e.tiles.some(ex);
    for (const bp of this.bones.values()) bp.prop.root.visible = bp.busy || ex(bp.tile);
    for (const c of this.circles.values()) c.prop.root.visible = c.busy || ex(c.tile);
  }

  /** Tiles pieces stand on (scattered floor decor keeps off them). */
  tiles(): number[] {
    const out: number[] = [];
    for (const e of this.entries.values()) out.push(...e.tiles);
    return out;
  }

  // ---------------------------------------------------------------- events

  /** A barrel's fuse and blast; resolves at the blast (the fire and smoke play on). */
  explode(id: string): Promise<void> {
    const e = this.entries.get(id);
    if (!e || e.type !== 'barrel' || e.spent) return Promise.resolve();
    const barrel = e.prop as BarrelProp;
    e.spent = true;
    e.busy = true;
    e.prop.root.visible = true;
    this.host.addLight(barrel.light, e.tiles[0], barrel.root);
    e.lit = true;
    let blast!: () => void;
    const boom = new Promise<void>((r) => (blast = r));
    void barrel
      .explode(() => blast())
      .then(() => {
        e.busy = false;
        if (e.lit) this.host.removeLight(barrel.light);
        e.lit = false;
      });
    return boom;
  }

  /** The chandelier's chain lets go; resolves when the ring hits the floor (the crash plays on). */
  dropChandelier(id: string): Promise<void> {
    const e = this.entries.get(id);
    if (!e || e.type !== 'chandelier' || e.spent) return Promise.resolve();
    e.spent = true;
    e.busy = true;
    e.prop.root.visible = true;
    void (e.prop as ChandelierProp).fall().then(() => (e.busy = false));
    // the fall from the hanging height to the floor (see createChandelier)
    return this.tween(Math.sqrt((2 * 0.92) / 14), () => {});
  }

  /** Where a chandelier hangs. */
  chandelierAt(id: string): [number, number] | null {
    const e = this.entries.get(id);
    return e && e.type === 'chandelier' ? [e.x, e.y] : null;
  }

  /** Where a piece stands (a bridge: its middle tile). */
  where(id: string): [number, number] | null {
    const e = this.entries.get(id);
    if (!e) return null;
    if (e.type !== 'bridge') return [e.x, e.y];
    const i = e.tiles[Math.floor(e.tiles.length / 2)];
    return [i % this.b.w, Math.floor(i / this.b.w)];
  }

  pullLever(id: string, on: boolean): Promise<void> {
    const e = this.entries.get(id);
    if (!e || e.type !== 'lever') return Promise.resolve();
    e.busy = true;
    return (e.prop as LeverProp).pull(on).then(() => {
      e.busy = false;
    });
  }

  /** A statue grinds one tile to (x, y); `filled`: then it topples into the chasm there and is gone. */
  async shove(id: string, x: number, y: number, filled: boolean): Promise<void> {
    const e = this.entries.get(id);
    if (!e || e.type !== 'statue') return;
    const statue = e.prop as StatueProp;
    e.busy = true;
    // the slide runs in the statue's own (turned) frame
    const v = new THREE.Vector3(x - e.x, 0, y - e.y).applyAxisAngle(UP, -statue.root.rotation.y);
    await statue.slide(Math.round(v.x), Math.round(v.z));
    e.x = x;
    e.y = y;
    e.tiles = [this.tile(x, y)];
    statue.root.position.copy(this.at(x, y));
    if (!filled) {
      e.busy = false;
      return;
    }
    // over the edge: it tips forward and drops out of sight into the dark
    const r = statue.root;
    const reduced = this.host.reduced();
    // tipping forward: about the horizontal axis across the push (in the statue's frame)
    const ax = new THREE.Vector3(v.z, 0, -v.x).normalize();
    const q0 = r.quaternion.clone();
    const y0 = r.position.y;
    this.host.fx.burst('dust', this.at(x, y).setY(0.4));
    await this.tween(reduced ? 0.4 : 1.0, (k) => {
      const e2 = k * k;
      r.position.y = y0 - e2 * 2.4;
      if (!reduced) r.quaternion.copy(q0).multiply(TMPQ.setFromAxisAngle(ax, 0.9 * Math.min(1, k * 1.6)));
    });
    this.host.fx.burst('crash', this.at(x, y));
    this.host.shake(0.12);
    e.busy = false;
    this.drop(id);
  }

  /** The bridge's ropes are cut; resolves when its planks have fallen (the posts stay). */
  cut(id: string): Promise<void> {
    const e = this.entries.get(id);
    if (!e || e.type !== 'bridge' || e.spent) return Promise.resolve();
    e.spent = true;
    e.busy = true;
    e.prop.root.visible = true;
    return (e.prop as BridgeProp).cut().then(() => {
      e.busy = false;
    });
  }

  // ---------------------------------------------------------------- bones

  /** A skeleton's bones lying on (x, y); `fresh`: it just fell there (dust). */
  addBones(id: string, x: number, y: number, fresh: boolean) {
    if (this.bones.has(id)) return;
    const prop = createBonePile(this.quality);
    prop.root.position.copy(this.at(x, y));
    prop.root.rotation.y = ((this.tile(x, y) * 40503) % 628) / 100;
    this.root.add(prop.root);
    const tile = this.tile(x, y);
    this.bones.set(id, { prop, tile, busy: false });
    prop.root.visible = this.host.explored(tile);
    if (fresh) this.host.fx.burst('dust', this.at(x, y).setY(0.2));
  }

  hasBones(id: string) {
    return this.bones.has(id);
  }

  private dropBones(id: string) {
    const bp = this.bones.get(id);
    if (!bp) return;
    bp.prop.dispose();
    bp.prop.root.removeFromParent();
    this.bones.delete(id);
  }

  /** The bones stand up again; resolves as the frame flashes (show the figure then). */
  async rise(id: string): Promise<void> {
    const bp = this.bones.get(id);
    if (!bp) return;
    bp.busy = true;
    bp.prop.root.visible = true;
    await bp.prop.reassemble();
    this.dropBones(id);
  }

  /** A hero's heel on the bones: they shatter and are gone. */
  async crush(id: string): Promise<void> {
    const bp = this.bones.get(id);
    if (!bp) return;
    bp.busy = true;
    const r = bp.prop.root;
    this.host.fx.burst('bonebreak', r.position.clone().setY(0.1));
    await this.tween(this.host.reduced() ? 0.15 : 0.3, (k) => {
      r.scale.set(1 + 0.25 * k, Math.max(0.05, 1 - k), 1 + 0.25 * k);
    });
    this.dropBones(id);
  }

  // ---------------------------------------------------------------- rituals

  private addCircle(id: string, x: number, y: number): Circle {
    const prop = createRitualCircle(this.quality);
    prop.root.position.copy(this.at(x, y));
    this.root.add(prop.root);
    const tile = this.tile(x, y);
    this.host.addLight(prop.light, tile, prop.root);
    const c: Circle = { prop, tile, busy: false };
    this.circles.set(id, c);
    prop.root.visible = this.host.explored(tile);
    return c;
  }

  private dropCircle(id: string) {
    const c = this.circles.get(id);
    if (!c) return;
    this.circles.delete(id);
    this.disposeCircle(c);
  }

  private disposeCircle(c: Circle) {
    this.host.removeLight(c.prop.light);
    c.prop.dispose();
    c.prop.root.removeFromParent();
  }

  hasCircle(id: string) {
    return this.circles.has(id);
  }

  /** A cultist begins a ritual on (x, y): the circle kindles under it. */
  ritualBegin(id: string, x: number, y: number) {
    const c = this.circles.get(id) ?? this.addCircle(id, x, y);
    c.prop.root.visible = true;
    c.prop.progress(0.4);
    this.host.fx.burst('embers', this.at(x, y));
  }

  /** The circle's brightness (0..1) as the ritual nears completion. */
  ritualProgress(id: string, p: number) {
    this.circles.get(id)?.prop.progress(p);
  }

  /** The ritual completes: the circle blazes up, then burns out. Resolves at the flare's height. */
  async ritualDone(id: string): Promise<void> {
    const c = this.circles.get(id);
    if (!c) return;
    this.circles.delete(id);
    this.dying.push(c);
    c.busy = true;
    c.prop.progress(1);
    const at = c.prop.root.position.clone().setY(0.3);
    await this.tween(this.host.reduced() ? 0.2 : 0.45, () => {});
    this.host.fx.burst('ritual', at);
    this.host.shake(0.08);
    // the spent circle fades out as the rite's power leaves it
    void c.prop.break().then(() => this.retire(c));
  }

  /** The ritual is broken: the circle cracks and gutters out. */
  ritualBroken(id: string): Promise<void> {
    const c = this.circles.get(id);
    if (!c) return Promise.resolve();
    this.circles.delete(id);
    this.dying.push(c);
    c.busy = true;
    return c.prop.break().then(() => this.retire(c));
  }

  private retire(c: Circle) {
    // the scorched ring lingers a moment, then sinks away
    const r = c.prop.root;
    void this.tween(1.2, (k) => (r.position.y = -0.02 * k)).then(() => {
      this.dying = this.dying.filter((d) => d !== c);
      this.disposeCircle(c);
    });
  }

  // ---------------------------------------------------------------- frame

  update(dt: number, time: number) {
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.dur);
      tw.fn(k);
      if (k >= 1) {
        this.tweens.splice(i, 1);
        tw.done();
      }
    }
    for (const e of this.entries.values()) if (e.prop.root.visible || e.busy) e.prop.update(dt, time);
    for (const bp of this.bones.values()) if (bp.prop.root.visible || bp.busy) bp.prop.update(dt, time);
    for (const c of this.circles.values()) c.prop.update(dt, time);
    for (const c of this.dying) c.prop.update(dt, time);
  }

  setQuality(q: Quality) {
    // new pieces use the new tier; built ones keep theirs (no rebuild mid-quest)
    this.quality = q;
  }

  dispose() {
    for (const tw of this.tweens) tw.done();
    this.tweens = [];
    for (const id of [...this.entries.keys()]) this.drop(id);
    for (const id of [...this.bones.keys()]) this.dropBones(id);
    for (const id of [...this.circles.keys()]) this.dropCircle(id);
    for (const c of this.dying) this.disposeCircle(c);
    this.dying = [];
    this.root.removeFromParent();
  }
}

/** A ritual glows brighter the nearer it is to completing (it completes on the cultist's next turn). */
export function ritualProgress(round: number, began: number): number {
  return round > began ? 0.8 : 0.4;
}

const UP = new THREE.Vector3(0, 1, 0);
const TMPQ = new THREE.Quaternion();
