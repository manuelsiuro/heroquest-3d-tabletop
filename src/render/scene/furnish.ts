// The furnishings of a quest's dungeon: furniture (braziers lit through the light pool), doors
// and portcullises, chests, altars and shrines, the exit stairs, torches and decor on the walls,
// decor scattered on the floor, traps once found, relics lying on the floor, and shafts of light.
// Each shows once one of its tiles has been explored; wall-hung things and doors sink with the
// wall cutaway. Built at load and kept in step by `sync`; the World plays their animations.
// On a big board (`lazy`) only what the rules name (doors, chests, altars, shrines, the stairs)
// is built at load: furniture, torches and decor come and go with their chunk (buildChunk,
// dropChunk; see boardChunks.ts).

import * as THREE from 'three';
import type { Board } from '../../engine/board';
import { DX, DY, type ChestState, type DoorState, type GameState, type PropState, type QuestDef, type TrapType } from '../../engine/types';
import { createChestKind } from '../models/treasure';
import { createWaymark } from '../models/waymark';
import { createAltar, createChest, createDoor, createStairs, createTorch, createTrap, type SecretDoorWalls } from '../models/props';
import { createFurniture, warmFurniture } from '../models/furniture';
import { createScenery } from '../models/scenery';
import { createLookDoor } from '../models/sceneryDoors';
import { doorKind, ownModel, sceneryPiece } from '../../content/scenery';
import { createPortcullis, createShrine, type PortcullisProp, type ShrineProp } from '../models/furnishPieces';
import { createWorkedDoor, runeColor, type WorkedDoor } from '../models/doorworks';
import { createDecor, DECOR_FLOOR, DECOR_WALL, type FloorDecor, WALL_DECOR_MOUNT_Y, warmDecor } from '../models/decor';
import { glowMaterial, radialTexture, woodMaterial } from '../materials';
import type { AltarProp, ChestProp, DoorProp, LightAnchor, Prop, Quality } from '../types';
import { WALL_HEIGHT } from '../types';
import { ROOM_THEMES, type BiomeDef, type RoomTheme } from '../biomes';
import { isDelve } from '../../content/delve/spec';
import { DELVE_FLOOR_DECOR, DELVE_WALL_DECOR } from './delveDecor';
import type { BoardMeshes } from './board';
import { decorSize } from './outside';
import { doorCutaway, doorCutawayDepth, TALL, tallFade } from './cutaway';
import { type Area, terrainTiles, tileToWorld } from './tiles';
import type { FogOfWar } from './fog';
import type { LightRig } from './lights';
import { LightShaft } from './sky';
import { rng } from '../../lib/math';

/** What the furnishings are built from. */
export interface FurnishCtx {
  b: Board;
  q: QuestDef;
  /** The group they are added to. */
  level: THREE.Group;
  fog: FogOfWar;
  quality: Quality;
  biome: BiomeDef;
  lights: LightRig;
  boardMeshes: BoardMeshes;
  /** A big board: furniture, torches and decor are built by chunk. */
  lazy?: boolean;
}

/** What a chunk added: its props, taken away with it. */
interface ChunkProps {
  props: Prop[];
  furniture: number[];
}

/** Cohesive 2–3 prop corner vignettes per room theme, tucked tightly against walls. */
const VIGNETTES: Partial<Record<RoomTheme, FloorDecor[][]>> = {
  hall: [
    ['crates', 'barrel', 'candles'],
    ['barrel', 'crates'],
  ],
  crypt: [
    ['skull_pile', 'bones', 'candles'],
    ['urn', 'bones', 'candles'],
  ],
  forge: [
    ['barrel', 'ash_pile', 'rubble_small'],
    ['crates', 'ash_pile'],
  ],
  library: [['crates', 'candles']],
  shrine: [
    ['urn', 'candles', 'ash_pile'],
    ['urn', 'candles'],
  ],
  cell: [['bones', 'rubble_small']],
  flooded: [['moss', 'puddle', 'rubble_small']],
  throne: [['urn', 'candles', 'ash_pile']],
};

const BOX = new THREE.Box3();

const within = (a: Area, { x, y }: { x: number; y: number }) => x >= a.x0 && x < a.x1 && y >= a.y0 && y < a.y1;

