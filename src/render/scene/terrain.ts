// Ground with rules on the board: one overlay per terrain kind (water, rubble, chasm, embers,
// darkness; a bridge's tiles show the chasm it spans) built from GameState.terrain, the vents
// a rumble marks and the mine cart's run.
// Only explored tiles are built (the rest lie under the fog of war) and the overlays' materials
// sample the fog like the floor, so they dim out of sight. Changes animate: a new patch is
// built apart, played in (rubble tumbles down, water wells up, coals rise, darkness creeps
// over) and then merged into its kind's overlay; a patch that goes is played out and dropped.

import * as THREE from 'three';
import type { Board } from '../../engine/board';
import { TERRAINS, type Terrain } from '../../engine/types';
import { createTerrainLayer, type GroundLook, type TerrainKind, type TerrainLayer } from '../models/terrainTiles';
import { createMineCart, createRails, createVentMark, type MineCartProp, type RailsProp, type VentProp } from '../models/terrainPieces';
import type { BurstKind, Quality, SceneHost } from '../types';
import type { BiomeDef } from '../biomes';
import { tileToWorld, tileYaw } from './tiles';
import type { FogOfWar } from './fog';
import { easeInQuad, smooth01 } from '../../lib/math';
import { type Tile } from '../models/pieceKit';

/** What the terrain needs from the scene that owns it. */
type TerrainHost = Pick<SceneHost, 'fx' | 'addLight' | 'removeLight' | 'hideFloor' | 'shake' | 'reduced'>;

interface Anim {
  layer: TerrainLayer;
  kind: TerrainKind;
  tiles: number[];
  /** Seconds since start (negative while waiting for its turn). */
  t: number;
  dur: number;
  out: boolean;
  /** Rubble: the stones have landed (dust raised once). */
  landed: boolean;
  /** Called once when the patch starts playing (after its delay). */
  onStart?: () => void;
  done: () => void;
}

interface Look {
  /** Seconds a patch takes to play in and out (reduced motion: shorter, see `change`). */
  in: number;
  out: number;
  /** The burst on each tile as a patch comes, and as it goes. */
  burst: BurstKind;
  gone?: BurstKind;
  /** Plays out by shrinking flat instead of sinking. */
  shrink?: boolean;
  /** Places a coming patch's root (already at the origin) for progress k. */
  poseIn?(r: THREE.Object3D, k: number, reduced: boolean): void;
}

/** Comes up out of the paving. */
const sink = (r: THREE.Object3D, k: number) => void (r.position.y -= 0.05 * (1 - smooth01(k)));

/**
 * How each overlay comes and goes, in drawing order. A bridge is drawn as the chasm under it
 * (its planks are a piece over the pit). Rubble tumbles in tile after tile and water spreads
 * outward from where it stood (see `change`).
 */
const TERRAIN_LOOKS: Record<TerrainKind, Look> = {
  water: { in: 1.2, out: 0.7, burst: 'splash', poseIn: (r, k) => void (r.position.y -= 0.07 * (1 - smooth01(k))) },
  rubble: {
    in: 0.75,
    out: 0.7,
    burst: 'dust',
    poseIn: (r, k, reduced) => {
      if (reduced) r.position.y += 0.12 * (1 - smooth01(k));
      else if (k < 0.7) r.position.y += 1.5 * (1 - easeInQuad(k / 0.7));
      // a little bounce as the stones settle
      else r.position.y += 0.05 * Math.sin(((k - 0.7) / 0.3) * Math.PI);
    },
  },
  chasm: { in: 0.9, out: 0.7, burst: 'dust' },
  embers: { in: 0.9, out: 0.7, burst: 'embers', poseIn: (r, k) => void (r.position.y -= 0.09 * (1 - smooth01(k))) },
  dark: { in: 1.4, out: 1.3, burst: 'mist', gone: 'dispel', shrink: true, poseIn: (r, k) => void (r.scale.y = Math.max(0.02, smooth01(k))) },
  mud: { in: 0.8, out: 0.7, burst: 'splash', poseIn: sink },
  ice: { in: 0.8, out: 0.7, burst: 'mist', poseIn: sink },
  brambles: { in: 0.9, out: 0.5, burst: 'dust', poseIn: sink, shrink: true },
  web: { in: 0.6, out: 0.35, burst: 'dust', shrink: true },
  bones: { in: 0.7, out: 0.6, burst: 'dust', poseIn: sink },
  acid: { in: 0.8, out: 0.7, burst: 'splash', poseIn: sink },
  grass: { in: 0.8, out: 0.5, burst: 'dust', shrink: true, poseIn: (r, k) => void (r.scale.y = Math.max(0.02, smooth01(k))) },
  oil: { in: 0.6, out: 0.3, burst: 'splash', poseIn: sink },
};
/** The overlays drawn. */
const KINDS = Object.keys(TERRAIN_LOOKS) as TerrainKind[];
/** The overlay a terrain code shows (0: none). */
const kindOf = (code: number): TerrainKind | null => {
  if (!code) return null;
  const t = TERRAINS[code - 1];
  return t === 'bridge' ? 'chasm' : ((t as TerrainKind | undefined) ?? null);
};

