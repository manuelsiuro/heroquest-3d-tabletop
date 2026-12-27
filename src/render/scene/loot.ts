// Loot lying on the board: heaps of coins (one instanced mesh per heap) with
// small belt items beside them, the spill when a slain foe drops a heap, the
// stream of coins into a hero who gathers it, and belt items thrown or burnt.
// It knows nothing about rules: the World tells it what to show.

import * as THREE from 'three';
import type { FindId } from '../../content/finds/finds';
import { GRADE_COLOR, gradeOf, greatest, type Grade } from '../../content/finds/grades';
import type { TrophyId } from '../../content/trophies';
import type { ConsumableId, LootState } from '../../engine/types';
import type { BurstKind, Quality } from '../types';
import { clamp01, easeInQuad, easeOutCubic, hashStr, rng } from '../../lib/math';
import { Tasks } from '../tasks';
import { cached, cyl, instance, lathe, sphere, T, torus, tube, type Kit } from '../models/kit';
import { glowTex } from '../models/kitMaterials';
import { cachedTex } from '../models/kitCache';
import { drawTexture } from '../canvas';
import { RARE_ITEM_MODELS } from '../models/treasure';

/** Coins a heap can show; more gold just makes the heap fuller up to this. */
const MAX_COINS = 24;
const COIN_R = 0.058;
const COIN_H = 0.012;
/** Belt items on a heap are shown a little larger than life, to read from the table view. */
const ITEM_SCALE = 1.6;


/** How large a trophy's picture stands over a heap. */
const SIGN = 0.62;
/** How strong the light over a great find is. */
const BEAM = 0.6;
/** Bright at its foot and along its middle, gone at the top. */
const beamTex = () =>
  cachedTex('lootBeam', () =>
    drawTexture(32, 128, (c, w, h) => {
      for (let y = 0; y < h; y++) {
        const up = 1 - y / h;
        const g = c.createLinearGradient(0, 0, w, 0);
        const a = (1 - up) ** 1.4 * Math.min(1, up * 14);
        for (const [x, k] of [[0, 0], [0.32, 0.22], [0.5, 1], [0.68, 0.22], [1, 0]] as const) g.addColorStop(x, `rgba(255,255,255,${(a * k).toFixed(3)})`);
        c.fillStyle = g;
        c.fillRect(0, y, w, 1);
      }
    })
  );

/** How many coins a heap of this much gold shows. */
function coinCount(gold: number) {
  return Math.max(6, Math.min(MAX_COINS, Math.round(gold / 3) + 2));
}

interface Slot {
  p: THREE.Vector3;
  q: THREE.Quaternion;
}

interface Pile {
  id: string;
  x: number;
  y: number;
  tile: number;
  gold: number;
  items: ConsumableId[];
  root: THREE.Group;
  coins: THREE.InstancedMesh;
  glow: THREE.Mesh;
  /** Coins laid out (instances in use). */
  n: number;
  slots: Slot[];
  /** Where each coin is now (pile space), so a gather can start from mid-flight. */
  cur: THREE.Vector3[];
  itemObjs: THREE.Object3D[];
  /** A great find lies here: a thin light stands over the heap, in its grade's colour. */
  beam: THREE.Sprite | null;
  /** The trophies in it: their pictures stand over the heap. */
  signs: THREE.Sprite[];
  /** Animations running on it; it stays shown while any runs. */
  busy: number;
  /** Bumped by a gather: older spill animations stop. */
  gen: number;
  explored: boolean;
  sparkleIn: number;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

export class LootLayer {
  readonly root = new THREE.Group();
  private piles = new Map<string, Pile>();
  private tasks = new Tasks();
  private coinGeo: THREE.BufferGeometry;
  private coinMat: THREE.MeshStandardMaterial;
  private glowGeo = new THREE.PlaneGeometry(0.8, 0.8).rotateX(-Math.PI / 2);
  private glowMat: THREE.MeshBasicMaterial;
  private beams = new Map<Grade, THREE.SpriteMaterial>();
  private signs = new Map<TrophyId, THREE.SpriteMaterial>();
  private quality: Quality = 'high';
  private reduced = false;
  private boardW = 1;
  private time = 0;