export class Furnishings {
  readonly doors = new Map<string, DoorProp>();
  /** The Deep Vaults' doors (also in `doors`): locked, stuck, rune-sealed, illusory, signed secret ones. */
  readonly worked = new Map<string, WorkedDoor>();
  /** Portcullises, by door id: raised and lowered by their levers, never picked as doors. */
  readonly gates = new Map<string, PortcullisProp>();
  /** Furniture props by their index in the quest (a sarcophagus a ghoul bursts out of). */
  readonly furniture = new Map<number, Prop>();
  readonly chests = new Map<string, ChestProp>();
  readonly altars = new Map<string, AltarProp>();
  readonly shrines = new Map<string, ShrineProp>();
  private traps = new Map<string, Prop>();
  /** Relics lying on the floor, by "x,y". */
  private relics = new Map<string, THREE.Object3D>();
  /** Every prop of whatever kind (the maps above are for lookups): updated each frame, disposed with the level. */
  private live: Prop[] = [];
  /** Props shown only once one of their tiles has been explored. */
  private gated: Array<{ obj: THREE.Object3D; tiles: number[] }> = [];
  /** Torches and decor hung on walls: they shrink away when their wall is cut away. */
  private wallHung: THREE.Object3D[] = [];
  /** Shafts of pale light falling into a ruined hall. */
  private shafts: LightShaft[] = [];
  private owned: THREE.BufferGeometry[] = [];
  /** Shared shader-clipped materials for doors and portcullises (keeps PropBatcher batching intact). */
  private doorCutMats = { plain: new Map<THREE.Material, THREE.Material>(), secret: new Map<THREE.Material, THREE.Material>() };
  private tallMats = new Map<THREE.Material, THREE.Material>();
  private doorDepthMats: { plain?: THREE.MeshDepthMaterial; secret?: THREE.MeshDepthMaterial } = {};
  private b: Board;
  private q: QuestDef;
  private level: THREE.Group;
  private fog: FogOfWar;
  private quality: Quality;
  private biome: BiomeDef;
  private lights: LightRig;
  private boardMeshes: BoardMeshes;
  private lazy: boolean;
  /** A generated floor: its rooms are dressed from the Deep Vaults' tables (delveDecor.ts). */
  private delve: boolean;
  private byChunk = new Map<number, ChunkProps>();
  /** While a chunk is built: where its props are listed. */
  private collect: ChunkProps | null = null;

  constructor(ctx: FurnishCtx) {
    this.b = ctx.b;
    this.q = ctx.q;
    this.level = ctx.level;
    this.fog = ctx.fog;
    this.quality = ctx.quality;
    this.biome = ctx.biome;
    this.lights = ctx.lights;
    this.boardMeshes = ctx.boardMeshes;
    this.lazy = Boolean(ctx.lazy);
    this.delve = isDelve(ctx.q.id);
  }

  /** Furniture, doors, chests, altars, shrines, the stairs, torches and decor (at load). */
  build(s: GameState) {
    if (this.lazy) {
      this.buildProps(s, false);
      // the kits the chunks will need, built once now rather than by the first chunk that needs each
      // (several times a chunk's usual cost on a phone)
      warmFurniture(
        this.q.furniture.flatMap((f, i) => (f.look ? [] : [{ type: f.type, w: f.w ?? 1, h: f.h ?? 1, seed: i * 13 + 5 }])),
        this.quality
      );
      const themes = new Set(this.b.themes);
      warmDecor([...DECOR_WALL, ...DECOR_FLOOR, ...[...themes].flatMap((t) => [...(ROOM_THEMES[t].decor ?? []), ...(this.delve ? [...DELVE_FLOOR_DECOR[t], ...DELVE_WALL_DECOR[t]] : [])])]);
      return;
    }
    this.buildProps(s, true);
    this.buildTorches(s, this.boardMeshes.torchSpots, rng(this.b.w * 131 + this.b.h), 18);
    // under the open sky the land brings its own (outdoors.ts), and its fires and lit windows
    if (!this.biome.open) this.scatterDecor(s, null, rng(this.b.w * 17 + this.b.h * 3 + 1));
    for (const l of this.boardMeshes.lights) this.lights.add(l.anchor, l.tile, this.boardMeshes.group);
  }

  /** A chunk of a big board was built: its furniture, torches (on `spots`) and decor. Returns the new props' roots. */
  buildChunk(ci: number, area: Area, spots: BoardMeshes['torchSpots'], s: GameState): THREE.Object3D[] {
    if (!this.lazy || this.byChunk.has(ci)) return [];
    const b = this.b;
    const rec: ChunkProps = { props: [], furniture: [] };
    this.byChunk.set(ci, rec);
    this.collect = rec;
    this.q.furniture.forEach((f, i) => {
      if (within(area, f)) this.addFurniture(s, i);
    });
    this.q.decor?.forEach((d, i) => {
      if (within(area, d)) this.addDecor(i, spots);
    });
    this.buildTorches(s, spots, rng(b.w * 131 + b.h + ci * 7919), 6);
    this.scatterDecor(s, area, rng(b.w * 17 + b.h * 3 + 1 + ci * 7919));
    this.collect = null;
    return rec.props.map((p) => p.root);
  }