export class TerrainScene {
  readonly root = new THREE.Group();
  private origin: THREE.Vector3;
  /** Codes shown now (0 plain, 1 + index in TERRAINS). */
  private codes: number[];
  private layers = new Map<TerrainKind, TerrainLayer>();
  private built = new Map<TerrainKind, string>();
  private lightOf = new Map<TerrainKind, { tile: number }>();
  /** Tiles played in by a transient patch: left out of their kind's overlay until it lands. */
  private pending = new Map<TerrainKind, Set<number>>();
  private anims: Anim[] = [];
  private patched = new WeakSet<THREE.Material>();
  private vents = new Map<number, VentProp>();
  private carts: Array<{ rails: RailsProp; cart: MineCartProp | null; t: number; fade: number }> = [];
  private chasms = '';

  constructor(
    private b: Board,
    private fog: FogOfWar,
    private quality: Quality,
    private biome: BiomeDef,
    private host: TerrainHost,
    codes: ArrayLike<number>,
  ) {
    this.root.name = 'terrain';
    this.origin = tileToWorld(b, 0, 0);
    this.codes = Array.from(codes);
    this.refresh();
  }

  private xy(i: number): Tile {
    const x = i % this.b.w;
    return [x, (i - x) / this.b.w];
  }

  private at(i: number, y = 0.5) {
    const [x, z] = this.xy(i);
    return tileToWorld(this.b, x, z).setY(y);
  }