  constructor(
    private toWorld: (x: number, y: number) => THREE.Vector3,
    private burst: (kind: BurstKind, at: THREE.Vector3) => void,
  ) {
    this.root.name = 'loot';
    // a coin with a bevelled rim, so its edge catches the light
    const h = COIN_H / 2;
    this.coinGeo = lathe(
      [
        [0, -h],
        [COIN_R * 0.9, -h],
        [COIN_R, -h * 0.4],
        [COIN_R, h * 0.4],
        [COIN_R * 0.9, h],
        [COIN_R * 0.62, h],
        [COIN_R * 0.58, h * 0.7],
        [0, h * 0.7],
      ],
      16,
    );
    this.coinMat = new THREE.MeshStandardMaterial({
      color: '#e8b54e',
      metalness: 1,
      roughness: 0.3,
      emissive: new THREE.Color('#ff9d2e'),
      emissiveIntensity: 0.32,
    });
    this.glowMat = new THREE.MeshBasicMaterial({
      map: glowTex('rgba(255,190,90,0.55)'),
      color: '#ffb45a',
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
  }

  setBoard(w: number, quality: Quality, reduced: boolean) {
    this.boardW = w;
    this.quality = quality;
    this.reduced = reduced;
  }

  setReducedMotion(v: boolean) {
    this.reduced = v;
  }

  /** A new quality tier (a setting, or the FPS governor mid-quest): items lying on the board are rebuilt at its detail. */
  setQuality(q: Quality) {
    if (q === this.quality) return;
    this.quality = q;
    for (const p of this.piles.values()) {
      // a heap being spilt or gathered keeps its items until the animation ends (it holds them)
      if (p.busy) continue;
      p.itemObjs = p.itemObjs.map((old, j) => {
        const obj = this.itemModel(p.items[j]);
        obj.position.copy(old.position);
        obj.quaternion.copy(old.quaternion);
        obj.scale.copy(old.scale);
        obj.visible = old.visible;
        obj.userData.rest = old.userData.rest;
        old.parent?.add(obj);
        old.removeFromParent();
        return obj;
      });
    }
  }

  // ---------------------------------------------------------------- state

  /** Makes the heaps match the state at once (load, resume, after an animation). */
  sync(loot: LootState[]) {
    const keep = new Set<string>();
    for (const l of loot) {
      keep.add(l.id);
      const p = this.piles.get(l.id);
      if (!p) {
        const np = this.create(l.id, l.x, l.y);
        this.layout(np, coinCount(l.gold), l.items);
        np.gold = l.gold;
        this.light(np, l.finds, l.trophies);
      } else if (!p.busy && (p.gold !== l.gold || p.items.length !== l.items.length)) {
        this.layout(p, coinCount(l.gold), l.items);
        p.gold = l.gold;
      }
    }
    for (const [id, p] of this.piles) if (!keep.has(id) && !p.busy) this.removePile(p);
  }

  /** Heaps show only on explored tiles (like chests). */
  gate(explored: (tile: number) => boolean) {
    for (const p of this.piles.values()) {
      p.explored = explored(p.tile);
      p.root.visible = p.explored || p.busy > 0;
    }
  }

  // ---------------------------------------------------------------- building

  private create(id: string, x: number, y: number): Pile {
    const root = new THREE.Group();
    root.position.copy(this.toWorld(x, y));
    const seed = hashStr(id);
    root.rotation.y = (seed % 628) / 100;
    const coins = new THREE.InstancedMesh(this.coinGeo, this.coinMat, MAX_COINS);
    coins.count = 0;
    coins.frustumCulled = false;
    coins.castShadow = false;
    coins.receiveShadow = true;
    const glow = new THREE.Mesh(this.glowGeo, this.glowMat);
    glow.position.y = 0.012;
    glow.renderOrder = 1;
    glow.userData.noAO = true;
    root.add(glow, coins);
    this.root.add(root);
    const pile: Pile = {
      id,
      x,
      y,
      tile: y * this.boardW + x,
      gold: 0,
      items: [],
      root,
      coins,
      glow,
      n: 0,
      slots: makeSlots(seed),
      cur: Array.from({ length: MAX_COINS }, () => new THREE.Vector3()),
      itemObjs: [],
      beam: null,
      signs: [],
      busy: 0,
      gen: 0,
      explored: true,
      sparkleIn: 1 + (seed % 100) / 40,
    };
    this.piles.set(id, pile);
    return pile;
  }

  /** Lays out `n` coins and the items at rest (no animation). */
  private layout(p: Pile, n: number, items: ConsumableId[]) {
    p.n = n;
    p.coins.count = n;
    for (let i = 0; i < n; i++) this.setCoin(p, i, p.slots[i].p, p.slots[i].q, 1);
    p.coins.instanceMatrix.needsUpdate = true;
    for (let j = p.items.length; j < items.length; j++) this.addItem(p, items[j], j);
    while (p.itemObjs.length > items.length) p.itemObjs.pop()!.removeFromParent();
    p.items = items.slice();
    p.glow.scale.setScalar(0.75 + n / MAX_COINS);
  }

  /** Stands a light over a heap that holds a great find, and the pictures of its trophies. */
  private light(p: Pile, finds: readonly FindId[] = [], trophies: readonly TrophyId[] = []) {
    const best = greatest(finds);
    for (const sign of p.signs) sign.removeFromParent();
    p.signs = trophies.map((id, i) => {
      const sign = new THREE.Sprite(this.signMat(id));
      sign.center.set(0.5 - (i - (trophies.length - 1) / 2) * 0.9, 0);
      sign.position.y = 0.16;
      sign.scale.setScalar(SIGN);
      sign.userData.noAO = true;
      p.root.add(sign);
      return sign;
    });
    p.beam?.removeFromParent();
    p.beam = best && new THREE.Sprite(this.beamMat(gradeOf(best)));
    if (!p.beam) return;
    // (a sprite's foot at the heap: it needs no turning, and is one draw)
    p.beam.center.set(0.5, 0.04);
    p.beam.scale.set(0.5, gradeOf(best!) === 5 ? 2.1 : 1.6, 1);
    p.beam.userData.noAO = true;
    p.root.add(p.beam);
  }

  private beamMat(grade: Grade): THREE.SpriteMaterial {
    let m = this.beams.get(grade);
    if (!m) {
      m = new THREE.SpriteMaterial({ map: beamTex(), color: GRADE_COLOR[grade], transparent: true, opacity: BEAM, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      this.beams.set(grade, m);
    }
    return m;
  }

  private signMat(id: TrophyId): THREE.SpriteMaterial {
    let m = this.signs.get(id);
    if (!m) {
      const map = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}items/trophy_${id}.webp`);
      map.colorSpace = THREE.SRGBColorSpace;
      m = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
      this.signs.set(id, m);
    }
    return m;
  }

  private setCoin(p: Pile, i: number, pos: THREE.Vector3, q: THREE.Quaternion, s: number) {
    p.cur[i].copy(pos);
    _m.compose(pos, q, _s.setScalar(Math.max(s, 1e-4)));
    p.coins.setMatrixAt(i, _m);
  }

  private addItem(p: Pile, item: ConsumableId, j: number) {
    const obj = this.itemModel(item);
    const a = 0.6 + j * 1.3;
    const r = 0.3 + (j % 2) * 0.06;
    obj.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    obj.rotation.y = a * 2.3;
    obj.userData.rest = obj.position.clone();
    obj.scale.setScalar(ITEM_SCALE);
    p.root.add(obj);
    p.itemObjs.push(obj);
    return obj;
  }

  /** A small belt item, base at y = 0, about 0.15 tall. */
  itemModel(item: ConsumableId): THREE.Object3D {
    const parts = cached(`loot:${item}`, this.quality, (k) => buildItem(k, item)).parts;
    const g = instance(parts);
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = false;
    });
    return g;
  }

  private removePile(p: Pile) {
    this.piles.delete(p.id);
    p.root.removeFromParent();
    p.coins.dispose();
  }

  // ---------------------------------------------------------------- animations

  /**
   * A slain foe's drop: coins (and items) fly out of `from` in short arcs and land as the heap.
   * A drop on a heap already there just adds to it. Returns the time until the last coin lands.
   */
  spill(id: string, x: number, y: number, gold: number, items: ConsumableId[], from: THREE.Vector3, finds: readonly FindId[] = [], trophies: readonly TrophyId[] = []): number {
    const p = this.piles.get(id) ?? this.create(id, x, y);
    const k0 = p.n;
    const n = Math.max(k0, coinCount(gold));
    const newItems = items.slice(p.items.length);
    p.gold = gold;
    p.n = n;
    p.coins.count = n;
    const start = p.root.worldToLocal(from.clone());
    const r = rng(hashStr(id) + k0 * 7 + 1);
    const gen = p.gen;
    const fast = this.reduced;
    const coins: Array<{ i: number; delay: number; dur: number; h: number; sx: number; sz: number }> = [];
    for (let i = k0; i < n; i++) {
      coins.push({
        i,
        delay: fast ? 0 : (i - k0) * 0.028 + r() * 0.04,
        dur: fast ? 0.25 : 0.4 + r() * 0.14,
        h: 0.3 + r() * 0.35,
        sx: (r() - 0.5) * 18,
        sz: (r() - 0.5) * 12,
      });
      this.setCoin(p, i, start, p.slots[i].q, 0);
    }
    p.coins.instanceMatrix.needsUpdate = true;
    const objs = newItems.map((it, j) => {
      const o = this.addItem(p, it, p.items.length + j);
      o.position.copy(start);
      o.scale.setScalar(1e-4);
      return { o, delay: fast ? 0 : 0.08 + j * 0.06, dur: fast ? 0.25 : 0.5, h: 0.45 };
    });
    p.items = items.slice();
    p.glow.scale.setScalar(0.75 + n / MAX_COINS);
    const total = Math.max(0.3, ...coins.map((c) => c.delay + c.dur), ...objs.map((o) => o.delay + o.dur)) + 0.12;
    const firstLand = coins.length ? Math.min(...coins.map((c) => c.delay + c.dur)) : total;
    let landed = false;
    p.busy++;
    p.root.visible = true;
    this.run((t) => {
      if (p.gen !== gen) {
        p.busy--;
        return false;
      }
      for (const c of coins) {
        const u = clamp01((t - c.delay) / c.dur);
        const sl = p.slots[c.i];
        if (t < c.delay) continue;
        _p.lerpVectors(start, sl.p, u);
        _p.y += c.h * 4 * u * (1 - u);
        // a little bounce as it lands
        const b = clamp01((t - c.delay - c.dur) / 0.12);
        if (u >= 1 && b < 1) _p.y += Math.sin(b * Math.PI) * 0.03;
        _q.setFromEuler(_e.set(c.sx * (1 - u), 0, c.sz * (1 - u))).premultiply(sl.q);
        this.setCoin(p, c.i, _p, u >= 1 ? sl.q : _q, 0.4 + 0.6 * easeOutCubic(u * 3));
      }
      p.coins.instanceMatrix.needsUpdate = true;
      for (const o of objs) {
        if (t < o.delay) continue;
        const u = clamp01((t - o.delay) / o.dur);
        const rest = o.o.userData.rest as THREE.Vector3;
        o.o.position.lerpVectors(start, rest, u);
        o.o.position.y += o.h * 4 * u * (1 - u);
        o.o.scale.setScalar(Math.max(1e-4, easeOutCubic(u * 2) * ITEM_SCALE));
        o.o.rotation.x = (1 - u) * 5;
      }
      if (!landed && t >= firstLand) {
        landed = true;
        this.burst('coins', p.root.position.clone().setY(0.5));
        this.light(p, finds, trophies);
      }
      if (t >= total) {
        p.busy--;
        p.root.visible = p.explored || p.busy > 0;
        return false;
      }
      return true;
    });
    return total;
  }

  /**
   * A hero gathers a heap: the coins hop up and stream into `to` (the hero's chest),
   * shrinking into them. `quick` for the hand-out at victory. Returns the time until the last coin arrives.
   */
  gather(id: string, to: THREE.Vector3, quick: boolean): number {
    const p = this.piles.get(id);
    if (!p) return 0;
    // it is no longer a heap on the board: a sync will not touch it again
    this.piles.delete(id);
    p.gen++;
    p.busy++;
    p.root.visible = true;
    this.light(p);
    const target = p.root.worldToLocal(to.clone());
    const r = rng(hashStr(id) + 99);
    const reduced = this.reduced;
    const hop = reduced ? 0 : quick ? 0.1 : 0.16;
    const fly = reduced ? 0.25 : quick ? 0.32 : 0.4;
    const step = reduced ? 0.004 : quick ? 0.012 : 0.02;
    const coins = Array.from({ length: p.n }, (_, i) => ({
      from: p.cur[i].clone(),
      up: p.cur[i].clone().setY(p.cur[i].y + 0.12 + r() * 0.15),
      ctrl: new THREE.Vector3(),
      delay: i * step + r() * 0.03,
      spin: (r() - 0.5) * 16,
      q: p.slots[i].q.clone(),
    }));
    for (const c of coins) c.ctrl.lerpVectors(c.up, target, 0.5).setY(Math.max(c.up.y, target.y) + 0.35 + r() * 0.25);
    const objs = p.itemObjs.map((o, j) => ({ o, from: o.position.clone(), delay: 0.05 + j * 0.06 }));
    const total = Math.max(hop + fly, ...coins.map((c) => c.delay + hop + fly), ...objs.map((o) => o.delay + hop + fly)) + 0.02;
    const glow0 = p.glow.scale.x;
    this.run((t) => {
      for (let i = 0; i < coins.length; i++) {
        const c = coins[i];
        const lt = t - c.delay;
        if (lt < 0) continue;
        let s = 1;
        if (lt < hop) {
          _p.lerpVectors(c.from, c.up, easeOutCubic(lt / hop));
        } else {
          const u = clamp01((lt - hop) / fly);
          const e = easeInQuad(u * 0.7 + u * u * 0.3);
          bezier(c.up, c.ctrl, target, e, _p);
          s = 1 - 0.75 * e;
          if (u >= 1) s = 0;
        }
        _q.setFromEuler(_e.set(c.spin * Math.min(lt, hop + fly) * 0.3, 0, 0)).premultiply(c.q);
        this.setCoin(p, i, _p, _q, s);
      }
      p.coins.instanceMatrix.needsUpdate = true;
      for (const o of objs) {
        const lt = t - o.delay;
        if (lt < 0) continue;
        const u = clamp01(lt / (hop + fly));
        o.o.position.lerpVectors(o.from, target, easeInQuad(u));
        o.o.position.y += Math.sin(u * Math.PI) * 0.4;
        o.o.scale.setScalar(Math.max(1e-4, (1 - u) * ITEM_SCALE));
      }
      p.glow.scale.setScalar(Math.max(1e-4, glow0 * (1 - clamp01(t / (total * 0.6)))));
      if (t >= total) {
        p.root.removeFromParent();
        p.coins.dispose();
        return false;
      }
      return true;
    });
    return total;
  }

  /** A belt item thrown from `from` to `to` in a spinning arc. Returns the flight time. */
  throwItem(item: ConsumableId, from: THREE.Vector3, to: THREE.Vector3, arc?: number): number {
    const o = this.itemModel(item);
    o.scale.setScalar(1.7);
    o.position.copy(from);
    this.root.add(o);
    const dist = from.distanceTo(to);
    const T = Math.max(0.3, dist / 6.5);
    const h = arc ?? 0.45 + dist * 0.12;
    const a = from.clone();
    const b = to.clone();
    this.run((t) => {
      const u = clamp01(t / T);
      o.position.lerpVectors(a, b, u);
      o.position.y += h * 4 * u * (1 - u);
      o.rotation.x = t * 13;
      o.rotation.z = t * 4;
      if (u >= 1) {
        o.removeFromParent();
        return false;
      }
      return true;
    });
    return T;
  }

  /** A belt item held up at `at` that flares and burns away (the ember scroll). Returns its length. */
  burnItem(item: ConsumableId, at: THREE.Vector3, yaw: number): number {
    const o = this.itemModel(item);
    o.position.copy(at);
    o.rotation.set(0.5, yaw, 0);
    o.scale.setScalar(1e-4);
    this.root.add(o);
    const dur = 0.75;
    this.run((t) => {
      const k = t / dur;
      let s: number;
      if (k < 0.18) s = easeOutCubic(k / 0.18) * 2.3;
      else if (k < 0.45) s = 2.3;
      else s = 2.3 * (1 - easeInQuad((k - 0.45) / 0.55));
      o.scale.setScalar(Math.max(1e-4, s));
      o.position.y = at.y + Math.max(0, k - 0.45) * 0.3;
      if (!this.reduced) o.rotation.z = Math.sin(t * 40) * 0.05 * (k > 0.18 ? 1 : 0);
      if (k >= 1) {
        o.removeFromParent();
        return false;
      }
      return true;
    });
    return dur;
  }

  /** Runs `tick(seconds, dt)` every frame while it returns true. */
  private run(tick: (t: number, dt: number) => boolean) {
    void this.tasks.play(Infinity, (_k, dt, t) => !tick(t, dt));
  }

  // ---------------------------------------------------------------- frame

  update(dt: number) {
    this.time += dt;
    this.tasks.tick(dt);
    // a slow warm glint over the gold, and now and then one coin catches the light
    this.coinMat.emissiveIntensity = this.reduced ? 0.32 : 0.26 + 0.12 * (0.5 + 0.5 * Math.sin(this.time * 1.3));
    for (const m of this.beams.values()) m.opacity = this.reduced ? BEAM : BEAM * (0.85 + 0.15 * Math.sin(this.time * 2));
    for (const p of this.piles.values()) {
      if (p.busy || !p.root.visible || !p.n) continue;
      p.sparkleIn -= dt;
      if (p.sparkleIn > 0) continue;
      p.sparkleIn = (1.6 + Math.random() * 3.4) * (this.reduced || this.quality === 'low' ? 2 : 1);
      const i = Math.floor(Math.random() * p.n);
      _p.copy(p.cur[i]).setY(p.cur[i].y + 0.02);
      this.burst('sparkle', p.root.localToWorld(_p.clone()));
    }
  }

  /** Drops every heap and animation (a new quest). */
  clear() {
    for (const p of [...this.piles.values()]) this.removePile(p);
    this.tasks.cancel();
    this.root.clear();
  }

  dispose() {
    this.clear();
    this.coinGeo.dispose();
    this.coinMat.dispose();
    this.glowGeo.dispose();
    this.glowMat.dispose();
    for (const m of this.beams.values()) m.dispose();
    for (const m of this.signs.values()) {
      m.map?.dispose();
      m.dispose();
    }
    this.root.removeFromParent();
  }
}

// ---------------------------------------------------------------- helpers


function bezier(a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, u: number, out: THREE.Vector3) {
  const v = 1 - u;
  return out.set(v * v * a.x + 2 * v * u * c.x + u * u * b.x, v * v * a.y + 2 * v * u * c.y + u * u * b.y, v * v * a.z + 2 * v * u * c.z + u * u * b.z);
}

/**
 * Where each coin of a heap rests (pile space), in the order they are added, so a heap
 * that grows keeps its first coins where they were: a tall stack, a short stack, and coins
 * scattered around them, some leaning.
 */
function makeSlots(seed: number): Slot[] {
  const r = rng(seed);
  const out: Slot[] = [];
  const ax = (r() - 0.5) * 0.08;
  const az = (r() - 0.5) * 0.08;
  const ba = r() * Math.PI * 2;
  const bx = ax + Math.cos(ba) * 0.12;
  const bz = az + Math.sin(ba) * 0.12;
  let a = 0;
  let b = 0;
  const stack = (x: number, z: number, level: number): Slot => ({
    p: new THREE.Vector3(x + (r() - 0.5) * 0.008, COIN_H / 2 + level * COIN_H * 1.02, z + (r() - 0.5) * 0.008),
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.05, r() * Math.PI * 2, (r() - 0.5) * 0.05)),
  });
  for (let i = 0; i < MAX_COINS; i++) {
    if (i % 3 === 0 && a < 6) out.push(stack(ax, az, a++));
    else if (i % 4 === 3 && i > 4 && b < 4) out.push(stack(bx, bz, b++));
    else {
      const ang = r() * Math.PI * 2;
      const d = 0.07 + Math.sqrt(r()) * 0.17;
      const tilt = r() < 0.3 ? 0.25 + r() * 0.35 : r() * 0.06;
      const dir = r() * Math.PI * 2;
      out.push({
        p: new THREE.Vector3(ax + Math.cos(ang) * d, COIN_H / 2 + Math.sin(tilt) * COIN_R * 0.9 + i * 0.0004, az + Math.sin(ang) * d),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.cos(dir) * tilt, r() * Math.PI * 2, Math.sin(dir) * tilt)),
      });
    }
  }
  return out;
}

const toolPouch = (k: Kit, s: number) => {
  // a small tool pouch tied with cord
  k.add('leather|#5a3a22', T(sphere(0.055, s, s - 4), 0, 0.045, 0, 0, 0, 0, 1, 0.8, 0.8));
  k.add('rope', T(torus(0.03, 0.004, 4, s), 0, 0.085, 0, Math.PI / 2));
};

/** The small belt items, built in code (`s`: the kit's segment count). Base at y = 0. A new
 * consumable fails to compile until it has a model here. */
const ITEM_MODELS: Record<ConsumableId, (k: Kit, s: number) => void> = {
  draught: (k, s) => {
    // a round-bellied bottle of deep red draught, corked
    k.add('glow|#b0060f|1.1', lathe(bottle(0.044, 0.1, 0.012), s));
    k.add('glass', lathe(bottle(0.05, 0.13, 0.016), s));
    k.add('paint|#8a6a44|0.9', T(cyl(0.017, 0.014, 0.03, s), 0, 0.14, 0));
    k.add('waxRed', T(cyl(0.02, 0.02, 0.008, s), 0, 0.128, 0));
  },
  holy_water: (k, s) => {
    // a slim vial of pale blue water with a silver cap
    k.add('glow|#a8dcff|1.2', lathe(vial(0.02, 0.11), s));
    k.add('glass', lathe(vial(0.025, 0.14), s));
    k.add('steel', T(cyl(0.018, 0.02, 0.025, s), 0, 0.15, 0));
    k.add('steel', T(torus(0.022, 0.004, 4, s), 0, 0.137, 0, Math.PI / 2));
  },
  fire_flask: (k, s) => {
    // a squat flask of liquid fire with a rag stuffed in its neck
    k.add('glow|#ff6a12|1.7', lathe(bottle(0.046, 0.08, 0.012), s));
    k.add('glass', lathe(bottle(0.052, 0.12, 0.016), s));
    k.add('cloth|#cdb98e', T(cyl(0.014, 0.016, 0.04, 6), 0, 0.135, 0));
    k.add(
      'cloth|#cdb98e',
      tube(
        [
          [0, 0.15, 0],
          [0.012, 0.17, 0.006],
          [0.03, 0.172, 0.01],
          [0.04, 0.162, 0.012],
        ],
        0.006,
        8,
        5,
      ),
    );
    k.add('ember', T(sphere(0.008, 6, 4), 0.042, 0.16, 0.012));
  },
  smoke_bomb: (k, s) => {
    // a dark fired-clay sphere with a short fuse
    k.add('paint|#3a322d|0.95', T(sphere(0.055, s, s - 4), 0, 0.055, 0));
    k.add('paint|#5b4b3d|0.9', T(torus(0.055, 0.006, 4, s), 0, 0.055, 0, Math.PI / 2));
    k.add('paint|#2a2420|0.9', T(cyl(0.016, 0.02, 0.018, s), 0, 0.113, 0));
    k.add(
      'rope',
      tube(
        [
          [0, 0.12, 0],
          [0.005, 0.14, 0.004],
          [0.016, 0.152, 0.01],
        ],
        0.004,
        6,
        4,
      ),
    );
    k.add('ember', T(sphere(0.006, 6, 4), 0.017, 0.154, 0.011));
  },
  ember_scroll: (k, s) => {
    // a rolled parchment lying on its side, a red wax seal and a red cord
    k.add('parchment', T(cyl(0.026, 0.026, 0.17, s), 0, 0.027, 0, 0, 0, Math.PI / 2));
    for (const sx of [-1, 1]) k.add('paint|#b89f72|0.9', T(cyl(0.03, 0.03, 0.012, s), sx * 0.08, 0.03, 0, 0, 0, Math.PI / 2));
    k.add('cloth|#7a1c1c', T(torus(0.027, 0.004, 4, s), 0.025, 0.027, 0, 0, Math.PI / 2, 0));
    k.add('waxRed', T(cyl(0.017, 0.019, 0.007, s), 0.025, 0.054, 0.004, 0.25));
    k.add('glow|#ff5a2a|0.8', T(cyl(0.007, 0.007, 0.003, 6), 0.025, 0.058, 0.005, 0.25));
  },
  trap_kit: toolPouch,
  lantern_oil: (k, s) => {
    // a small tin oil can, as in its picture: an amber sight window, a brass cap and spout, a loop handle
    k.add('iron', lathe([[0, 0.002], [0.046, 0.002], [0.05, 0.006], [0.05, 0.075], [0.046, 0.08], [0.023, 0.097], [0.014, 0.1], [0, 0.1]], s));
    for (const y of [0.006, 0.076]) k.add('bronze', T(torus(0.05, 0.003, 4, s), 0, y, 0, Math.PI / 2));
    k.add('bronze', lathe([[0, 0.116], [0.011, 0.114], [0.014, 0.107], [0.014, 0.095], [0, 0.095]], s));
    k.add(
      'bronze',
      tube(
        [
          [0.027, 0.085, 0.008],
          [0.054, 0.109, 0.014],
          [0.088, 0.146, 0.019],
          [0.105, 0.167, 0.02],
        ],
        0.0055,
        10,
        6,
      ),
    );
    k.add('glow|#f0a030|1.2', T(sphere(0.0045, 6, 4), 0.107, 0.158, 0.02, 0, 0, 0, 0.9, 1.3, 0.9));
    k.add(
      'iron',
      tube(
        [
          [-0.037, 0.08, 0],
          [-0.075, 0.092, 0],
          [-0.082, 0.054, 0],
          [-0.052, 0.024, 0],
        ],
        0.0045,
        10,
        5,
      ),
    );
    // the sight window: a disc of lit amber oil in a brass ring
    k.add('glow|#f0a030|1.3', T(cyl(0.018, 0.018, 0.004, s), 0, 0.041, 0.049, Math.PI / 2));
    k.add('bronze', T(torus(0.019, 0.003, 4, s), 0, 0.041, 0.051));
  },
  ...RARE_ITEM_MODELS,
};

function buildItem(k: Kit, item: ConsumableId) {
  ITEM_MODELS[item](k, k.seg(8, 12, 16));
}

/** Lathe profile of a round-bellied bottle: belly radius r, total height h, neck radius nr. */
function bottle(r: number, h: number, nr: number): Array<[number, number]> {
  return [
    [0, 0.002],
    [r * 0.75, 0.002],
    [r, h * 0.28],
    [r * 0.95, h * 0.5],
    [r * 0.55, h * 0.72],
    [nr, h * 0.82],
    [nr, h],
    [0, h],
  ];
}

/** Lathe profile of a slim vial. */
function vial(r: number, h: number): Array<[number, number]> {
  return [
    [0, 0.002],
    [r * 0.8, 0.002],
    [r, h * 0.1],
    [r, h * 0.85],
    [r * 0.75, h * 0.92],
    [r * 0.8, h],
    [0, h],
  ];
}