  /** A chunk of a big board is freed: its furniture, torches and decor go (`release`: before each is disposed). */
  dropChunk(ci: number, release?: (root: THREE.Object3D) => void) {
    const rec = this.byChunk.get(ci);
    if (!rec) return;
    this.byChunk.delete(ci);
    const gone = new Set<THREE.Object3D>();
    for (const p of rec.props) {
      gone.add(p.root);
      release?.(p.root);
      this.lights.forget(p.root);
      p.root.removeFromParent();
      p.dispose();
    }
    for (const i of rec.furniture) this.furniture.delete(i);
    this.live = this.live.filter((p) => !gone.has(p.root));
    this.gated = this.gated.filter((g) => !gone.has(g.obj));
    this.wallHung = this.wallHung.filter((o) => !gone.has(o));
  }

  /** Adds a prop to the level and the frame's updates (and to the chunk being built); it shows once one of `tiles` was explored. */
  private place(prop: Prop, tiles: number[]) {
    this.level.add(prop.root);
    this.live.push(prop);
    this.collect?.props.push(prop);
    this.gate(prop.root, tiles);
  }

  private world(x: number, y: number) {
    return tileToWorld(this.b, x, y);
  }

  private facing(x: number, y: number) {
    return facingIntoRoom(this.b, x, y);
  }

  private own<G extends THREE.BufferGeometry>(g: G): G {
    this.owned.push(g);
    return g;
  }

  /** The quest's furniture number i. */
  private addFurniture(s: GameState, i: number) {
    const b = this.b;
    const f = this.q.furniture[i];
    const w = f.w ?? 1;
    const h = f.h ?? 1;
    const rot = f.rot ?? 0;
    const odd = rot % 2 === 1;
    const prop: Prop & { light?: LightAnchor } = createScenery(f.look, this.quality) ?? createFurniture(f.type, odd ? h : w, odd ? w : h, i * 13 + 5, this.quality);
    const c = this.world(f.x + (w - 1) / 2, f.y + (h - 1) / 2);
    prop.root.position.copy(c);
    prop.root.rotation.y = (-rot * Math.PI) / 2;
    this.applyTallFade(prop.root);
    const tiles: number[] = [];
    for (let yy = f.y; yy < f.y + h; yy++) for (let xx = f.x; xx < f.x + w; xx++) tiles.push(yy * b.w + xx);
    this.place(prop, tiles);
    this.furniture.set(i, prop);
    this.collect?.furniture.push(i);
    if (prop.light) {
      const entry = this.lights.add(prop.light, f.y * b.w + f.x, prop.root);
      if (f.type === 'brazier') this.lights.addBrazier(`f${i}`, entry, prop.root, s.kindled.includes(`f${i}`));
    }
  }

  /** The quest's modelled decor number i: on the floor, on a wall, or overhead. */
  private addDecor(i: number, spots: BoardMeshes['torchSpots']) {
    const { look, x, y, rot = 0 } = this.q.decor![i];
    const place = sceneryPiece(look)?.place;
    const prop = createScenery(look, this.quality);
    if (!prop) return;
    const tile = y * this.b.w + x;
    prop.root.position.copy(this.world(x, y));
    if (place === 'solid') {
      // on the land between the paths (outside.ts plotsOf keeps its tiles flat): seen from the floor beside it
      const [w, h] = decorSize(this.q.decor![i]);
      prop.root.position.copy(this.world(x + (w - 1) / 2, y + (h - 1) / 2));
      prop.root.rotation.y = (-rot * Math.PI) / 2;
      this.applyTallFade(prop.root);
      const from = this.floorBy(x, y, w, h);
      this.place(prop, from);
      if (prop.light) this.lights.add(prop.light, from[0], prop.root);
      return;
    }
    if (place === 'wall') {
      // on the face of its wall, if that stands whole (a piece is made with the wall's face at its origin)
      const spot = spots.find((o) => o.tile === tile && Math.abs(o.pos.x - prop.root.position.x - DX[rot] * 0.5) < 0.3 && Math.abs(o.pos.z - prop.root.position.z - DY[rot] * 0.5) < 0.3);
      if (!spot || spot.height < WALL_HEIGHT) return prop.dispose();
      prop.root.position.set(spot.pos.x, 0, spot.pos.z);
    }
    prop.root.rotation.y = (-rot * Math.PI) / 2;
    if (place === 'overhead') this.applyTallFade(prop.root);
    this.place(prop, [tile]);
    if (place === 'wall') this.wallHung.push(prop.root);
    if (prop.light) this.lights.add(prop.light, tile, prop.root);
  }