  /** The fog of war on every material of a freshly built overlay (and the setting's water colour). */
  private patch(obj: THREE.Object3D) {
    obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of list) {
        if (this.patched.has(m) || m.userData.shared) continue;
        this.patched.add(m);
        if (mesh.name === 'water') (m as THREE.MeshStandardMaterial).color.setHex(this.biome.waterTint);
        this.ofTheLand(mesh.name || mesh.userData.part, m as THREE.MeshStandardMaterial);
        if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as THREE.MeshBasicMaterial).isMeshBasicMaterial) this.fog.apply(m);
      }
    });
  }

  /** Rubble, a pit's walls, and the haze down a pit, take a land's own stone and air (biomes.ts OpenAir `ground`). */
  private ofTheLand(name: string | undefined, m: THREE.MeshStandardMaterial) {
    const own = this.biome.open?.ground;
    if (!own || !name) return;
    if (name === 'pitStone' || name.startsWith('stone')) m.color.set(own.stone).multiplyScalar(1.5);
    if (name.startsWith('rubble')) m.color.set(own.stone).multiplyScalar(name === 'rubble:small' ? 1.15 : 1.4);
    if (name === 'chasm-mist' && own.depths) m.color.set(own.depths);
  }

  /** What this place makes of a ground (the kind's own look: undefined). */
  private lookOf(kind: TerrainKind): GroundLook | undefined {
    if (kind === 'embers') return this.biome.burning ? 'light' : this.biome.open?.ground?.vent && 'vent';
    return kind === 'bones' && this.biome.thinIce ? 'thinIce' : undefined;
  }

  private newLayer(kind: TerrainKind, tiles: number[]): TerrainLayer {
    const layer = createTerrainLayer(
      kind,
      tiles.map((i) => this.xy(i)),
      this.quality,
      this.lookOf(kind),
    );
    layer.root.position.copy(this.origin);
    this.root.add(layer.root);
    this.patch(layer.root);
    return layer;
  }

  /** Rebuilds each kind's overlay whose explored tiles changed; hides the floor under chasms. */
  refresh() {
    const n = this.b.w * this.b.h;
    const want = new Map<TerrainKind, number[]>();
    const chasm: number[] = [];
    for (let i = 0; i < n; i++) {
      const kind = kindOf(this.codes[i]);
      if (!kind) continue;
      if (kind === 'chasm') chasm.push(i);
      if (!this.fog.explored(i) || this.pending.get(kind)?.has(i)) continue;
      let l = want.get(kind);
      if (!l) want.set(kind, (l = []));
      l.push(i);
    }
    const ck = chasm.join(',');
    if (ck !== this.chasms) {
      this.chasms = ck;
      this.host.hideFloor(new Set(chasm));
    }
    for (const kind of KINDS) {
      const tiles = want.get(kind) ?? [];
      const key = tiles.join(',');
      if ((this.built.get(kind) ?? '') === key) continue;
      this.built.set(kind, key);
      let layer = this.layers.get(kind);
      if (!layer) {
        if (!tiles.length) continue;
        layer = this.newLayer(kind, tiles);
        this.layers.set(kind, layer);
        if (layer.light) this.lightOf.set(kind, this.host.addLight(layer.light, tiles[0], layer.root));
      } else {
        layer.rebuild(tiles.map((i) => this.xy(i)));
        this.patch(layer.root);
      }
      const h = this.lightOf.get(kind);
      if (h) h.tile = tiles.length ? tiles[0] : -1;
    }
    for (const [i, v] of this.vents) v.root.visible = this.fog.explored(i);
  }

  /** The whole board's terrain (a sync): no animation. */
  setAll(codes: ArrayLike<number>) {
    let same = codes.length === this.codes.length;
    for (let i = 0; same && i < codes.length; i++) same = codes[i] === this.codes[i];
    if (same) return;
    this.codes = Array.from(codes);
    this.refresh();
  }

  /**
   * Some tiles change to `terrain` (null: plain ground): what leaves plays out, what comes
   * plays in. Resolves when the new ground has settled; returns at once for unseen tiles.
   */
  change(tiles: number[], terrain: Terrain | null): Promise<void> {
    const code = terrain ? TERRAINS.indexOf(terrain) + 1 : 0;
    const gone = new Map<TerrainKind, number[]>();
    const seen: number[] = [];
    const kindNew = kindOf(code);
    for (const i of tiles) {
      const old = this.codes[i];
      if (old === code) continue;
      this.codes[i] = code;
      // a cut bridge leaves the chasm that was drawn under it: nothing to play
      if (kindOf(old) === kindNew) continue;
      if (!this.fog.explored(i)) continue;
      const k = kindOf(old);
      if (k) {
        let l = gone.get(k);
        if (!l) gone.set(k, (l = []));
        l.push(i);
      }
      seen.push(i);
    }
    const reduced = this.host.reduced();
    const waits: Promise<void>[] = [];
    // what leaves: the overlay drops those tiles now; a copy plays out
    gone.forEach((list, kind) => {
      const look = TERRAIN_LOOKS[kind];
      waits.push(this.play(kind, list, true, 0, reduced ? 0.3 : look.out));
      if (look.gone) for (const i of list) this.host.fx.burst(look.gone, this.at(i));
    });
    if (kindNew && seen.length) {
      const kind = kindNew;
      const set = this.pending.get(kind) ?? new Set<number>();
      this.pending.set(kind, set);
      seen.forEach((i) => set.add(i));
      if (kind === 'rubble') {
        // stones tumble down one tile after another
        seen.forEach((i, k) => waits.push(this.play(kind, [i], false, reduced ? 0 : k * 0.12, reduced ? 0.3 : TERRAIN_LOOKS.rubble.in)));
      } else if (kind === 'water' && !reduced && seen.length > 1) {
        // the water spreads: tile after tile outward from where it stood, each welling up with a splash
        const ring = this.spreadOrder(seen, code);
        ring.forEach(([i, step]) => waits.push(this.play(kind, [i], false, step * 0.22 + (i % 3) * 0.03, 0.9, () => this.host.fx.burst('splash', this.at(i)))));
      } else {
        const look = TERRAIN_LOOKS[kind];
        waits.push(this.play(kind, seen, false, 0, reduced ? 0.4 : look.in));
        for (const i of seen) this.host.fx.burst(look.burst, this.at(i));
      }
    }
    this.refresh();
    return Promise.all(waits).then(() => undefined);
  }

  private play(kind: TerrainKind, tiles: number[], out: boolean, delay: number, dur: number, onStart?: () => void): Promise<void> {
    return new Promise((done) => {
      const layer = this.newLayer(kind, tiles);
      layer.root.visible = delay <= 0;
      if (!out) this.pose({ layer, kind, tiles, t: 0, dur, out, landed: false, done }, 0);
      this.anims.push({ layer, kind, tiles, t: -delay, dur, out, landed: false, onStart, done });
    });
  }

  /** New tiles of a kind, with their steps from the ground that already had it (the order a spread plays in). */
  private spreadOrder(tiles: number[], code: number): Array<[number, number]> {
    const set = new Set(tiles);
    const step = new Map<number, number>();
    let front: number[] = [];
    const w = this.b.w;
    const near = (i: number) => {
      const x = i % w;
      const y = (i - x) / w;
      return [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < this.b.h - 1 ? i + w : -1].filter((j) => j >= 0);
    };
    for (const i of tiles) if (near(i).some((j) => !set.has(j) && this.codes[j] === code)) front.push(i);
    if (!front.length) front = [tiles[0]];
    front.forEach((i) => step.set(i, 0));
    for (let d = 1; front.length; d++) {
      const next: number[] = [];
      for (const i of front)
        for (const j of near(i)) {
          if (!set.has(j) || step.has(j)) continue;
          step.set(j, d);
          next.push(j);
        }
      front = next;
    }
    return tiles.map((i) => [i, step.get(i) ?? 0]);
  }

  /** Places a transient patch for progress k (0..1). */
  private pose(a: Anim, k: number) {
    const r = a.layer.root;
    const reduced = this.host.reduced();
    r.position.copy(this.origin);
    r.scale.set(1, 1, 1);
    const look = TERRAIN_LOOKS[a.kind];
    if (a.out) {
      if (look.shrink) r.scale.y = Math.max(0.01, 1 - smooth01(k));
      else r.position.y -= 0.1 * smooth01(k);
      return;
    }
    look.poseIn?.(r, k, reduced);
  }

  // ---------------------------------------------------------------- vents

  /** Marked vents (a sync, or a rumble when `rumble`: they crack open with dust and a glow). */
  setVents(tiles: number[], rumble = false) {
    const want = new Set(tiles);
    for (const [i, v] of this.vents) {
      if (want.has(i)) continue;
      this.host.removeLight(v.light);
      v.dispose();
      this.vents.delete(i);
    }
    for (const i of tiles) {
      if (this.vents.has(i)) continue;
      const v = createVentMark(this.quality);
      v.root.position.copy(this.at(i, 0));
      v.root.rotation.y = tileYaw(i);
      this.root.add(v.root);
      v.setActive(true);
      this.vents.set(i, v);
      this.host.addLight(v.light, i, v.root);
      if (rumble) {
        this.host.fx.burst('dust', this.at(i));
        this.host.fx.burst('embers', this.at(i));
      }
    }
    for (const [i, v] of this.vents) v.root.visible = this.fog.explored(i);
  }

  /** Every marked vent erupts; resolves when the last has settled, and they are gone. */
  async erupt(tiles: number[]): Promise<void> {
    const list = tiles.map((i) => [i, this.vents.get(i)] as const).filter((e): e is readonly [number, VentProp] => !!e[1]);
    await Promise.all(list.map(([, v]) => v.erupt()));
    for (const [i, v] of list) {
      this.host.removeLight(v.light);
      v.dispose();
      this.vents.delete(i);
    }
  }

  // ---------------------------------------------------------------- the mine cart

  /** Rails are laid along `tiles` (a straight run) and the cart rushes down them. Resolves when it has gone. */
  async runCart(tiles: number[]): Promise<void> {
    if (!tiles.length) return;
    const order = Math.random() < 0.5 ? tiles.slice() : tiles.slice().reverse();
    const grid = order.map((i) => this.xy(i));
    const rails = createRails(grid, this.quality);
    rails.root.position.copy(this.origin);
    this.root.add(rails.root);
    const cart = createMineCart(this.quality);
    const [x0, y0] = grid[0];
    cart.root.position.copy(tileToWorld(this.b, x0, y0));
    this.root.add(cart.root);
    const entry = { rails, cart: cart as MineCartProp | null, t: 0, fade: 0 };
    this.carts.push(entry);
    for (const i of order) this.host.fx.burst('dust', this.at(i));
    this.host.shake(0.06);
    await cart.run(grid.map(([x, y]) => [x - x0, y - y0] as Tile));
    cart.dispose();
    entry.cart = null;
  }

  // ---------------------------------------------------------------- frame

  update(dt: number, time: number) {
    for (const l of this.layers.values()) l.update(dt, time);
    for (const v of this.vents.values()) v.update(dt, time);
    for (let i = this.carts.length - 1; i >= 0; i--) {
      const c = this.carts[i];
      c.rails.update(dt, time);
      c.cart?.update(dt, time);
      if (c.cart) continue;
      // the rails linger a moment after the cart has gone, then sink away
      c.t += dt;
      if (c.t > 1.5) {
        c.fade = Math.min(1, c.fade + dt / 1.2);
        c.rails.root.position.y = this.origin.y - 0.06 * c.fade;
        if (c.fade >= 1) {
          c.rails.dispose();
          this.carts.splice(i, 1);
        }
      }
    }
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i];
      a.t += dt;
      if (a.t < 0) {
        a.layer.root.visible = a.out;
        continue;
      }
      a.layer.root.visible = true;
      if (a.onStart) {
        a.onStart();
        a.onStart = undefined;
      }
      const k = Math.min(1, a.t / a.dur);
      this.pose(a, k);
      a.layer.update(dt, time);
      if (a.kind === 'rubble' && !a.out && !a.landed && (k >= 0.7 || this.host.reduced())) {
        a.landed = true;
        for (const t of a.tiles) this.host.fx.burst('dust', this.at(t));
        this.host.shake(0.05);
      }
      if (k < 1) continue;
      this.anims.splice(i, 1);
      a.layer.dispose();
      if (!a.out) {
        const set = this.pending.get(a.kind);
        a.tiles.forEach((t) => set?.delete(t));
        this.refresh();
      }
      a.done();
    }
  }

  setQuality(q: Quality) {
    if (q === this.quality) return;
    this.quality = q;
    for (const layer of this.layers.values()) {
      layer.rebuild(layer.tiles, q);
      this.patch(layer.root);
    }
  }

  dispose() {
    for (const a of this.anims) {
      a.layer.dispose();
      a.done();
    }
    this.anims = [];
    for (const [kind, l] of this.layers) {
      if (l.light && this.lightOf.has(kind)) this.host.removeLight(l.light);
      l.dispose();
    }
    this.layers.clear();
    for (const v of this.vents.values()) {
      this.host.removeLight(v.light);
      v.dispose();
    }
    this.vents.clear();
    for (const c of this.carts) {
      c.rails.dispose();
      c.cart?.dispose();
    }
    this.carts = [];
    this.root.removeFromParent();
  }
}