  /** The floor from which something on the rock at (x, y) is seen: what lies nearest, up to three tiles off (none: its own tile). */
  private floorBy(x: number, y: number, w: number, h: number): number[] {
    const { b } = this;
    for (let far = 1; far <= 3; far++) {
      const tiles: number[] = [];
      for (let ty = Math.max(0, y - far); ty < Math.min(b.h, y + h + far); ty++) for (let tx = Math.max(0, x - far); tx < Math.min(b.w, x + w + far); tx++) if (b.region[ty * b.w + tx] >= 0) tiles.push(ty * b.w + tx);
      if (tiles.length) return tiles;
    }
    return [y * b.w + x];
  }

  /** Furniture that can hide a figure fades where it would (cutaway.ts, tallFade). */
  private applyTallFade(root: THREE.Object3D) {
    if (BOX.setFromObject(root).max.y < TALL) return;
    const wrap = (mat: THREE.Material): THREE.Material => {
      if (mat.transparent) return mat;
      let hit = this.tallMats.get(mat);
      if (!hit) {
        hit = mat.clone();
        // a clone leaves the shader patches behind
        hit.onBeforeCompile = mat.onBeforeCompile;
        hit.customProgramCacheKey = mat.customProgramCacheKey;
        this.tallMats.set(mat, tallFade(hit, this.boardMeshes.cutaway));
      }
      return hit;
    };
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.noAO) return;
      const before = o.material;
      o.material = Array.isArray(before) ? before.map(wrap) : wrap(before);
      if (o.material !== before) o.userData.noAO = true;
    });
  }

  /** Applies shared fragment-shader cutaway clipping to a door or portcullis root. */
  private applyDoorCutaway(root: THREE.Object3D, secret = false) {
    const u = this.boardMeshes.cutaway;
    const kind = secret ? 'secret' : 'plain';
    const cut = this.doorCutMats[kind];
    const depth = (this.doorDepthMats[kind] ??= doorCutawayDepth(u, secret));
    const wrap = (mat: THREE.Material): THREE.Material => {
      if (mat.transparent) return mat;
      let hit = cut.get(mat);
      if (!hit) {
        hit = doorCutaway(mat.clone(), u, secret);
        cut.set(mat, hit);
      }
      return hit;
    };
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o instanceof THREE.Sprite) return;
      if (Array.isArray(o.material)) {
        if (o.material.every((m) => m.transparent)) return;
        o.material = o.material.map(wrap);
      } else {
        if (o.material.transparent) return;
        o.material = wrap(o.material);
      }
      o.customDepthMaterial = depth;
      o.userData.noAO = true;
    });
  }

  /** Hangs a door or a portcullis in its doorway, between its two tiles. */
  private hang(prop: Prop, { x, y, d }: DoorState, secret: boolean) {
    const p = this.world(x, y);
    prop.root.position.set(p.x + DX[d] * 0.5, 0, p.z + DY[d] * 0.5);
    prop.root.rotation.y = d === 1 || d === 3 ? Math.PI / 2 : 0;
    this.applyDoorCutaway(prop.root, secret);
    this.place(prop, [y * this.b.w + x, (y + DY[d]) * this.b.w + x + DX[d]]);
  }

  /** `furniture`: false on a big board (its chunks build their own). */
  private buildProps(s: GameState, furniture: boolean) {
    const b = this.b;
    const q = this.q;
    if (furniture) {
      q.furniture.forEach((_, i) => this.addFurniture(s, i));
      q.decor?.forEach((_, i) => this.addDecor(i, this.boardMeshes.torchSpots));
    }
    for (const d of s.doors) {
      if (d.portcullis) {
        // an iron grille in the doorway, worked from a lever
        const g = createPortcullis(this.quality);
        g.setOpen(d.open);
        this.hang(g, d, false);
        this.gates.set(d.id, g);
        continue;
      }
      const walls = d.secret ? this.secretDoorWalls(d.x, d.y, d.d) : undefined;
      // a Deep Vaults door (locked, stuck, rune-sealed, illusory, or a secret one with a sign) has its own model
      const { hint, look } = q.doors[s.doors.indexOf(d)] ?? {};
      const fits = look !== undefined && sceneryPiece(look)?.of === doorKind(d);
      const worked = (fits && createLookDoor({ ...d, hint }, look, this.quality)) || createWorkedDoor({ ...d, hint }, this.quality, walls);
      if (worked) this.worked.set(d.id, worked);
      const prop = worked ?? createDoor(d.secret, this.quality, walls);
      prop.root.userData.door = d.id;
      prop.setOpen(d.open);
      this.hang(prop, d, d.secret);
      if (worked?.light) this.lights.add(worked.light, d.y * b.w + d.x, worked.root);
      this.doors.set(d.id, prop);
    }
    for (const c of s.chests) this.chest(c);
    for (const p of s.props) {
      if (p.type === 'shrine') {
        this.shrine(p);
        continue;
      }
      const prop = createAltar();
      prop.root.position.copy(this.world(p.x, p.y));
      prop.setSealed(p.sealed);
      this.place(prop, [p.y * b.w + p.x]);
      this.altars.set(p.id, prop);
      this.lights.add(prop.light, p.y * b.w + p.x, prop.root);
    }
    if (q.exit) {
      const st = this.biome.open ? createWaymark() : createStairs();
      st.root.position.copy(this.world(q.exit[0], q.exit[1]));
      st.root.rotation.y = this.facing(q.exit[0], q.exit[1]);
      this.place(st, [q.exit[1] * b.w + q.exit[0]]);
    }
  }

  /** Torches on some of `spots`, and decor on a few more (at most `maxDecor`). */
  private buildTorches(s: GameState, spots: BoardMeshes['torchSpots'], r: () => number, maxDecor: number) {
    const b = this.b;
    const byRegion = new Map<number, typeof spots>();
    for (const sp of spots) {
      if (!byRegion.has(sp.region)) byRegion.set(sp.region, []);
      byRegion.get(sp.region)!.push(sp);
    }
    const taken = new Set<number>((this.q.decor ?? []).filter((d) => sceneryPiece(d.look)?.place === 'wall').map((d) => d.y * b.w + d.x));
    const blocked = new Set<number>();
    let postGeo: THREE.BufferGeometry | null = null;
    for (const d of s.doors) blocked.add(d.y * b.w + d.x);
    byRegion.forEach((list, region) => {
      const count = region === 0 ? Math.max(1, Math.round(list.length / 14)) : Math.min(3, 1 + Math.floor(list.length / 10));
      // spread: pick spots far from each other
      const chosen: typeof list = [];
      for (let k = 0; k < count; k++) {
        let best: (typeof list)[number] | null = null;
        let bestD = -1;
        for (let tries = 0; tries < 12; tries++) {
          const c = list[Math.floor(r() * list.length)];
          if (taken.has(c.tile) || blocked.has(c.tile)) continue;
          const d = chosen.length ? Math.min(...chosen.map((o) => o.pos.distanceTo(c.pos))) : 1;
          if (d > bestD) {
            bestD = d;
            best = c;
          }
        }
        if (best && (chosen.length === 0 || bestD > 2.5)) {
          chosen.push(best);
          taken.add(best.tile);
        }
      }
      for (const sp of chosen) {
        const t = createTorch();
        // the setting tints its torchlight
        t.light.color = this.biome.torch;
        // a low churchyard wall: the torch stands on a post set into it
        if (sp.height < WALL_HEIGHT * 0.8) {
          postGeo ??= this.own(new THREE.CylinderGeometry(0.03, 0.04, 0.9, 6, 1).translate(0, -0.33, -0.02));
          const post = new THREE.Mesh(postGeo, woodMaterial('dark'));
          post.castShadow = this.quality !== 'low';
          t.root.add(post);
        }
        t.root.position.copy(sp.pos);
        t.root.rotation.y = sp.rotY;
        this.place(t, [sp.tile]);
        this.wallHung.push(t.root);
        this.lights.add(t.light, sp.tile, t.root, 1);
        this.lights.addTorchFlame(t.root);
      }
    });
    // wall decor on some unused spots
    let wallDecor = 0;
    for (const sp of spots) {
      if (taken.has(sp.tile) || r() > 0.09 || wallDecor > maxDecor) continue;
      taken.add(sp.tile);
      const pool = this.delve ? DELVE_WALL_DECOR[b.themes[sp.region]] : DECOR_WALL;
      const kind = pool[Math.floor(r() * pool.length)];
      const seed = Math.floor(r() * 1e6);
      // nothing hangs above a broken wall top
      if (sp.height < WALL_HEIGHT) continue;
      const d = createDecor(kind, seed);
      d.root.position.copy(sp.pos);
      d.root.position.y = WALL_DECOR_MOUNT_Y[kind] ?? 0.9;
      d.root.rotation.y = sp.rotY;
      this.place(d, [sp.tile]);
      this.wallHung.push(d.root);
      wallDecor++;
    }
  }

  /**
   * The floor tiles decor keeps off (`area`: for one chunk). A chunk keeps clear of what the quest
   * places at the start (as written, not as it stands now: no bones, no tide shrine, the
   * companion where it waits), so it looks the same however late, and however often, it is built.
   */
  private busyTiles(s: GameState, area: Area | null): Set<number> {
    const b = this.b;
    const q = this.q;
    const busy = new Set<number>();
    const mark = (x: number, y: number) => busy.add(y * b.w + x);
    for (const d of q.decor ?? []) if (sceneryPiece(d.look)?.place === 'floor') mark(d.x, d.y);
    if (area) {
      terrainTiles(q).forEach((i) => busy.add(i));
      q.monsters.forEach((m) => mark(m.x, m.y));
      q.chests.forEach((c) => mark(c.x, c.y));
      q.traps.forEach((t) => mark(t.x, t.y));
      (q.props ?? []).forEach((p) => mark(p.x, p.y));
      (q.pieces ?? []).forEach((p) => (p.type === 'bridge' && p.tiles ? p.tiles : [[p.x, p.y]]).forEach(([x, y]) => mark(x, y)));
      if (q.companion) mark(q.companion.x, q.companion.y);
    } else {
      for (let i = 0; i < b.w * b.h; i++) if (s.terrain[i]) busy.add(i);
      s.heroes.forEach((h) => mark(h.x, h.y));
      s.monsters.forEach((m) => mark(m.x, m.y));
      s.chests.forEach((c) => mark(c.x, c.y));
      s.traps.forEach((t) => mark(t.x, t.y));
      s.props.forEach((p) => mark(p.x, p.y));
      s.pieces.forEach((p) => (p.tiles ?? [p.y * b.w + p.x]).forEach((i) => busy.add(i)));
      s.bones.forEach((bn) => mark(bn.x, bn.y));
    }
    q.start.forEach(([x, y]) => mark(x, y));
    if (q.exit) mark(q.exit[0], q.exit[1]);
    if (!area && s.companion) mark(s.companion.x, s.companion.y);
    return busy;
  }

  /** From the middle of a tile towards the walls next to it; [0, 0] in the open. */
  private towardsWall(x: number, y: number): [number, number] {
    const b = this.b;
    let ox = 0;
    let oz = 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= b.w || ny >= b.h || b.region[ny * b.w + nx] !== b.region[y * b.w + x]) {
        ox += DX[d] * 0.3;
        oz += DY[d] * 0.3;
      }
    }
    return [ox, oz];
  }

  /** Decor on free floor tiles (`area`: one chunk's), here and there a few things that belong together. */
  private scatterDecor(s: GameState, area: Area | null, r: () => number) {
    const b = this.b;
    const busy = this.busyTiles(s, area);
    const { x0, y0, x1, y1 } = area ?? { x0: 0, y0: 0, x1: b.w, y1: b.h };
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = y * b.w + x;
        const reg = b.region[i];
        if (reg < 0 || busy.has(i) || b.solid[i]) continue;
        const chance = reg === 0 ? 0.06 : 0.11;
        if (r() > chance) continue;
        const pool = this.delve ? DELVE_FLOOR_DECOR[b.themes[reg]] : (ROOM_THEMES[b.themes[reg]].decor ?? DECOR_FLOOR);
        const kind = pool[Math.floor(r() * pool.length)];
        const first = createDecor(kind, Math.floor(r() * 1e6));
        const p = this.world(x, y);
        // push towards the corner nearest a wall so figures stay readable
        let [ox, oz] = this.towardsWall(x, y);
        const inOpen = ox === 0 && oz === 0;
        if (inOpen) [ox, oz] = [(r() - 0.5) * 0.5, (r() - 0.5) * 0.5];
        const vignettes = !inOpen && reg > 0 ? VIGNETTES[b.themes[reg]] : undefined;
        const cluster = vignettes && r() < 0.42 ? vignettes[Math.floor(r() * vignettes.length)] : [kind];
        cluster.forEach((also, n) => {
          const d = n === 0 ? first : createDecor(also, Math.floor(r() * 1e6));
          d.root.position.set(p.x + ox, 0, p.z + oz);
          if (n > 0) {
            // the others stand beside the first, along the wall
            d.root.position[Math.abs(ox) >= Math.abs(oz) ? 'z' : 'x'] += (n === 1 ? 1 : -1) * (0.2 + r() * 0.12);
            d.root.scale.setScalar(0.78 + r() * 0.24);
          }
          d.root.rotation.y = r() * Math.PI * 2;
          this.place(d, [i]);
        });
      }
  }

  private gate(obj: THREE.Object3D, tiles: number[]) {
    this.gated.push({ obj, tiles });
    obj.visible = obj.userData.explored = tiles.some((i) => this.fog.explored(i));
  }

  applyGates() {
    for (const g of this.gated) g.obj.visible = g.obj.userData.explored = g.tiles.some((i) => this.fog.explored(i));
  }

  /**
   * Per-frame, after the cutaway: wall-hung things shrink away as their wall sinks.
   * The parts shrink, not the root, so a torch's light (placed from the root) stays.
   */
  updateWallHung() {
    const bm = this.boardMeshes;
    for (const o of this.wallHung) {
      const k = 1 - THREE.MathUtils.smoothstep(bm.cutAt(o.position.x, o.position.z), 0.2, 0.55);
      if (o.userData.hungScale !== k) {
        o.userData.hungScale = k;
        for (const c of o.children) {
          const base = (c.userData.hungBase ??= c.scale.clone()) as THREE.Vector3;
          c.scale.copy(base).multiplyScalar(Math.max(k, 0.001));
          // prop parts are static (matrixAutoUpdate off): refresh by hand
          c.updateMatrix();
        }
      }
      o.visible = o.userData.explored === true && k > 0.01;
    }
    // Doors and portcullises clip cleanly in the fragment shader via doorCutaway().
  }

  /** The walls of the two rooms a secret door stands between: its front faces local +Z (world +X or +Z). */
  private secretDoorWalls(x: number, y: number, d: number): SecretDoorWalls {
    const { b } = this;
    const own = this.boardMeshes.wallMaterialAt(y * b.w + x);
    const other = this.boardMeshes.wallMaterialAt((y + DY[d]) * b.w + x + DX[d]);
    return DX[d] + DY[d] > 0 ? { front: other, back: own } : { front: own, back: other };
  }

  /** Pale shafts of light over some room tiles, spread apart (`per100` per hundred floor tiles). */
  addShafts({ per100, color }: NonNullable<BiomeDef['shafts']>) {
    const b = this.b;
    const r = rng(b.w * 29 + b.h * 7);
    const floor: number[] = [];
    for (let i = 0; i < b.w * b.h; i++) if (b.region[i] >= (this.biome.open ? 0 : 1) && !b.solid[i]) floor.push(i);
    const want = Math.max(1, Math.round((floor.length * per100) / 100));
    const chosen: number[] = [];
    for (let tries = 0; tries < want * 30 && chosen.length < want; tries++) {
      const i = floor[Math.floor(r() * floor.length)];
      const x = i % b.w;
      const y = (i - x) / b.w;
      if (chosen.some((j) => Math.hypot((j % b.w) - x, Math.floor(j / b.w) - y) < 4.5)) continue;
      chosen.push(i);
    }
    for (const i of chosen) {
      const sh = new LightShaft(color, this.quality === 'low' ? 0.09 : 0.13, i);
      sh.root.position.copy(this.world(i % b.w, Math.floor(i / b.w)));
      this.level.add(sh.root);
      this.shafts.push(sh);
      this.gate(sh.root, [i]);
    }
  }

  /** A chest (built once; a developer's spawned chest appears at the next sync). One of a kind is drawn by it. */
  private chest(c: ChestState): ChestProp {
    const have = this.chests.get(c.id);
    if (have) return have;
    const b = this.b;
    const prop = c.kind ? createChestKind(c.kind, this.quality) : createChest(Boolean(c.relic), this.quality);
    prop.root.position.copy(this.world(c.x, c.y));
    prop.root.rotation.y = this.facing(c.x, c.y);
    prop.setOpen(c.opened);
    this.place(prop, [c.y * b.w + c.x]);
    this.chests.set(c.id, prop);
    // an opened chest glows from within
    this.lights.add(prop.light, c.y * b.w + c.x, prop.root);
    return prop;
  }

  /** A shrine (built once; `sealed` = used). */
  shrine(p: Pick<PropState, 'id' | 'x' | 'y' | 'sealed'>): ShrineProp {
    const have = this.shrines.get(p.id);
    if (have) return have;
    const sp = createShrine(this.quality);
    sp.root.position.copy(this.world(p.x, p.y));
    sp.root.rotation.y = this.facing(p.x, p.y);
    sp.setUsed(p.sealed);
    this.place(sp, [p.y * this.b.w + p.x]);
    this.shrines.set(p.id, sp);
    this.lights.add(sp.light, p.y * this.b.w + p.x, sp.root);
    return sp;
  }

  /** Makes doors, portcullises, chests, altars, shrines, found traps and relics match the state (no animation). */
  sync(s: GameState) {
    for (const d of s.doors) {
      const g = this.gates.get(d.id);
      if (g && g.open !== d.open) g.setOpen(d.open);
      const p = this.doors.get(d.id);
      if (!p) continue;
      p.setOpen(d.open);
      p.root.userData.door = d.id;
      this.worked.get(d.id)?.sync(d, d.rune ? runeColor(s, d.id, (i) => this.fog.explored(i), this.b.w) : undefined);
    }
    for (const c of s.chests) this.chest(c).setOpen(c.opened);
    for (const a of s.props) {
      if (a.type === 'shrine') {
        const sp = this.shrine(a);
        if (sp.used !== a.sealed) sp.setUsed(a.sealed);
      } else this.altars.get(a.id)?.setSealed(a.sealed);
    }
    for (const t of s.traps) {
      const want = t.found || t.spent;
      const have = this.traps.get(t.id);
      if (want && !have) this.revealTrap(t.id, t.type, t.x, t.y);
    }
    // relics lying on the floor
    const keep = new Set<string>();
    for (const d of s.dropped) {
      const k = `${d.x},${d.y}`;
      keep.add(k);
      if (!this.relics.has(k)) {
        const r = relicMarker();
        r.position.copy(this.world(d.x, d.y)).setY(0.35);
        this.level.add(r);
        this.relics.set(k, r);
      }
    }
    for (const [k, o] of this.relics)
      if (!keep.has(k)) {
        o.removeFromParent();
        disposeRelic(o);
        this.relics.delete(k);
      }
  }

  revealTrap(id: string, type: TrapType, x: number, y: number) {
    if (this.traps.has(id)) return;
    const look = this.q.traps.find((o) => o.x === x && o.y === y && o.type === type)?.look;
    const t = createScenery(look ?? ownModel(type), this.quality) ?? createTrap(type);
    t.root.position.copy(this.world(x, y));
    this.level.add(t.root);
    this.traps.set(id, t);
    this.live.push(t);
  }

  removeTrap(id: string) {
    const t = this.traps.get(id);
    if (!t) return;
    t.root.removeFromParent();
    t.dispose();
    this.traps.delete(id);
    this.live = this.live.filter((p) => p !== t);
  }

  update(dt: number, time: number, reduced: boolean) {
    for (const p of this.live) p.update?.(dt, time);
    for (const sh of this.shafts) sh.update(time, reduced);
    for (const r of this.relics.values()) if (!reduced) r.rotation.y += dt * 1.2;
  }

  dispose() {
    for (const p of this.live) p.dispose();
    this.live = [];
    this.relics.forEach(disposeRelic);
    this.relics.clear();
    this.shafts.forEach((sh) => sh.dispose());
    this.shafts = [];
    this.owned.forEach((g) => g.dispose());
    this.owned = [];
    for (const cut of Object.values(this.doorCutMats)) {
      cut.forEach((m) => m.dispose());
      cut.clear();
    }
    this.tallMats.forEach((m) => m.dispose());
    this.tallMats.clear();
    Object.values(this.doorDepthMats).forEach((m) => m.dispose());
    this.doorDepthMats = {};
  }
}

/** Rotation that turns a prop's front (+Z) away from the nearest wall. */
export function facingIntoRoom(b: { w: number; h: number; region: ArrayLike<number> }, x: number, y: number) {
  let best = 0;
  let bestOpen = -1;
  for (let d = 0; d < 4; d++) {
    let open = 0;
    let cx = x;
    let cy = y;
    for (let k = 0; k < 3; k++) {
      cx += DX[d];
      cy += DY[d];
      if (cx < 0 || cy < 0 || cx >= b.w || cy >= b.h || b.region[cy * b.w + cx] < 0) break;
      open++;
    }
    if (open > bestOpen) {
      bestOpen = open;
      best = d;
    }
  }
  return Math.atan2(DX[best], DY[best]);
}

/** The heading of someone who stands and waits: down the longest open run of their own room or corridor, towards the camera when equal. */
export function facingIntoRegion(b: { w: number; h: number; region: ArrayLike<number> }, x: number, y: number) {
  const own = b.region[y * b.w + x];
  const run = (d: number) => {
    let n = 0;
    for (let cx = x + DX[d], cy = y + DY[d]; n < 3 && cx >= 0 && cy >= 0 && cx < b.w && cy < b.h && b.region[cy * b.w + cx] === own; cx += DX[d], cy += DY[d]) n++;
    return n;
  };
  const d = [2, 1, 3, 0].reduce((best, k) => (run(k) > run(best) ? k : best));
  return Math.atan2(DX[d], DY[d]);
}

function disposeRelic(o: THREE.Object3D) {
  o.traverse((c) => {
    if (c instanceof THREE.Sprite) c.material.dispose();
  });
}

/** The relic marker's module caches outlive one quest; free them with the World. */
export function disposeFurnishCaches() {
  relicGeo?.dispose();
  relicGeo = null;
  // glowTex belongs to materials.ts (freed by disposeMaterials); just forget it
  glowTex = null;
}

let relicGeo: THREE.BufferGeometry | null = null;
let glowTex: THREE.Texture | null = null;
function relicMarker(): THREE.Object3D {
  relicGeo ??= new THREE.OctahedronGeometry(0.14, 0);
  glowTex ??= radialTexture('rgba(255,160,60,0.9)', 'rgba(255,120,30,0)');
  const g = new THREE.Group();
  const m = new THREE.Mesh(relicGeo, glowMaterial('#ff9a3a', 3));
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(0.9);
  g.add(m, s);
  return g;
}
