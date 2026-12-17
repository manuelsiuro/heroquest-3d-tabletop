// The 3D tabletop for one quest: owns the renderer, camera, lights, board,
// props, figures, overlays and effects. It knows nothing about rules: the
// animator tells it what to show, and it reports picks (tile / figure / door).

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Board, boardOf } from '../../engine/board';
import { ConsumableId, DX, DY, EliteTrait, GameState, MonsterState, PropState, QuestDef, Terrain } from '../../engine/types';
import { interactables, monsterVisible } from '../../engine/queries';
import { questById } from '../../content/quests';
import { createFx } from '../fx/fx';
import { createPost, FpsGovernor, pickQuality } from '../post';
import { createCompanionRig, createHeroRig, createMonsterRig, disposeCharacterCache } from '../models';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createAltar,
  createChest,
  createDoor,
  createFurniture,
  createStairs,
  createTorch,
  createTrap,
  disposePropCaches,
  setPropsReducedMotion,
} from '../models/props';
import { disposeFlameMaterials, setFlameMotion } from '../models/flame';
import {
  createEliteAura,
  createPortcullis,
  createShrine,
  disposeSetpieceCaches,
  setSetpiecesReducedMotion,
  type AuraProp,
  type PortcullisProp,
  type ShrineProp,
} from '../models/setpieces';
import { createDecor, DECOR_FLOOR, DECOR_WALL, DecorKind, disposeDecorMaterials, setDecorQuality, WALL_DECOR_MOUNT_Y } from '../models/decor';
import { disposeMaterials, glowMaterial, radialTexture, rng, setAnisotropy, woodMaterial } from '../materials';
import { HazardLayer } from '../models/hazards';
import type { AltarProp, ChestProp, DoorProp, FxSystem, LightAnchor, Prop, Quality, Rig, RigAnim, TorchProp } from '../types';
import { WALL_HEIGHT } from '../types';
import { buildBoardMeshes, BoardMeshes, CUT_HEIGHT, tileToWorld } from './board';
import { AirMotes, TideAsh } from './air';
import { EXPOSURE, TideMood } from './mood';
import { TerrainScene, type TerrainHost } from './terrain';
import { disposeEnviron, setEnvironAnisotropy } from './environ';
import { BIOME_DEFS, BiomeDef } from '../biomes';
import { FogOfWar } from './fog';
import { LightShaft, NightSky } from './sky';
import { LootLayer } from './loot';
import { SmokeLayer } from './smoke';
import { PieceLayer, type PieceHost } from './pieces';

export type FigureKey = string; // 'hero:<cls>' | 'monster:<id>' | 'companion'

export interface PickResult {
  tile: number | null;
  figure: FigureKey | null;
  door: string | null;
}

export interface Highlights {
  reach?: Iterable<number>;
  path?: number[];
  targets?: number[];
  tiles?: number[];
  hover?: number | null;
  selected?: number | null;
}

export type CameraView = 'table' | 'iso' | 'top' | 'hero';

export interface WorldOptions {
  quality: Quality | 'auto';
  reducedMotion: boolean;
  shake: boolean;
  onPick(p: PickResult, kind: 'hover' | 'click'): void;
  onQuality?(q: Quality): void;
}

interface Figure {
  rig: Rig;
  x: number;
  y: number;
  shown: boolean;
  fade: number;
  ice?: THREE.Mesh;
  ward?: THREE.Mesh;
  /** An elite's trait: its aura at the base and a faint rim of its colour. */
  elite?: EliteTrait;
  aura?: AuraProp;
  /** A flare of the aura as the elite acts, decaying from 1. */
  flare?: number;
  /** A cultist chanting a ritual: a pulsing red rim. */
  chant?: boolean;
}

/** Each elite trait's colour (its rim on the figure and its flare). */
const ELITE_COLOR: Record<EliteTrait, string> = { burning: '#ff5a1a', armoured: '#7fa8ff', swift: '#bfffe8', vampiric: '#d01430' };
const AURA_BASE = 0.8;

interface Tween {
  t: number;
  dur: number;
  fn(k: number): void;
  done(): void;
}

interface Floater {
  sprite: THREE.Sprite;
  t: number;
  dur: number;
  y0: number;
  rise: number;
}

/** Optional look of a floating text. */
export interface FloatStyle {
  /** Outline colour (default near-black). */
  stroke?: string;
  /** Size multiplier over the normal/big size. */
  scale?: number;
  /** Seconds on screen (default 1.2, big 1.6). */
  dur?: number;
}

/** A light the pool may light: `gain` scales it (a kindled brazier), `gutter` 0..1 is how much the tide makes it sputter. */
interface AnchorEntry {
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

const TMP = new THREE.Vector3();
const COLD = new THREE.Color(0x7f9cff);
const RAY = new THREE.Raycaster();
const NDC = new THREE.Vector2();

export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  fx!: FxSystem;
  quality: Quality;
  private auto: boolean;
  private governor: FpsGovernor;
  private post: ReturnType<typeof createPost>;
  private q!: QuestDef;
  private b!: Board;
  private fog!: FogOfWar;
  private boardMeshes!: BoardMeshes;
  private biome: BiomeDef = BIOME_DEFS.gate;
  /** The tier the quest's figures are made for: fixed at load, so a figure that joins after a
   *  mid-quest tier change needs no new shader. */
  private rigQuality: Quality = 'high';
  private air: AirMotes | null = null;
  private level = new THREE.Group();
  private figures = new Map<FigureKey, Figure>();
  private doors = new Map<string, DoorProp>();
  /** Portcullises, by door id: raised and lowered by their levers, never picked as doors. */
  private gates = new Map<string, PortcullisProp>();
  /** Barrels, chandeliers, levers, statues, bridges, bone piles and ritual circles. */
  private pieces: PieceLayer | null = null;
  /** Furniture props by their index in the quest (a sarcophagus a ghoul bursts out of). */
  private furnitureProps = new Map<number, Prop>();
  private chests = new Map<string, ChestProp>();
  private traps = new Map<string, Prop>();
  private altars = new Map<string, AltarProp>();
  private relics = new Map<string, THREE.Object3D>();
  private props: Prop[] = [];
  private torches: Array<{ prop: TorchProp; tile: number }> = [];
  private lightPool: THREE.PointLight[] = [];
  private lightAnchors: AnchorEntry[] = [];
  private terrain: TerrainScene | null = null;
  /** Cracks, falling masonry, the collapse's dust and exit beacon (0.9). */
  private hazards: HazardLayer | null = null;
  /** The open sky of a churchyard at night. */
  private sky: NightSky | null = null;
  /** Shafts of pale light falling into a ruined hall. */
  private shafts: LightShaft[] = [];
  private mood: TideMood;
  private ash: TideAsh | null = null;
  private shrines = new Map<string, ShrineProp>();
  /** Braziers by id (`f<index in the quest's furniture>`). */
  private braziers = new Map<string, Brazier>();
  private torchFlames: FlameCtl[] = [];
  /** Tiles of braziers and shrines the active hero can use now (a soft ring). */
  private usable: number[] = [];
  /** A room's ill omen: its lights flicker cold. */
  private omen: { t: number; dur: number; room: number } | null = null;
  private lantern = new THREE.PointLight(0xffb27a, 0, 7.5, 1.6);
  private key = new THREE.DirectionalLight(0xffd8b0, 0.55);
  private hemi = new THREE.HemisphereLight(0x8a7560, 0x120e14, 0.5);
  private overlay!: THREE.InstancedMesh;
  private overlayMat!: THREE.ShaderMaterial;
  private tweens: Tween[] = [];
  private floaters: Floater[] = [];
  private raf = 0;
  private last = 0;
  private time = 0;
  private shakeAmt = 0;
  private shakeOffset = new THREE.Vector3();
  private activeKey: FigureKey | null = null;
  private lightTimer = 0;
  private resizeObs: ResizeObserver;
  private down: { x: number; y: number } | null = null;
  private ownedGeo: THREE.BufferGeometry[] = [];
  private ownedMat: THREE.Material[] = [];
  private follow = new THREE.Vector3();
  private following = false;
  private disposed = false;
  /** Props shown only once one of their tiles has been explored. */
  private gated: Array<{ obj: THREE.Object3D; tiles: number[] }> = [];
  /** Torches and decor hung on walls: they shrink away when their wall is cut away. */
  private wallHung: THREE.Object3D[] = [];
  private envMap: THREE.Texture;
  /** Coin heaps and belt items on the floor. */
  private loot: LootLayer;
  private smoke: SmokeLayer;
  /** Slow motion (a killing blow): real seconds elapsed, length, lowest time scale, and where to lean the camera. */
  private slow: { t: number; dur: number; low: number; at: THREE.Vector3; push: number } | null = null;
  /** Real seconds of hit-stop left (a critical hit). */
  private freeze = 0;
  private pushOffset = new THREE.Vector3();
  private appliedPush = new THREE.Vector3();

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: WorldOptions
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = EXPOSURE;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    setAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    setEnvironAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    this.auto = opts.quality === 'auto';
    this.quality = opts.quality === 'auto' ? pickQuality(this.renderer) : opts.quality;
    this.governor = new FpsGovernor(this.quality);

    this.scene.background = new THREE.Color(0x050405);
    // a faint room reflection so metals and wet stone catch something besides the torches
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envMap = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.22;
    this.scene.fog = new THREE.FogExp2(0x050405, 0.018);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    this.camera.position.set(0, 13, 11);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 26;
    this.controls.minPolarAngle = 0.28;
    this.controls.maxPolarAngle = 1.12;
    this.controls.screenSpacePanning = false;
    this.controls.zoomToCursor = true;
    // drag turns, right-drag pans; a click without movement picks (see onUp)
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.addEventListener('start', () => (this.following = false));

    this.scene.add(this.hemi, this.key, this.key.target, this.lantern, this.level);
    this.key.position.set(-6, 14, 8);
    this.key.castShadow = true;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.02;
    this.mood = new TideMood(this.scene, this.camera, this.hemi, this.key, this.renderer);

    this.fx = createFx(this.scene, this.quality);
    this.fx.setReducedMotion(this.opts.reducedMotion);
    const toWorld = (x: number, y: number) => this.world(x, y);
    this.loot = new LootLayer(toWorld, (kind, at) => this.fx.burst(kind, at));
    this.smoke = new SmokeLayer(toWorld);
    this.smoke.setQuality(this.quality);
    this.smoke.setReducedMotion(this.opts.reducedMotion);
    this.scene.add(this.loot.root, this.smoke.root);
    this.post = createPost(this.renderer, this.scene, this.camera, this.quality);
    this.applyQuality();

    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerleave', this.onLeave);
    canvas.addEventListener('contextmenu', this.onContext);
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(canvas.parentElement ?? canvas);
    this.watchDpr();
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  // ---------------------------------------------------------------- level

  load(s: GameState, visible: ArrayLike<number>) {
    this.clearLevel();
    this.q = questById(s.questId);
    this.b = boardOf(this.q);
    const b = this.b;
    this.fog = new FogOfWar(b);
    this.fog.set(visible, s.explored, true);
    this.rigQuality = this.quality;
    this.loot.setBoard(b.w, this.quality, this.opts.reducedMotion);
    // the quest's setting: its stone, its light, its air
    const biome = (this.biome = BIOME_DEFS[this.q.biome]);
    (this.scene.background as THREE.Color).setHex(biome.background);
    const sceneFog = this.scene.fog as THREE.FogExp2;
    sceneFog.color.setHex(biome.fog);
    sceneFog.density = biome.fogDensity;
    this.hemi.color.setHex(biome.sky);
    this.hemi.groundColor.setHex(biome.ground);
    this.hemi.intensity = biome.hemi;
    this.key.color.setHex(biome.key);
    this.key.intensity = biome.keyIntensity;
    this.lantern.color.setHex(biome.lantern);
    this.lightPool.forEach((l) => l.color.setHex(biome.torch));
    // the floor draws first so pits and the stairwell can cut real holes into it (board.ts sets the order)
    this.boardMeshes = buildBoardMeshes(b, this.fog, this.quality, s.questId.length * 31 + b.w * 7, this.q.biome, this.q.id);
    this.level.add(this.boardMeshes.group);
    const motes = this.quality === 'low' ? 0 : Math.round(b.w * b.h * (this.quality === 'high' ? 0.7 : 0.35));
    if (motes) {
      this.air = new AirMotes(biome.air, biome.airColor, b.w, b.h, motes, b.w * 13 + b.h, this.fog);
      this.level.add(this.air.points);
      // the Ash Tide's ash, shown as the tide rises
      this.ash = new TideAsh(b.w, b.h, Math.round(motes * 1.1), b.w * 7 + b.h * 5, this.fog);
      this.level.add(this.ash.points);
    }
    this.mood.setBase(biome, this.ash);
    this.mood.set(s.dread ?? 0, true);
    setDecorQuality(this.quality);
    setPropsReducedMotion(this.opts.reducedMotion);
    setFlameMotion(this.opts.reducedMotion);
    setSetpiecesReducedMotion(this.opts.reducedMotion);
    this.terrain = new TerrainScene(b, this.fog, this.quality, this.q.biome, this.terrainHost(), s.terrain ?? []);
    this.level.add(this.terrain.root);
    this.terrain.setVents(s.vents ?? []);
    this.pieces = new PieceLayer(b, this.quality, this.pieceHost());
    this.level.add(this.pieces.root);
    this.hazards = new HazardLayer(
      {
        at: (i) => this.world(i % b.w, Math.floor(i / b.w)),
        explored: (i) => this.reveal || this.fog.explored(i),
        fog: (m) => this.fog.apply(m),
        shake: (n) => this.shake(n),
        burst: (kind, at) => this.fx.burst(kind, at),
        reduced: () => this.opts.reducedMotion,
      },
      this.quality,
      new THREE.Vector2(b.w / 2, b.h / 2),
      this.q.exit ? this.world(this.q.exit[0], this.q.exit[1]) : null,
      '#a49e92',
    );
    this.level.add(this.hazards.root);
    this.hazards.setCracks(s.cracks ?? []);
    this.hazards.setMasonry(s.masonry ?? []);
    this.hazards.setCollapse(Boolean(s.collapse));
    // the open sky over a churchyard; pale shafts of light into a ruined hall
    if (biome.night) {
      this.sky = new NightSky(0x020309, 0x101a2c, 0xdde6ff);
      this.scene.add(this.sky.mesh);
    }
    if (biome.shafts) this.buildShafts(biome.shafts);

    // dark ground beyond the map
    const groundGeo = new THREE.PlaneGeometry(b.w + 60, b.h + 60);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x080708, roughness: 1 });
    this.ownedGeo.push(groundGeo);
    this.ownedMat.push(groundMat);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.3;
    this.level.add(ground);

    // shadow camera covers the board
    const half = Math.max(b.w, b.h) * 0.62;
    const sc = this.key.shadow.camera;
    sc.left = -half;
    sc.right = half;
    sc.top = half;
    sc.bottom = -half;
    sc.near = 1;
    sc.far = 60;
    sc.updateProjectionMatrix();

    this.buildOverlay();
    this.buildProps(s);
    this.buildTorches(s);
    this.scatterDecor(s);

    for (const h of s.heroes) {
      const rig = createHeroRig(h.cls, { seed: hashStr(h.id), quality: this.rigQuality, reducedMotion: this.opts.reducedMotion });
      this.addFigure(`hero:${h.id}`, rig, h.x, h.y, h.alive && !h.escaped);
    }
    for (const m of s.monsters) this.addMonster(m, this.sees(s, visible, m));
    if (s.companion) {
      const c = s.companion;
      const rig = createCompanionRig({ seed: 77, quality: this.rigQuality, reducedMotion: this.opts.reducedMotion });
      this.addFigure('companion', rig, c.x, c.y, !c.escaped && Boolean(visible[c.y * b.w + c.x]));
    }
    this.sync(s, visible);

    // frame the party (no shake, lean or slow motion left over from the last quest)
    this.slow = null;
    this.freeze = 0;
    this.shakeAmt = 0;
    this.shakeOffset.set(0, 0, 0);
    this.pushOffset.set(0, 0, 0);
    this.appliedPush.set(0, 0, 0);
    const start = s.heroes.find((h) => h.alive) ?? s.heroes[0];
    const p = tileToWorld(b, start.x, start.y);
    this.controls.target.copy(p);
    this.camera.position.set(p.x, 8.6, p.z + 7.4);
    this.controls.update();
    this.renderer.compile(this.scene, this.camera);
  }

  private clearLevel() {
    if (this.overlay) {
      this.scene.remove(this.overlay);
      this.overlay.dispose();
    }
    for (const f of this.figures.values()) {
      f.aura?.dispose();
      f.rig.dispose();
      f.ice?.geometry.dispose();
      f.ward?.geometry.dispose();
    }
    this.figures.clear();
    for (const g of this.gates.values()) g.dispose();
    this.gates.clear();
    this.pieces?.dispose();
    this.pieces = null;
    this.furnitureProps.clear();
    for (const p of [...this.props, ...this.doors.values(), ...this.chests.values(), ...this.traps.values(), ...this.altars.values()])
      p.dispose();
    for (const t of this.torches) t.prop.dispose();
    for (const sp of this.shrines.values()) sp.dispose();
    this.shrines.clear();
    this.braziers.clear();
    this.torchFlames = [];
    this.usable = [];
    this.omen = null;
    this.terrain?.dispose();
    this.terrain = null;
    this.hazards?.dispose();
    this.hazards = null;
    this.sky?.dispose();
    this.sky = null;
    this.shafts.forEach((sh) => sh.dispose());
    this.shafts = [];
    this.ash?.dispose();
    this.ash = null;
    this.mood.setAsh(null);
    this.props = [];
    this.torches = [];
    this.lightAnchors = [];
    this.gated = [];
    this.wallHung = [];
    this.doors.clear();
    this.chests.clear();
    this.traps.clear();
    this.altars.clear();
    this.relics.forEach(disposeRelic);
    this.relics.clear();
    this.boardMeshes?.dispose();
    this.air?.dispose();
    this.air = null;
    this.fog?.dispose();
    this.ownedGeo.forEach((g) => g.dispose());
    this.ownedMat.forEach((m) => m.dispose());
    this.ownedGeo = [];
    this.ownedMat = [];
    this.level.clear();
    this.floaters.forEach((f) => this.disposeSprite(f.sprite));
    this.floaters = [];
    this.loot.clear();
    this.smoke.clear();
  }

  private gate(obj: THREE.Object3D, tiles: number[]) {
    this.gated.push({ obj, tiles });
    obj.visible = obj.userData.explored = tiles.some((i) => this.fog.explored(i));
  }

  private applyGates() {
    for (const g of this.gated) g.obj.visible = g.obj.userData.explored = g.tiles.some((i) => this.fog.explored(i));
    this.loot.gate((i) => this.fog.explored(i));
    this.pieces?.gate();
  }

  /**
   * Per-frame, after the cutaway: wall-hung things shrink away as their wall sinks.
   * The parts shrink, not the root, so a torch's light (placed from the root) stays.
   */
  private updateWallHung() {
    const bm = this.boardMeshes;
    if (!bm) return;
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
    // doors (and their stone frames) sink with the wall they stand in, to the same stub height
    for (const d of [...this.doors.values(), ...this.gates.values()]) {
      const sy = 1 - bm.cutAt(d.root.position.x, d.root.position.z) * (1 - CUT_HEIGHT / WALL_HEIGHT);
      if (d.root.scale.y === sy) continue;
      d.root.scale.y = sy;
      d.root.updateMatrix();
    }
  }

  private world(x: number, y: number) {
    return tileToWorld(this.b, x, y);
  }

  private buildProps(s: GameState) {
    const b = this.b;
    const q = this.q;
    q.furniture.forEach((f, i) => {
      const w = f.w ?? 1;
      const h = f.h ?? 1;
      const rot = f.rot ?? 0;
      const odd = rot % 2 === 1;
      const prop = createFurniture(f.type, odd ? h : w, odd ? w : h, i * 13 + 5, this.quality);
      const c = this.world(f.x + (w - 1) / 2, f.y + (h - 1) / 2);
      prop.root.position.copy(c);
      prop.root.rotation.y = (-rot * Math.PI) / 2;
      this.level.add(prop.root);
      this.props.push(prop);
      this.furnitureProps.set(i, prop);
      const ft: number[] = [];
      for (let yy = f.y; yy < f.y + h; yy++) for (let xx = f.x; xx < f.x + w; xx++) ft.push(yy * b.w + xx);
      this.gate(prop.root, ft);
      const light = (prop as Partial<TorchProp>).light;
      if (light) {
        const entry: AnchorEntry = { anchor: light, tile: f.y * b.w + f.x, obj: prop.root };
        this.lightAnchors.push(entry);
        if (f.type === 'brazier') {
          const lit = s.kindled?.includes(`f${i}`) ? 1 : 0;
          entry.gutter = 1;
          this.braziers.set(`f${i}`, { entry, flame: flameCtl(prop.root), level: lit, target: lit, flare: 0 });
        }
      }
    });
    for (const d of s.doors) {
      if (d.portcullis) {
        // an iron grille in the doorway, worked from a lever
        const g = createPortcullis(this.quality);
        const p = this.world(d.x, d.y);
        g.root.position.set(p.x + DX[d.d] * 0.5, 0, p.z + DY[d.d] * 0.5);
        g.root.rotation.y = d.d === 1 || d.d === 3 ? Math.PI / 2 : 0;
        g.setOpen(d.open);
        this.level.add(g.root);
        this.gates.set(d.id, g);
        this.gate(g.root, [d.y * b.w + d.x, (d.y + DY[d.d]) * b.w + d.x + DX[d.d]]);
        continue;
      }
      const prop = createDoor(d.secret, this.quality);
      const p = this.world(d.x, d.y);
      prop.root.position.set(p.x + DX[d.d] * 0.5, 0, p.z + DY[d.d] * 0.5);
      prop.root.rotation.y = d.d === 1 || d.d === 3 ? Math.PI / 2 : 0;
      prop.root.userData.door = d.id;
      prop.setOpen(d.open);
      this.level.add(prop.root);
      this.doors.set(d.id, prop);
      this.gate(prop.root, [d.y * b.w + d.x, (d.y + DY[d.d]) * b.w + d.x + DX[d.d]]);
    }
    for (const c of s.chests) {
      const prop = createChest(Boolean(c.relic), this.quality);
      prop.root.position.copy(this.world(c.x, c.y));
      prop.root.rotation.y = (hashStr(c.id) % 4) * (Math.PI / 2) * 0 + this.facingIntoRoom(c.x, c.y);
      prop.setOpen(c.opened);
      this.level.add(prop.root);
      this.chests.set(c.id, prop);
      this.gate(prop.root, [c.y * b.w + c.x]);
    }
    for (const p of s.props) {
      if (p.type === 'shrine') {
        this.addShrine(p);
        continue;
      }
      const prop = createAltar();
      prop.root.position.copy(this.world(p.x, p.y));
      prop.setSealed(p.sealed);
      this.level.add(prop.root);
      this.altars.set(p.id, prop);
      this.gate(prop.root, [p.y * b.w + p.x]);
      const light = (prop as Partial<TorchProp>).light;
      if (light) this.lightAnchors.push({ anchor: light, tile: p.y * b.w + p.x, obj: prop.root });
    }
    if (q.exit) {
      const st = createStairs();
      st.root.position.copy(this.world(q.exit[0], q.exit[1]));
      st.root.rotation.y = this.facingIntoRoom(q.exit[0], q.exit[1]);
      this.level.add(st.root);
      this.props.push(st);
      this.gate(st.root, [q.exit[1] * b.w + q.exit[0]]);
    }
  }

  /** Rotation that turns a prop's front (+Z) away from the nearest wall. */
  private facingIntoRoom(x: number, y: number) {
    const b = this.b;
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

  private buildTorches(s: GameState) {
    const b = this.b;
    const r = rng(b.w * 131 + b.h);
    const spots = this.boardMeshes.torchSpots;
    const byRegion = new Map<number, typeof spots>();
    for (const sp of spots) {
      if (!byRegion.has(sp.region)) byRegion.set(sp.region, []);
      byRegion.get(sp.region)!.push(sp);
    }
    const taken = new Set<number>();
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
          postGeo ??= this.ownGeo(new THREE.CylinderGeometry(0.03, 0.04, 0.9, 6, 1).translate(0, -0.33, -0.02));
          const post = new THREE.Mesh(postGeo, woodMaterial('dark'));
          post.castShadow = this.quality !== 'low';
          t.root.add(post);
        }
        t.root.position.copy(sp.pos);
        t.root.rotation.y = sp.rotY;
        this.level.add(t.root);
        this.torches.push({ prop: t, tile: sp.tile });
        this.gate(t.root, [sp.tile]);
        this.wallHung.push(t.root);
        this.lightAnchors.push({ anchor: t.light, tile: sp.tile, obj: t.root, gutter: 1 });
        const fl = flameCtl(t.root);
        if (fl) this.torchFlames.push(fl);
      }
    });
    // wall decor on some unused spots
    let wallDecor = 0;
    for (const sp of spots) {
      if (taken.has(sp.tile) || r() > 0.09 || wallDecor > 18) continue;
      taken.add(sp.tile);
      const kind = DECOR_WALL[Math.floor(r() * DECOR_WALL.length)];
      const seed = Math.floor(r() * 1e6);
      // nothing hangs above a broken wall top
      if (sp.height < WALL_HEIGHT) continue;
      const d = createDecor(kind, seed);
      d.root.position.copy(sp.pos);
      d.root.position.y = WALL_DECOR_MOUNT_Y[kind] ?? 0.9;
      d.root.rotation.y = sp.rotY;
      this.level.add(d.root);
      this.props.push(d);
      this.gate(d.root, [sp.tile]);
      this.wallHung.push(d.root);
      wallDecor++;
    }
  }

  private scatterDecor(s: GameState) {
    const b = this.b;
    const q = this.q;
    const r = rng(b.w * 17 + b.h * 3 + 1);
    const busy = new Set<number>();
    const mark = (x: number, y: number) => busy.add(y * b.w + x);
    s.heroes.forEach((h) => mark(h.x, h.y));
    s.monsters.forEach((m) => mark(m.x, m.y));
    s.chests.forEach((c) => mark(c.x, c.y));
    s.traps.forEach((t) => mark(t.x, t.y));
    s.props.forEach((p) => mark(p.x, p.y));
    (s.pieces ?? []).forEach((p) => (p.tiles ?? [p.y * b.w + p.x]).forEach((i) => busy.add(i)));
    s.bones?.forEach((bn) => mark(bn.x, bn.y));
    q.start.forEach(([x, y]) => mark(x, y));
    if (q.exit) mark(q.exit[0], q.exit[1]);
    if (s.companion) mark(s.companion.x, s.companion.y);
    for (let i = 0; i < b.w * b.h; i++) if (b.solid[i] || s.terrain?.[i]) busy.add(i);
    const themed: Partial<Record<string, DecorKind[]>> = {
      crypt: ['bones', 'skull_pile', 'urn', 'candles', 'cobweb'],
      flooded: ['puddle', 'moss', 'rubble_small'],
      forge: ['ash_pile', 'barrel', 'crates', 'rubble_small'],
      library: ['candles', 'crates', 'cobweb'],
      throne: ['ash_pile', 'bones', 'candles', 'urn'],
      shrine: ['candles', 'urn', 'ash_pile'],
      cell: ['bones', 'puddle', 'rubble_small'],
      hall: ['barrel', 'crates', 'candles'],
    };
    for (let i = 0; i < b.w * b.h; i++) {
      const reg = b.region[i];
      if (reg < 0 || busy.has(i)) continue;
      const chance = reg === 0 ? 0.06 : 0.11;
      if (r() > chance) continue;
      const pool = (reg > 0 && themed[b.themes[reg]]) || DECOR_FLOOR;
      const kind = pool[Math.floor(r() * pool.length)];
      const x = i % b.w;
      const y = (i - x) / b.w;
      const d = createDecor(kind, Math.floor(r() * 1e6));
      const p = this.world(x, y);
      // push towards the corner nearest a wall so figures stay readable
      let ox = 0;
      let oz = 0;
      for (let dd = 0; dd < 4; dd++) {
        const nx = x + DX[dd];
        const ny = y + DY[dd];
        if (nx < 0 || ny < 0 || nx >= b.w || ny >= b.h || b.region[ny * b.w + nx] !== reg) {
          ox += DX[dd] * 0.3;
          oz += DY[dd] * 0.3;
        }
      }
      if (ox === 0 && oz === 0) {
        ox = (r() - 0.5) * 0.5;
        oz = (r() - 0.5) * 0.5;
      }
      d.root.position.set(p.x + ox, 0, p.z + oz);
      d.root.rotation.y = r() * Math.PI * 2;
      this.level.add(d.root);
      this.props.push(d);
      this.gate(d.root, [i]);
    }
  }

  // ---------------------------------------------------------------- figures

  private addFigure(key: FigureKey, rig: Rig, x: number, y: number, shown: boolean) {
    rig.root.position.copy(this.world(x, y));
    rig.root.visible = shown;
    rig.root.traverse((o) => (o.userData.figure = key));
    this.level.add(rig.root);
    this.figures.set(key, { rig, x, y, shown, fade: shown ? 1 : 0 });
    // face the nearest open direction
    rig.root.rotation.y = this.facingIntoRoom(x, y);
  }

  addMonster(m: MonsterState, shown: boolean) {
    if (this.figures.has(`monster:${m.id}`)) return;
    const rig = createMonsterRig(m.type, {
      seed: hashStr(m.id),
      quality: this.rigQuality,
      boss: m.boss,
      reducedMotion: this.opts.reducedMotion,
    });
    this.addFigure(`monster:${m.id}`, rig, m.x, m.y, shown);
    this.setElite(`monster:${m.id}`, m.elite);
  }

  /** An elite's aura at its base and a faint rim of its trait's colour (undefined: none). */
  setElite(key: FigureKey, trait: EliteTrait | undefined) {
    const f = this.figures.get(key);
    if (!f || f.elite === trait) return;
    if (f.aura) {
      f.aura.dispose();
      f.aura = undefined;
    }
    f.elite = trait;
    if (trait) {
      f.aura = createEliteAura(trait, this.rigQuality, 0.34);
      f.aura.setStrength(AURA_BASE);
      f.rig.root.add(f.aura.root);
    }
    if (!f.chant) f.rig.setTint?.(trait ? ELITE_COLOR[trait] : null, 0.22);
  }

  /** An elite acts: its aura flares and a ring of its colour runs out at its feet. */
  eliteFlare(key: FigureKey) {
    const f = this.figures.get(key);
    if (!f?.elite || !f.shown) return;
    f.flare = 1;
    f.rig.pulse?.(ELITE_COLOR[f.elite], 0.6);
    this.fx.eliteFlare(f.rig.root.position, ELITE_COLOR[f.elite]);
  }

  isElite(key: FigureKey) {
    return Boolean(this.figures.get(key)?.elite);
  }

  /** A cultist's chant: a pulsing red rim while its ritual runs. */
  setChant(key: FigureKey, on: boolean) {
    const f = this.figures.get(key);
    if (!f || Boolean(f.chant) === on) return;
    f.chant = on;
    if (!on) f.rig.setTint?.(f.elite ? ELITE_COLOR[f.elite] : null, 0.22);
  }

  has(key: FigureKey) {
    return this.figures.has(key);
  }

  tileOf(key: FigureKey): [number, number] | null {
    const f = this.figures.get(key);
    return f ? [f.x, f.y] : null;
  }

  /** Chest-height world point of a figure (or a tile). */
  chest(keyOrTile: FigureKey | [number, number]): THREE.Vector3 {
    if (Array.isArray(keyOrTile)) return this.world(keyOrTile[0], keyOrTile[1]).setY(0.5);
    const f = this.figures.get(keyOrTile);
    if (!f) return new THREE.Vector3();
    return f.rig.root.position.clone().setY(Math.max(0.35, f.rig.height * 0.6));
  }

  head(key: FigureKey): THREE.Vector3 {
    const f = this.figures.get(key);
    if (!f) return new THREE.Vector3();
    return f.rig.root.position.clone().setY(f.rig.height + 0.15);
  }

  setShown(key: FigureKey, shown: boolean) {
    const f = this.figures.get(key);
    if (!f || f.shown === shown) return;
    f.shown = shown;
    if (shown) f.rig.root.visible = true;
  }

  face(key: FigureKey, x: number, y: number) {
    const f = this.figures.get(key);
    if (!f) return;
    const p = this.world(x, y);
    const dx = p.x - f.rig.root.position.x;
    const dz = p.z - f.rig.root.position.z;
    if (Math.abs(dx) + Math.abs(dz) < 0.01) return;
    const target = Math.atan2(dx, dz);
    const from = f.rig.root.rotation.y;
    const diff = Math.atan2(Math.sin(target - from), Math.cos(target - from));
    void this.tween(this.opts.reducedMotion ? 0.01 : 0.16, (k) => (f.rig.root.rotation.y = from + diff * k));
  }

  /** Walks one tile (with turn and bob). */
  async stepTo(key: FigureKey, x: number, y: number, dur: number) {
    const f = this.figures.get(key);
    if (!f) return;
    this.face(key, x, y);
    const from = f.rig.root.position.clone();
    const to = this.world(x, y);
    f.x = x;
    f.y = y;
    f.rig.setMoving(true);
    await this.tween(dur, (k) => f.rig.root.position.lerpVectors(from, to, k));
    if (key === this.activeKey || key.startsWith('hero:')) this.keepInView(to);
  }

  stopMoving(key: FigureKey) {
    this.figures.get(key)?.rig.setMoving(false);
  }

  /** Sliding push (gale) without a walk cycle. */
  async slide(key: FigureKey, x: number, y: number, dur: number) {
    const f = this.figures.get(key);
    if (!f) return;
    const from = f.rig.root.position.clone();
    const to = this.world(x, y);
    f.x = x;
    f.y = y;
    await this.tween(dur, (k) => f.rig.root.position.lerpVectors(from, to, 1 - (1 - k) * (1 - k)));
  }

  anim(key: FigureKey, a: RigAnim): number {
    const f = this.figures.get(key);
    if (!f) return 0;
    if (a === 'death') {
      // the aura and the chant die with the figure
      f.aura?.setStrength(0);
      f.chant = false;
      f.flare = 0;
    }
    return f.rig.play(a);
  }

  /** Removes a figure after its death animation finished. */
  remove(key: FigureKey) {
    const f = this.figures.get(key);
    if (!f) return;
    this.level.remove(f.rig.root);
    f.aura?.dispose();
    f.rig.dispose();
    f.ice?.geometry.dispose();
    f.ward?.geometry.dispose();
    this.figures.delete(key);
  }

  /** Sinks a figure into the stairs. */
  async descend(key: FigureKey) {
    const f = this.figures.get(key);
    if (!f) return;
    const y0 = f.rig.root.position.y;
    await this.tween(0.6, (k) => {
      f.rig.root.position.y = y0 - k * 0.9;
      f.rig.root.scale.setScalar(1 - k * 0.3);
    });
    f.shown = false;
    f.rig.root.visible = false;
    f.rig.root.position.y = y0;
    f.rig.root.scale.setScalar(1);
  }

  async appear(key: FigureKey) {
    const f = this.figures.get(key);
    if (!f) return;
    f.shown = true;
    f.rig.root.visible = true;
    const y0 = f.rig.root.position.y;
    await this.tween(this.opts.reducedMotion ? 0.01 : 0.45, (k) => {
      const e = 1 - Math.pow(1 - k, 3);
      f.rig.root.scale.setScalar(0.2 + 0.8 * e);
      f.rig.root.position.y = y0 + (1 - e) * 0.6;
    });
  }

  setFrozen(key: FigureKey, on: boolean) {
    const f = this.figures.get(key);
    if (!f) return;
    if (on && !f.ice) {
      const g = new THREE.IcosahedronGeometry(0.42, 0);
      g.scale(1, (f.rig.height + 0.1) / 0.84, 1);
      g.translate(0, (f.rig.height + 0.1) / 2, 0);
      f.ice = new THREE.Mesh(g, iceMaterial());
      f.rig.root.add(f.ice);
    } else if (!on && f.ice) {
      f.rig.root.remove(f.ice);
      f.ice.geometry.dispose();
      f.ice = undefined;
    }
  }

  setWard(key: FigureKey, on: boolean) {
    const f = this.figures.get(key);
    if (!f) return;
    if (on && !f.ward) {
      const g = new THREE.SphereGeometry(0.55, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      f.ward = new THREE.Mesh(g, wardMaterial());
      f.rig.root.add(f.ward);
    } else if (!on && f.ward) {
      f.rig.root.remove(f.ward);
      f.ward.geometry.dispose();
      f.ward = undefined;
    }
  }

  setActive(key: FigureKey | null, focus = true) {
    if (this.activeKey && this.figures.has(this.activeKey)) this.figures.get(this.activeKey)!.rig.setHighlight(0);
    this.activeKey = key;
    const f = key ? this.figures.get(key) : null;
    if (f) {
      f.rig.setHighlight(1);
      if (focus) this.focus(f.x, f.y);
    }
  }

  setTargets(keys: FigureKey[]) {
    for (const [k, f] of this.figures) if (k !== this.activeKey) f.rig.setHighlight(keys.includes(k) ? 2 : 0);
  }

  // ---------------------------------------------------------------- state sync

  /** Makes doors, chests, traps, altars, relics and figure visibility match the state. */
  /** Developer tool: the whole map lit and every figure shown. A view only; the game state is untouched. */
  private reveal = false;
  private synced: { s: GameState; visible: ArrayLike<number> } | null = null;
  setReveal(on: boolean) {
    this.reveal = on;
    if (this.synced) this.sync(this.synced.s, this.synced.visible);
  }
  private everything() {
    return new Uint8Array(this.b.w * this.b.h).fill(1);
  }

  sync(s: GameState, seen: ArrayLike<number>) {
    const b = this.b;
    this.synced = { s, visible: seen };
    const visible = this.reveal ? this.everything() : seen;
    this.fog.set(visible, this.reveal ? visible : s.explored);
    this.terrain?.setAll(s.terrain ?? []);
    this.terrain?.refresh();
    this.terrain?.setVents(s.vents ?? []);
    this.hazards?.setCracks(s.cracks ?? []);
    this.hazards?.setMasonry(s.masonry ?? []);
    this.hazards?.setCollapse(Boolean(s.collapse));
    this.mood.set(s.dread ?? 0);
    this.setKindled(s.kindled ?? []);
    // loot first, so the gates below see the heaps
    this.loot.sync(s.loot ?? []);
    this.smoke.sync(s.smoke ?? [], true);
    this.applyGates();
    for (const d of s.doors) {
      const g = this.gates.get(d.id);
      if (g && g.open !== d.open) g.setOpen(d.open);
      const p = this.doors.get(d.id);
      if (!p) continue;
      p.setOpen(d.open);
      p.root.userData.door = d.id;
    }
    this.pieces?.sync(s);
    for (const c of s.chests) this.chests.get(c.id)?.setOpen(c.opened);
    for (const a of s.props) {
      if (a.type === 'shrine') {
        const sp = this.addShrine(a);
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
        this.level.remove(o);
        disposeRelic(o);
        this.relics.delete(k);
      }
    // figures
    for (const h of s.heroes) {
      const key = `hero:${h.id}`;
      const f = this.figures.get(key);
      if (!f) continue;
      this.place(f, h.x, h.y);
      this.setShown(key, h.alive && !h.escaped);
      this.setWard(key, h.ward > 0 || h.veil);
    }
    for (const m of s.monsters) {
      const key = `monster:${m.id}`;
      if (!m.alive) {
        if (this.figures.has(key) && !this.figures.get(key)!.shown) this.remove(key);
        continue;
      }
      if (!this.figures.has(key)) this.addMonster(m, false);
      const f = this.figures.get(key)!;
      this.place(f, m.x, m.y);
      this.setShown(key, this.sees(s, visible, m));
      this.setFrozen(key, m.frozen);
      this.setElite(key, m.elite);
      this.setChant(key, m.ritual !== undefined);
    }
    if (s.companion && this.figures.has('companion')) {
      const c = s.companion;
      const f = this.figures.get('companion')!;
      this.place(f, c.x, c.y);
      this.setShown('companion', !c.escaped && Boolean(visible[c.y * b.w + c.x] || c.freed));
    }
    this.setActive(s.phase === 'heroes' ? `hero:${s.active}` : null, false);
    // braziers and shrines the active hero can use: a soft ring under them
    this.usable = [];
    const h = s.phase === 'heroes' ? s.heroes.find((hh) => hh.id === s.active) : undefined;
    if (h) {
      for (const id of interactables(s, h)) {
        const f = /^f\d+$/.test(id) ? this.q.furniture[Number(id.slice(1))] : undefined;
        const p = f ? undefined : s.props.find((pp) => pp.id === id && pp.type === 'shrine');
        const at = f ?? p;
        if (at) this.usable.push(at.y * b.w + at.x);
      }
    }
  }

  /** Whether a monster shows: seen by the party (one on a dark tile only from next to it), or the developer's reveal. */
  private sees(s: GameState, visible: ArrayLike<number>, m: MonsterState) {
    if (!m.alive) return false;
    return this.reveal || monsterVisible(s, visible as Uint8Array, m);
  }

  setFog(visible: ArrayLike<number>, explored: ArrayLike<number>) {
    if (this.reveal) visible = explored = this.everything();
    this.fog.set(visible, explored);
    this.applyGates();
    this.terrain?.refresh();
  }

  private place(f: Figure, x: number, y: number) {
    if (f.x === x && f.y === y) return;
    f.x = x;
    f.y = y;
    f.rig.root.position.copy(this.world(x, y));
  }

  openDoor(id: string) {
    this.doors.get(id)?.setOpen(true);
  }
  openChest(id: string) {
    this.chests.get(id)?.setOpen(true);
  }
  sealAltar(id: string) {
    this.altars.get(id)?.setSealed(true);
  }
  revealTrap(id: string, type: 'pit' | 'spear' | 'glyph', x: number, y: number) {
    if (this.traps.has(id)) return;
    const t = createTrap(type);
    t.root.position.copy(this.world(x, y));
    this.level.add(t.root);
    this.traps.set(id, t);
  }
  removeTrap(id: string) {
    const t = this.traps.get(id);
    if (!t) return;
    this.level.remove(t.root);
    t.dispose();
    this.traps.delete(id);
  }

  // ---------------------------------------------------------------- terrain, the Ash Tide, braziers, shrines

  private terrainHost(): TerrainHost {
    return {
      fx: this.fx,
      addLight: (anchor, tile, obj) => {
        const e: AnchorEntry = { anchor, tile, obj };
        this.lightAnchors.push(e);
        return e;
      },
      removeLight: (anchor) => {
        this.lightAnchors = this.lightAnchors.filter((a) => a.anchor !== anchor);
        for (const l of this.lightPool) if ((l.userData.anchor as AnchorEntry | null)?.anchor === anchor) l.userData.anchor = null;
      },
      hideFloor: (tiles) => this.boardMeshes?.setFloorHidden(tiles),
      shake: (n) => this.shake(n),
      reduced: () => this.opts.reducedMotion,
    };
  }

  /** Some tiles' ground changes (an event card, a kindled brazier, vents gone to embers); resolves when it has settled. */
  terrainChange(tiles: number[], terrain: Terrain | null): Promise<void> {
    const waits = [this.terrain ? this.terrain.change(tiles, terrain) : Promise.resolve()];
    // cracked ground giving way: the slabs drop into the dark as the chasm opens
    const h = this.hazards;
    if (h && terrain === 'chasm') {
      const cracked = new Set(h.crackTiles);
      const falling = tiles.filter((i) => cracked.has(i));
      if (falling.length) {
        h.setCracks(h.crackTiles.filter((i) => !falling.includes(i)));
        waits.push(h.dropSlabs(falling));
      }
    }
    return Promise.all(waits).then(() => undefined);
  }

  // ---------------------------------------------------------------- the collapse, falling masonry (0.9)

  /** The hall begins to fall: a heavy rain of grit, a jolt, the light darkens, the exit lights up. */
  collapseBegin() {
    this.hazards?.setCollapse(true, true);
    this.mood.pulse(true);
  }

  /** Tiles crack: they fall at the next round. */
  addCracks(tiles: number[]) {
    const h = this.hazards;
    if (!h) return;
    h.setCracks([...new Set([...h.crackTiles, ...tiles])], true);
  }

  /** Tiles marked by falling masonry: a shadow from above, a warning ring, grit trickling down. */
  markMasonry(tiles: number[]) {
    this.hazards?.setMasonry(tiles, true);
  }

  /** The stones crash down on the marked tiles; resolves when the last has landed. */
  masonryFall(tiles: number[]): Promise<void> {
    return this.hazards ? this.hazards.dropStones(tiles) : Promise.resolve();
  }

  /** The ground fell under a hero, who scrambles to (x, y): a stumbling hop and dust. */
  async tumble(key: FigureKey, x: number, y: number) {
    const f = this.figures.get(key);
    if (!f) return;
    const rm = this.opts.reducedMotion;
    const r = f.rig.root;
    const from = r.position.clone();
    const to = this.world(x, y);
    this.face(key, x, y);
    f.x = x;
    f.y = y;
    this.fx.burst('dust', from.clone().setY(0.1));
    const hop = Math.min(1, 0.35 + from.distanceTo(to) * 0.2);
    await this.tween(rm ? 0.2 : 0.5, (k) => {
      r.position.lerpVectors(from, to, 1 - (1 - k) * (1 - k));
      if (!rm) {
        r.position.y = from.y + Math.sin(k * Math.PI) * 0.45 * hop;
        r.rotation.z = Math.sin(k * Math.PI) * 0.25;
      }
    });
    r.position.copy(to);
    r.rotation.z = 0;
    this.fx.burst('dust', to.clone().setY(0.1));
    this.anim(key, 'hit');
    this.shake(0.12);
    this.keepInView(to);
  }

  private ownGeo<G extends THREE.BufferGeometry>(g: G): G {
    this.ownedGeo.push(g);
    return g;
  }

  /** Pale shafts of light over some room tiles, spread apart (`per100` per hundred floor tiles). */
  private buildShafts(per100: number) {
    const b = this.b;
    const r = rng(b.w * 29 + b.h * 7);
    const floor: number[] = [];
    for (let i = 0; i < b.w * b.h; i++) if (b.region[i] > 0 && !b.solid[i]) floor.push(i);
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
      const sh = new LightShaft(0xfff2dc, this.quality === 'low' ? 0.09 : 0.13, i);
      sh.root.position.copy(this.world(i % b.w, Math.floor(i / b.w)));
      this.level.add(sh.root);
      this.shafts.push(sh);
      this.gate(sh.root, [i]);
    }
  }

  /** A vent rumble: the marked tiles crack open and glow until they erupt. */
  addVents(tiles: number[]) {
    this.terrain?.setVents(tiles, true);
    this.shake(0.1);
  }

  /** The marked vents erupt; resolves when the last has died down. */
  eruptVents(tiles: number[]): Promise<void> {
    this.shake(0.25);
    return this.terrain ? this.terrain.erupt(tiles) : Promise.resolve();
  }

  /** Rails along a straight run of tiles and a mine cart rushing down them; resolves when it has gone. */
  runCart(tiles: number[]): Promise<void> {
    return this.terrain ? this.terrain.runCart(tiles) : Promise.resolve();
  }

  /** The tide's value (GameState.dread): the scene's mood eases towards it. */
  setDread(value: number) {
    this.mood.set(value);
  }

  /** The tide crossed a level: a dark pulse at the screen's edges (rising) or a warm lift (falling). */
  tidePulse(rising: boolean) {
    this.mood.pulse(rising);
  }

  /** Braziers kindled now burn high; the others low. */
  setKindled(ids: string[]) {
    for (const [id, br] of this.braziers) br.target = ids.includes(id) ? 1 : 0;
  }

  /** A hero kindles a brazier: a flare rises and it burns high from now on. Returns the flare's length. */
  kindle(id: string): number {
    const br = this.braziers.get(id);
    if (!br) return 0;
    br.target = 1;
    br.flare = 1;
    this.fx.burst('flare', this.anchorWorld(br.entry, new THREE.Vector3()));
    return 1.1;
  }

  /** Where a brazier's flame burns (for facing and effects). */
  brazierTile(id: string): [number, number] | null {
    const f = /^f\d+$/.test(id) ? this.q.furniture[Number(id.slice(1))] : undefined;
    return f ? [f.x, f.y] : null;
  }

  private anchorWorld(e: AnchorEntry, out: THREE.Vector3) {
    e.obj.updateWorldMatrix(true, false);
    return out.copy(e.anchor.position).applyMatrix4(e.obj.matrixWorld);
  }

  /** A shrine (built once; `sealed` = used). */
  private addShrine(p: Pick<PropState, 'id' | 'x' | 'y' | 'sealed'>): ShrineProp {
    const have = this.shrines.get(p.id);
    if (have) return have;
    const sp = createShrine(this.quality);
    sp.root.position.copy(this.world(p.x, p.y));
    sp.root.rotation.y = this.facingIntoRoom(p.x, p.y);
    sp.setUsed(p.sealed);
    this.level.add(sp.root);
    this.shrines.set(p.id, sp);
    this.gate(sp.root, [p.y * this.b.w + p.x]);
    this.lightAnchors.push({ anchor: sp.light, tile: p.y * this.b.w + p.x, obj: sp.root });
    return sp;
  }

  /** A shrine rises out of the floor with dust. */
  async raiseShrine(p: Pick<PropState, 'id' | 'x' | 'y' | 'sealed'>) {
    const fresh = !this.shrines.has(p.id);
    const sp = this.addShrine(p);
    const at = this.chest([p.x, p.y]);
    this.fx.burst('dust', at);
    if (!fresh || this.opts.reducedMotion) return;
    this.shake(0.1);
    const r = sp.root;
    const rot = r.rotation.y;
    await this.tween(1.1, (k) => {
      const e = k * k * (3 - 2 * k);
      r.position.y = -0.75 * (1 - e);
      r.rotation.y = rot + (1 - e) * 0.35;
      if (k > 0.5 && !r.userData.dusted) {
        r.userData.dusted = true;
        this.fx.burst('door', at);
      }
    });
    r.position.y = 0;
    r.rotation.y = rot;
  }

  /** A hero prays at a shrine: its candles flare and a column of light rises, then it is spent. Returns the time to wait. */
  pray(id: string): number {
    const sp = this.shrines.get(id);
    if (!sp || sp.used) return 0;
    void sp.pray();
    return this.opts.reducedMotion ? 1 : 1.6;
  }

  /** A room's ill omen: every light in it flickers cold for a moment. */
  omenRoom(room: number) {
    this.omen = { t: 0, dur: this.opts.reducedMotion ? 1.2 : 1.6, room };
  }

  /** A monster pushed into a chasm drops out of sight (the death that follows plays no second animation). */
  async fall(key: FigureKey) {
    const f = this.figures.get(key);
    if (!f) return;
    const r = f.rig.root;
    const y0 = r.position.y;
    const rm = this.opts.reducedMotion;
    const tilt = hashStr(key) % 2 ? 0.7 : -0.7;
    this.fx.burst('dust', this.chest([f.x, f.y]));
    await this.tween(rm ? 0.35 : 0.9, (k) => {
      const e = k * k;
      r.position.y = y0 - e * 1.9;
      if (!rm) r.rotation.z = tilt * e;
      r.scale.setScalar(1 - 0.35 * k);
    });
    f.shown = false;
    f.fade = 0;
    r.visible = false;
  }

  /** A monster drops from above into a room (an ambush): a fall, a thud, dust. */
  async dropIn(key: FigureKey) {
    const f = this.figures.get(key);
    if (!f) return;
    if (this.opts.reducedMotion) {
      await this.appear(key);
      return;
    }
    f.shown = true;
    f.fade = 1;
    const r = f.rig.root;
    r.visible = true;
    const y0 = r.position.y;
    await this.tween(0.42, (k) => (r.position.y = y0 + 2.6 * (1 - k * k)));
    r.position.y = y0;
    this.fx.burst('dust', this.chest([f.x, f.y]));
    this.fx.burst('door', this.chest([f.x, f.y]));
    this.shake(0.16);
    await this.tween(0.2, (k) => {
      const q = Math.sin(k * Math.PI);
      r.scale.set(1 + 0.12 * q, 1 - 0.16 * q, 1 + 0.12 * q);
    });
    r.scale.setScalar(1);
  }

  // ---------------------------------------------------------------- room pieces, bones, rituals (0.8)

  private pieceHost(): PieceHost {
    return {
      fx: this.fx,
      addLight: (anchor, tile, obj) => this.lightAnchors.push({ anchor, tile, obj }),
      removeLight: (anchor) => {
        this.lightAnchors = this.lightAnchors.filter((a) => a.anchor !== anchor);
        for (const l of this.lightPool) if ((l.userData.anchor as AnchorEntry | null)?.anchor === anchor) l.userData.anchor = null;
      },
      shake: (n) => this.shake(n),
      reduced: () => this.opts.reducedMotion,
      explored: (i) => this.reveal || this.fog.explored(i),
      facing: (x, y) => this.facingIntoRoom(x, y),
    };
  }

  /** Where a piece stands (a bridge: its middle tile). */
  pieceTile(id: string): [number, number] | null {
    return this.pieces?.where(id) ?? null;
  }

  /** A powder barrel's fuse burns down; resolves at the blast (fire ball and shock ring included). */
  async explodeBarrel(id: string, x: number, y: number) {
    await this.pieces?.explode(id);
    const at = this.world(x, y).setY(0.35);
    this.fx.burst('blast', at);
    this.shake(0.38);
    if (!this.opts.reducedMotion) this.hitStop(0.06);
  }

  /** A chandelier drops; resolves when it crashes onto `tiles` (dust on each). */
  async dropChandelier(id: string, tiles: Array<[number, number]>) {
    await this.pieces?.dropChandelier(id);
    for (const [x, y] of tiles) this.fx.burst('crash', this.world(x, y));
    this.shake(0.3);
  }

  pullLever(id: string, on: boolean): Promise<void> {
    return this.pieces?.pullLever(id, on) ?? Promise.resolve();
  }

  /** A portcullis rises (resolves when up) or drops (resolves after the slam). */
  async setGate(doorId: string, open: boolean) {
    const g = this.gates.get(doorId);
    if (!g) return;
    if (open) await g.raise();
    else {
      await g.lower();
      this.shake(0.12);
    }
  }

  /** The tiles either side of a door (to frame it). */
  doorTiles(doorId: string): Array<[number, number]> {
    const d = this.synced?.s.doors.find((dd) => dd.id === doorId);
    return d ? [[d.x, d.y], [d.x + DX[d.d], d.y + DY[d.d]]] : [];
  }

  shoveStatue(id: string, x: number, y: number, filled: boolean): Promise<void> {
    return this.pieces?.shove(id, x, y, filled) ?? Promise.resolve();
  }

  cutBridge(id: string): Promise<void> {
    return this.pieces?.cut(id) ?? Promise.resolve();
  }

  /**
   * A skeleton falls apart where it stands: it crumples, then its bones lie on the tile (they may
   * rise). The figure fades out and is removed.
   */
  async collapseToBones(key: FigureKey, id: string, x: number, y: number) {
    const f = this.figures.get(key);
    const rm = this.opts.reducedMotion;
    if (f) {
      const dur = f.rig.play('death');
      f.aura?.setStrength(0);
      // the crumple, not the burning away that follows it
      await this.wait(rm ? 0.25 : Math.min(0.8, Math.max(0.3, (dur - 1) * 0.6)));
      f.shown = false;
    }
    this.pieces?.addBones(id, x, y, true);
    this.fx.burst('bonebreak', this.world(x, y).setY(0.15));
    await this.wait(0.3);
    this.remove(key);
  }

  /** Bones lying where a skeleton fell (when no collapse played). */
  addBones(id: string, x: number, y: number) {
    this.pieces?.addBones(id, x, y, true);
  }

  hasBones(id: string) {
    return this.pieces?.hasBones(id) ?? false;
  }

  /** The bones knit back together; resolves as they flash (show the figure then). */
  async riseBones(id: string, x: number, y: number) {
    this.fx.burst('rise', this.world(x, y).setY(0.4));
    await this.pieces?.rise(id);
  }

  crushBones(id: string): Promise<void> {
    return this.pieces?.crush(id) ?? Promise.resolve();
  }

  /** A figure stands up out of the floor (a skeleton the ritual summoned, or one risen from its bones). */
  async riseFromGround(key: FigureKey, depth = 0.9) {
    const f = this.figures.get(key);
    if (!f) return;
    f.shown = true;
    f.fade = 1;
    const r = f.rig.root;
    r.visible = true;
    const y0 = 0;
    this.fx.burst('dust', this.chest([f.x, f.y]));
    if (this.opts.reducedMotion) {
      await this.appear(key);
      return;
    }
    await this.tween(0.75, (k) => {
      const e = 1 - Math.pow(1 - k, 3);
      r.position.y = y0 - depth * (1 - e);
      r.rotation.z = Math.sin(k * Math.PI * 3) * 0.06 * (1 - k);
    });
    r.position.y = y0;
    r.rotation.z = 0;
  }

  /**
   * A lurking ghoul bursts out of the sarcophagus next to its tile: the lid shudders, grave dust
   * and chips fly, and the ghoul leaps out onto its tile.
   */
  async burstOut(key: FigureKey) {
    const f = this.figures.get(key);
    if (!f) return;
    const b = this.b;
    let lid: THREE.Object3D | null = null;
    for (let d = 0; d < 4 && !lid; d++) {
      const nx: number = f.x + DX[d];
      const ny: number = f.y + DY[d];
      if (nx < 0 || ny < 0 || nx >= b.w || ny >= b.h) continue;
      const fi: number = b.furnitureAt[ny * b.w + nx];
      if (fi >= 0 && this.q.furniture[fi]?.type === 'sarcophagus') lid = this.furnitureProps.get(fi)?.root ?? null;
    }
    const rm = this.opts.reducedMotion;
    const home = this.world(f.x, f.y);
    const from = lid ? lid.position.clone() : home.clone();
    // the lid shudders
    if (lid && !rm) {
      const p0 = lid.position.clone();
      const r0 = lid.rotation.y;
      await this.tween(0.45, (k) => {
        const a = (1 - k) * 0.035;
        lid!.position.set(p0.x + Math.sin(k * 70) * a, p0.y + Math.abs(Math.sin(k * 45)) * a, p0.z + Math.cos(k * 63) * a);
        lid!.rotation.y = r0 + Math.sin(k * 50) * a * 0.6;
        lid!.updateMatrix();
      });
      lid.position.copy(p0);
      lid.rotation.y = r0;
      lid.updateMatrix();
    }
    this.fx.burst('lidburst', from.clone().setY(0.2));
    this.shake(0.2);
    // the leap: out of the stone box, over its edge, onto the tile
    f.shown = true;
    f.fade = 1;
    const r = f.rig.root;
    r.visible = true;
    this.face(key, f.x + (f.x - Math.round(from.x + (b.w - 1) / 2)), f.y + (f.y - Math.round(from.z + (b.h - 1) / 2)));
    if (rm) {
      r.position.copy(home);
      await this.appear(key);
      return;
    }
    const start = from.clone().setY(0.35);
    await this.tween(0.42, (k) => {
      r.position.lerpVectors(start, home, k);
      r.position.y = start.y * (1 - k) + 0.9 * 4 * k * (1 - k) * 0.5;
      r.scale.setScalar(0.85 + 0.15 * k);
    });
    r.position.copy(home);
    this.fx.burst('dust', this.chest([f.x, f.y]));
    await this.tween(0.16, (k) => {
      const q = Math.sin(k * Math.PI);
      r.scale.set(1 + 0.1 * q, 1 - 0.14 * q, 1 + 0.1 * q);
    });
    r.scale.setScalar(1);
  }

  /** A cultist begins a ritual: a circle kindles under it and it starts to chant. */
  ritualBegin(key: FigureKey, id: string) {
    const f = this.figures.get(key);
    if (!f) return;
    this.pieces?.ritualBegin(id, f.x, f.y);
    this.setChant(key, true);
  }

  ritualProgress(id: string, p: number) {
    this.pieces?.ritualProgress(id, p);
  }

  /** The ritual completes: the circle blazes; resolves at the flare. */
  async ritualDone(key: FigureKey, id: string) {
    this.setChant(key, false);
    this.figures.get(key)?.rig.pulse?.('#ff3a1a', 1.2);
    await this.pieces?.ritualDone(id);
  }

  ritualBroken(key: FigureKey, id: string): Promise<void> {
    this.setChant(key, false);
    return this.pieces?.ritualBroken(id) ?? Promise.resolve();
  }

  /** A red mist drawn out of `from` into the vampire `to`. Returns its length. */
  drain(from: FigureKey, to: FigureKey): number {
    this.figures.get(to)?.rig.pulse?.('#ff2030', 0.9);
    return this.fx.drain(this.chest(from), this.chest(to));
  }

  // ---------------------------------------------------------------- overlays

  private buildOverlay() {
    const n = this.b.w * this.b.h;
    const geo = new THREE.PlaneGeometry(0.94, 0.94);
    geo.rotateX(-Math.PI / 2);
    this.overlayMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vCol;
        void main() {
          vUv = uv;
          vCol = vec3(1.0);
          #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vCol;
        void main() {
          vec2 q = abs(vUv - 0.5) * 2.0;
          float box = max(q.x, q.y);
          float edge = smoothstep(0.62, 0.93, box) * (1.0 - smoothstep(0.93, 1.0, box));
          float fill = 0.16 * (1.0 - smoothstep(0.0, 0.95, box));
          float pulse = 0.85 + 0.15 * sin(uTime * 3.0);
          gl_FragColor = vec4(vCol * (edge * 0.9 + fill) * pulse, 1.0);
        }`,
    });
    this.overlay = new THREE.InstancedMesh(geo, this.overlayMat, n);
    this.overlay.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.overlay.count = 0;
    this.overlay.frustumCulled = false;
    this.overlay.renderOrder = 2;
    this.ownedGeo.push(geo);
    this.ownedMat.push(this.overlayMat);
    this.overlay.userData.noAO = true;
    this.scene.add(this.overlay);
  }

  setHighlights(h: Highlights) {
    if (!this.overlay) return;
    const colors = new Map<number, THREE.Color>();
    const set = (i: number, c: number, mul = 1) => colors.set(i, new THREE.Color(c).multiplyScalar(mul));
    for (const i of h.reach ?? []) set(i, 0xd9a54a, 0.45);
    for (const i of h.tiles ?? []) set(i, 0x9d7bff, 0.8);
    for (const i of h.path ?? []) set(i, 0xffd27a, 1.1);
    for (const i of h.targets ?? []) set(i, 0xff4a3a, 1.1);
    // braziers and shrines within reach of the active hero, when nothing else is asked
    if (h.selected != null) for (const i of this.usable) if (!colors.has(i)) set(i, 0xff9a3a, 0.5);
    if (h.selected != null) set(h.selected, 0xffe2a0, 0.9);
    if (h.hover != null && !colors.has(h.hover)) set(h.hover, 0xffffff, 0.35);
    const m = new THREE.Matrix4();
    let k = 0;
    colors.forEach((c, i) => {
      const x = i % this.b.w;
      const y = (i - x) / this.b.w;
      const p = this.world(x, y);
      m.makeTranslation(p.x, 0.02, p.z);
      this.overlay.setMatrixAt(k, m);
      this.overlay.setColorAt(k, c);
      k++;
    });
    this.overlay.count = k;
    this.overlay.instanceMatrix.needsUpdate = true;
    if (this.overlay.instanceColor) this.overlay.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- floating text

  floatText(at: THREE.Vector3, text: string, color: string, big = false, style: FloatStyle = {}) {
    const c = document.createElement('canvas');
    const font = `700 ${big ? 58 : 46}px Cinzel, Georgia, serif`;
    // long lines (a whole sentence) get a wider canvas rather than a squeezed one
    let ctx = c.getContext('2d')!;
    ctx.font = font;
    const wide = Math.min(1024, Math.max(256, Math.ceil(ctx.measureText(text).width / 64) * 64 + 32));
    c.width = wide;
    c.height = 96;
    ctx = c.getContext('2d')!;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 9;
    ctx.strokeStyle = style.stroke ?? 'rgba(10,6,4,0.92)';
    ctx.strokeText(text, wide / 2, 50, wide - 10);
    if (style.stroke) {
      // a dark inner outline keeps a coloured outline readable on light floors
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(10,6,4,0.85)';
      ctx.strokeText(text, wide / 2, 50, wide - 10);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, wide / 2, 50, wide - 10);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false });
    const s = new THREE.Sprite(mat);
    const k = style.scale ?? 1;
    s.scale.set((big ? 1.9 : 1.5) * k * (wide / 256), (big ? 0.71 : 0.56) * k, 1);
    s.position.copy(at);
    s.renderOrder = 10;
    s.userData.noAO = true;
    this.scene.add(s);
    this.floaters.push({ sprite: s, t: 0, dur: style.dur ?? (big ? 1.6 : 1.2), y0: at.y, rise: 0.9 });
  }

  private disposeSprite(s: THREE.Sprite) {
    this.scene.remove(s);
    s.material.map?.dispose();
    s.material.dispose();
  }

  shake(amount: number) {
    if (!this.opts.shake || this.opts.reducedMotion) return;
    this.shakeAmt = Math.max(this.shakeAmt, amount);
  }

  // ---------------------------------------------------------------- time

  /**
   * A killing blow's beat: the world's animations slow to about a third for `dur` real
   * seconds while the camera leans a little towards `at`, then all eases back. Nothing
   * under reduced motion; the camera is never left displaced.
   */
  slowMo(at: THREE.Vector3, dur = 0.5, low = 0.35) {
    if (this.opts.reducedMotion) return;
    const dist = this.camera.position.distanceTo(at);
    this.slow = { t: 0, dur, low, at: at.clone(), push: THREE.MathUtils.clamp(dist * 0.08, 0.4, 1.3) };
  }

  /** A short freeze of every animation (hit-stop), in real seconds. */
  hitStop(sec: number) {
    if (this.opts.reducedMotion) return;
    this.freeze = Math.max(this.freeze, sec);
  }

  /** This frame's animation time scale (1 normally); advances slow motion and hit-stop by real time. */
  private stepTimeScale(dt: number) {
    let k = 1;
    let lean = 0;
    if (this.freeze > 0) {
      this.freeze -= dt;
      k = 0.03;
    }
    const s = this.slow;
    if (s) {
      s.t += dt;
      const u = s.t / s.dur;
      if (u >= 1) this.slow = null;
      else {
        // drop fast, hold, ease back over the last 40%
        const e = u < 0.12 ? u / 0.12 : u > 0.6 ? 1 - THREE.MathUtils.smoothstep(u, 0.6, 1) : 1;
        k = Math.min(k, 1 - (1 - s.low) * e);
        lean = e;
      }
    }
    if (s && lean > 0) {
      FOLLOW_D.subVectors(s.at, this.camera.position);
      const len = FOLLOW_D.length();
      this.pushOffset.copy(FOLLOW_D).multiplyScalar(len > 1e-4 ? (s.push * lean) / len : 0);
    } else this.pushOffset.set(0, 0, 0);
    return k;
  }

  // ---------------------------------------------------------------- loot, belt items, smoke

  /** A slain foe's drop flies out of `from` and lands as (or onto) the heap at (x, y). Returns its length. */
  dropLoot(id: string, x: number, y: number, gold: number, items: ConsumableId[], from: THREE.Vector3): number {
    return this.loot.spill(id, x, y, gold, items, from);
  }

  /** A hero gathers a heap: its coins stream into them. Returns the time until the last coin arrives. */
  gatherLoot(id: string, hero: FigureKey, quick: boolean): number {
    return this.loot.gather(id, this.chest(hero), quick);
  }

  /** A belt item thrown in a spinning arc. Returns the flight time. */
  throwItem(item: ConsumableId, from: THREE.Vector3, to: THREE.Vector3, arc?: number): number {
    return this.loot.throwItem(item, from, to, arc);
  }

  /** An ember scroll held up in front of a hero flares and burns to ash. Returns its length. */
  burnScroll(hero: FigureKey): number {
    const f = this.figures.get(hero);
    if (!f) return 0;
    const yaw = f.rig.root.rotation.y;
    const at = f.rig.root.position.clone().add(TMP.set(Math.sin(yaw) * 0.42, Math.max(0.5, f.rig.height * 0.62), Math.cos(yaw) * 0.42));
    this.fx.burst('scroll', at);
    return this.loot.burnItem('ember_scroll', at, yaw + Math.PI / 2);
  }

  addSmoke(x: number, y: number, r: number) {
    this.smoke.add(x, y, r);
  }

  fadeSmoke(x: number, y: number) {
    this.smoke.fade(x, y);
  }

  // ---------------------------------------------------------------- camera

  focus(x: number, y: number, instant = false) {
    const p = this.world(x, y);
    this.follow.copy(p);
    this.following = true;
    if (instant || this.opts.reducedMotion) this.moveTarget(p);
  }

  /**
   * If any of these tiles is off screen (or near an edge), glide to their centre, so a
   * spotted foe is not left outside a narrow phone view.
   */
  frameTiles(tiles: Array<[number, number]>) {
    if (!tiles.length) return;
    const c = FRAME_C.set(0, 0, 0);
    let outside = false;
    for (const [x, y] of tiles) {
      const p = this.world(x, y);
      c.add(p);
      FRAME_P.copy(p).project(this.camera);
      if (Math.abs(FRAME_P.x) > 0.82 || Math.abs(FRAME_P.y) > 0.75) outside = true;
    }
    if (!outside) return;
    c.divideScalar(tiles.length);
    this.follow.copy(c);
    this.following = true;
    if (this.opts.reducedMotion) this.moveTarget(c);
  }

  private keepInView(p: THREE.Vector3) {
    if (this.controls.target.distanceTo(p) > 3.2) {
      this.follow.copy(p);
      this.following = true;
    }
  }

  private moveTarget(p: THREE.Vector3) {
    const delta = p.clone().sub(this.controls.target);
    this.controls.target.add(delta);
    this.camera.position.add(delta);
  }

  /** Camera presets: polar angle from vertical, distance, and azimuth (null keeps the current one). */
  setView(v: CameraView) {
    const presets: Record<CameraView, { polar: number; dist: number; az: number | null }> = {
      table: { polar: 0.72, dist: 14.5, az: 0 },
      iso: { polar: 0.85, dist: 16, az: Math.PI / 4 },
      top: { polar: 0.3, dist: 19, az: null },
      hero: { polar: 1.02, dist: 7.5, az: null },
    };
    const p = presets[v];
    if (v === 'hero' && this.activeKey) {
      const f = this.figures.get(this.activeKey);
      if (f) this.focus(f.x, f.y);
    }
    const off = this.camera.position.clone().sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(off);
    const from = { polar: sph.phi, dist: sph.radius, az: sph.theta };
    let toAz = p.az ?? from.az;
    toAz = from.az + Math.atan2(Math.sin(toAz - from.az), Math.cos(toAz - from.az));
    this.following = v === 'hero';
    void this.tween(this.opts.reducedMotion ? 0.01 : 0.7, (k) => {
      const e = k * k * (3 - 2 * k);
      const s = new THREE.Spherical(from.dist + (p.dist - from.dist) * e, from.polar + (p.polar - from.polar) * e, from.az + (toAz - from.az) * e);
      this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(s));
    });
  }

  /** Keyboard camera: pan in screen-aligned ground axes, rotate, zoom. */
  pan(right: number, forward: number) {
    this.following = false;
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.y = 0;
    dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const d = side.multiplyScalar(right).add(dir.multiplyScalar(forward));
    this.moveTarget(this.controls.target.clone().add(d));
    this.clampTarget();
  }

  rotate(angle: number) {
    const off = this.camera.position.clone().sub(this.controls.target);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    this.camera.position.copy(this.controls.target).add(off);
  }

  zoom(f: number) {
    const off = this.camera.position.clone().sub(this.controls.target);
    const len = THREE.MathUtils.clamp(off.length() * f, this.controls.minDistance, this.controls.maxDistance);
    off.setLength(len);
    this.camera.position.copy(this.controls.target).add(off);
  }

  private clampTarget() {
    if (!this.b) return;
    const t = this.controls.target;
    const hx = this.b.w / 2 + 1;
    const hz = this.b.h / 2 + 1;
    const cx = THREE.MathUtils.clamp(t.x, -hx, hx);
    const cz = THREE.MathUtils.clamp(t.z, -hz, hz);
    if (cx !== t.x || cz !== t.z) this.moveTarget(new THREE.Vector3(cx, t.y, cz));
  }

  // ---------------------------------------------------------------- picking

  private onDown = (e: PointerEvent) => {
    if (e.button === 0) this.down = { x: e.clientX, y: e.clientY };
  };
  private onUp = (e: PointerEvent) => {
    if (e.button !== 0 || !this.down) return;
    const moved = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y);
    this.down = null;
    if (moved > 8) return;
    this.opts.onPick(this.pick(e.clientX, e.clientY), 'click');
  };
  private onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    this.opts.onPick(this.pick(e.clientX, e.clientY), 'hover');
  };
  private onLeave = () => this.opts.onPick({ tile: null, figure: null, door: null }, 'hover');
  private onContext = (e: Event) => e.preventDefault();

  pick(cx: number, cy: number): PickResult {
    const out: PickResult = { tile: null, figure: null, door: null };
    if (!this.b) return out;
    const rect = this.canvas.getBoundingClientRect();
    NDC.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    RAY.setFromCamera(NDC, this.camera);
    // figures first (approximate each as a sphere at chest height)
    let best = Infinity;
    for (const [k, f] of this.figures) {
      if (!f.shown || !f.rig.root.visible) continue;
      const c = TMP.copy(f.rig.root.position).setY(f.rig.height * 0.5);
      const r = Math.max(0.32, f.rig.height * 0.42);
      const d = RAY.ray.distanceSqToPoint(c);
      if (d < r * r) {
        const along = RAY.ray.origin.distanceTo(c);
        if (along < best) {
          best = along;
          out.figure = k;
        }
      }
    }
    // doors
    const doorRoots = [...this.doors.values()].map((d) => d.root).filter((r) => r.visible);
    const hit = RAY.intersectObjects(doorRoots, true)[0];
    if (hit && hit.distance < best) {
      let o: THREE.Object3D | null = hit.object;
      while (o && !o.userData.door) o = o.parent;
      if (o) out.door = o.userData.door as string;
    }
    // ground plane
    const t = -RAY.ray.origin.y / RAY.ray.direction.y;
    if (t > 0) {
      const p = RAY.ray.at(t, TMP);
      const x = Math.round(p.x + (this.b.w - 1) / 2);
      const y = Math.round(p.z + (this.b.h - 1) / 2);
      if (x >= 0 && y >= 0 && x < this.b.w && y < this.b.h) out.tile = y * this.b.w + x;
    }
    if (out.figure) {
      const f = this.figures.get(out.figure)!;
      out.tile = f.y * this.b.w + f.x;
    }
    return out;
  }

  // ---------------------------------------------------------------- tweens

  /** False once disposed: animations stop early instead of waiting on a dead frame loop. */
  get alive() {
    return !this.disposed;
  }

  tween(dur: number, fn: (k: number) => void): Promise<void> {
    return new Promise((done) => {
      if (dur <= 0.011 || this.disposed) {
        fn(1);
        done();
        return;
      }
      this.tweens.push({ t: 0, dur, fn, done });
    });
  }

  wait(sec: number) {
    return this.tween(sec, () => {});
  }

  // ---------------------------------------------------------------- quality

  setQuality(q: Quality | 'auto') {
    this.auto = q === 'auto';
    const next = q === 'auto' ? pickQuality(this.renderer) : q;
    this.governor = new FpsGovernor(next);
    if (next !== this.quality) {
      this.quality = next;
      this.applyQuality();
    }
  }

  setOptions(o: Partial<Pick<WorldOptions, 'reducedMotion' | 'shake'>>) {
    Object.assign(this.opts, o);
    setPropsReducedMotion(this.opts.reducedMotion);
    setFlameMotion(this.opts.reducedMotion);
    setSetpiecesReducedMotion(this.opts.reducedMotion);
    for (const f of this.figures.values()) f.rig.setReducedMotion(this.opts.reducedMotion);
    this.fx.setReducedMotion(this.opts.reducedMotion);
    this.loot.setReducedMotion(this.opts.reducedMotion);
    this.smoke.setReducedMotion(this.opts.reducedMotion);
    if (this.opts.reducedMotion) {
      this.slow = null;
      this.freeze = 0;
    }
  }

  /** `manual` is a settings change; the FPS governor's steps keep the light count, so no shader recompiles. */
  private applyQuality(manual = true) {
    const q = this.quality;
    this.renderer.shadowMap.enabled = q !== 'low';
    this.key.castShadow = q !== 'low';
    const size = q === 'high' ? 2048 : 1024;
    if (this.key.shadow.mapSize.x !== size) {
      this.key.shadow.mapSize.set(size, size);
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
    }
    this.key.shadow.radius = q === 'high' ? 4 : 2;
    const pool = manual ? (q === 'high' ? 8 : q === 'medium' ? 5 : 2) : this.lightPool.length;
    while (this.lightPool.length > pool) {
      const l = this.lightPool.pop()!;
      this.scene.remove(l);
      l.dispose();
    }
    while (this.lightPool.length < pool) {
      const l = new THREE.PointLight(this.biome.torch, 0, 6.5, 1.7);
      l.userData.anchor = null;
      this.scene.add(l);
      this.lightPool.push(l);
    }
    this.post.setQuality(q);
    this.fx.setQuality(q);
    this.smoke?.setQuality(q);
    // the governor can drop a tier mid-quest: what the low tier leaves out goes with it
    this.boardMeshes?.setQuality(q);
    this.terrain?.setQuality(q);
    this.pieces?.setQuality(q);
    if (this.air) this.air.points.visible = q !== 'low';
    this.mood.setAsh(q === 'low' ? null : this.ash);
    this.resize();
    this.opts.onQuality?.(q);
  }

  // moving the window to a screen with another pixel density changes no size, so watch it
  private dprQuery: MediaQueryList | null = null;
  private onDpr = () => {
    this.dprQuery?.removeEventListener('change', this.onDpr);
    this.watchDpr();
    this.resize();
  };
  private watchDpr() {
    if (typeof matchMedia !== 'function') return;
    this.dprQuery = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    this.dprQuery.addEventListener('change', this.onDpr);
  }

  resize() {
    const host = this.canvas.parentElement ?? this.canvas;
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    this.camera.aspect = w / h;
    // portrait screens: widen the view so the board still fits
    this.camera.fov = w < h ? 55 : 42;
    this.camera.updateProjectionMatrix();
    // post.setSize sizes the renderer and caps the pixel ratio for the tier
    this.post.setSize(w, h);
  }

  // ---------------------------------------------------------------- frame

  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const rawDt = this.last ? (now - this.last) / 1000 : 0.016;
    const realDt = Math.min(0.1, rawDt);
    this.last = now;
    if (document.hidden) return;
    // slow motion and hit-stop scale every animation; the camera keeps real time
    const dt = realDt * this.stepTimeScale(realDt);
    this.time += dt;
    const reduced = this.opts.reducedMotion;

    // tweens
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

    for (const f of this.figures.values()) {
      if (f.shown) {
        f.fade = Math.min(1, f.fade + dt * 4);
        f.rig.root.visible = true;
      } else {
        f.fade = Math.max(0, f.fade - dt * 4);
        if (f.fade === 0) f.rig.root.visible = false;
      }
      if (f.rig.root.visible) f.rig.update(dt, this.time);
      if (f.aura && f.rig.root.visible) {
        if (f.flare) {
          f.flare = Math.max(0, f.flare - dt * 1.6);
          f.aura.setStrength(AURA_BASE + (1 - AURA_BASE) * f.flare + 0.4 * f.flare);
        }
        f.aura.update(dt, this.time);
      }
      // a chanting cultist's rim breathes red
      if (f.chant && f.rig.root.visible) f.rig.setTint?.('#ff3a1a', reduced ? 0.45 : 0.4 + 0.3 * Math.sin(this.time * 5.5));
    }
    for (const p of this.props) p.update?.(dt, this.time);
    for (const p of this.doors.values()) p.update?.(dt, this.time);
    for (const p of this.chests.values()) p.update?.(dt, this.time);
    for (const p of this.traps.values()) p.update?.(dt, this.time);
    for (const p of this.altars.values()) p.update?.(dt, this.time);
    for (const p of this.shrines.values()) p.update(dt, this.time);
    for (const t of this.torches) t.prop.update?.(dt, this.time);
    for (const g of this.gates.values()) g.update(dt, this.time);
    this.pieces?.update(dt, this.time);
    this.terrain?.update(dt, this.time);
    this.hazards?.update(dt, this.time);
    for (const sh of this.shafts) sh.update(this.time, reduced);
    this.mood.update(dt, this.time, reduced);
    this.updateFlames(dt);
    for (const r of this.relics.values()) if (!reduced) r.rotation.y += dt * 1.2;
    this.fx.update(dt, this.time);
    this.loot.update(dt);
    this.smoke.update(dt);
    this.fog?.update(dt, reduced);
    this.overlayMat && (this.overlayMat.uniforms.uTime.value = reduced ? 0 : this.time);

    // floating texts
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t += dt;
      const k = f.t / f.dur;
      f.sprite.position.y = f.y0 + (reduced ? 0.2 : k * f.rise);
      f.sprite.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      if (k >= 1) {
        this.disposeSprite(f.sprite);
        this.floaters.splice(i, 1);
      }
    }

    // lights
    this.updateLights(dt);

    // camera follow, controls, shake
    this.camera.position.sub(this.shakeOffset).sub(this.appliedPush);
    if (this.following) {
      const d = FOLLOW_D.copy(this.follow).sub(this.controls.target);
      if (d.length() < 0.02 || this.opts.reducedMotion) {
        this.following = false;
        this.moveTarget(FOLLOW_P.copy(this.follow));
      } else this.moveTarget(FOLLOW_P.copy(this.controls.target).add(d.multiplyScalar(Math.min(1, realDt * 4))));
    }
    this.controls.update();
    this.clampTarget();
    if (this.shakeAmt > 0.001) {
      this.shakeAmt *= Math.pow(0.02, realDt);
      this.shakeOffset.set((Math.random() - 0.5) * this.shakeAmt, (Math.random() - 0.5) * this.shakeAmt, (Math.random() - 0.5) * this.shakeAmt);
    } else this.shakeOffset.set(0, 0, 0);
    this.camera.position.add(this.shakeOffset);
    // the slow-motion lean, measured from the camera's own place, removed again next frame
    this.appliedPush.copy(this.pushOffset);
    this.camera.position.add(this.appliedPush);
    this.boardMeshes?.updateCutaway(this.camera, this.controls.target, true);
    this.sky?.update(this.camera, this.time);
    this.updateWallHung();
    if (!this.opts.reducedMotion) {
      this.boardMeshes?.update(this.time);
      if (this.air?.points.visible) this.air.update(dt, this.time);
    }

    this.post.render(dt);

    if (this.auto) {
      // the raw frame time, so the governor can skip hitches (shader compiles, tab switches)
      const nq = this.governor.sample(rawDt);
      if (nq && nq !== this.quality) {
        this.quality = nq;
        this.applyQuality(false);
      }
    }
  };

  private updateLights(dt: number) {
    // the lantern follows the active hero
    const f = this.activeKey ? this.figures.get(this.activeKey) : null;
    const want = f && f.shown ? 1 : 0;
    // the hero's lantern shrinks a little as the tide rises
    this.lantern.intensity += ((want ? 5.5 * (1 - 0.25 * this.mood.gutter) : 0) - this.lantern.intensity) * Math.min(1, dt * 5);
    if (f) {
      this.lantern.position.copy(f.rig.root.position).add(TMP.set(0.15, 1.25, 0.1));
    }
    // torches/braziers/altars: give pooled lights to the explored anchors nearest the view centre
    this.lightTimer -= dt;
    if (this.lightTimer <= 0 && this.fog) {
      this.lightTimer = 0.3;
      const c = this.controls.target;
      const ranked = this.lightAnchors
        .filter((a) => this.fog.explored(a.tile))
        .map((a) => {
          a.obj.updateWorldMatrix(true, false);
          const wp = a.anchor.position.clone().applyMatrix4(a.obj.matrixWorld);
          return { a, wp, d: wp.distanceToSquared(c) };
        })
        .sort((x, y) => x.d - y.d)
        .slice(0, this.lightPool.length);
      this.lightPool.forEach((l, i) => {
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
    const reduced = this.opts.reducedMotion;
    const tide = this.mood.gutter;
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
        for (const l of this.lightPool) {
          const a = l.userData.anchor as AnchorEntry | null;
          if (a) l.color.set(a.anchor.color);
        }
        this.lantern.color.setHex(this.biome.lantern);
      }
    }
    this.lightPool.forEach((l, i) => {
      const a = l.userData.anchor as AnchorEntry | null;
      let target = 0;
      if (a) {
        // the rising tide makes torches and low braziers sputter and sink
        const gut = tide * (a.gutter ?? 0);
        const fl = reduced ? 0 : a.anchor.flicker * (1 + 2.2 * gut);
        const n = Math.sin(this.time * 11 + i * 3.1) * 0.5 + Math.sin(this.time * 23.7 + i) * 0.3 + Math.sin(this.time * 5.3 + i * 1.7) * 0.2;
        const dip = reduced ? 0 : gut * 0.3 * Math.max(0, Math.sin(this.time * 1.7 + i * 2.3) * Math.sin(this.time * 0.9 + i));
        target = a.anchor.intensity * (a.gain ?? 1) * (1 - 0.3 * gut - dip) * (1 + n * 0.18 * fl);
        if (omenEnv > 0 && this.b.region[a.tile] === om!.room) {
          const stutter = reduced ? 0.45 : Math.sin(this.time * 41 + i * 7) * Math.sin(this.time * 17.3 + i * 3) > 0.05 ? 1 : 0.1;
          target *= 1 - omenEnv * (1 - stutter) * 0.9 - omenEnv * 0.15;
          l.color.set(a.anchor.color).lerp(COLD, omenEnv * 0.75);
        }
      }
      l.intensity += (target - l.intensity) * Math.min(1, dt * (omenEnv > 0 ? 20 : 8));
    });
    if (omenEnv > 0) {
      this.lantern.color.setHex(this.biome.lantern).lerp(COLD, omenEnv * 0.6);
      const stutter = reduced ? 0.6 : Math.sin(this.time * 37) * Math.sin(this.time * 13.1 + 1) > 0.1 ? 1 : 0.25;
      this.lantern.intensity *= 1 - omenEnv * (1 - stutter) * 0.8;
    }
  }

  /** Braziers burn high once kindled and low before; flames sink as the tide rises. */
  private updateFlames(dt: number) {
    const g = this.mood.gutter;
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

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
    this.canvas.removeEventListener('contextmenu', this.onContext);
    this.tweens.forEach((t) => t.done());
    this.tweens = [];
    this.clearLevel();
    this.loot.dispose();
    this.smoke.dispose();
    this.mood.dispose();
    this.fx.dispose();
    this.post.dispose();
    this.controls.dispose();
    this.lightPool.forEach((l) => l.dispose());
    this.key.dispose();
    this.dprQuery?.removeEventListener('change', this.onDpr);
    disposeWorldCaches();
    disposeCharacterCache();
    this.envMap.dispose();
    disposePropCaches();
    disposeDecorMaterials();
    disposeSetpieceCaches();
    disposeFlameMaterials();
    disposeMaterials();
    disposeEnviron();
    this.renderer.dispose();
    // release the context now rather than at GC, but only if the canvas has left the page:
    // a canvas that stays (hot reload) is reused, and a lost context would break the next World
    if (!this.canvas.isConnected) this.renderer.forceContextLoss();
  }
}

// ---------------------------------------------------------------- helpers

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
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

const FOLLOW_D = new THREE.Vector3();
const FRAME_C = new THREE.Vector3();
const FRAME_P = new THREE.Vector3();
const FOLLOW_P = new THREE.Vector3();

function disposeRelic(o: THREE.Object3D) {
  o.traverse((c) => {
    if (c instanceof THREE.Sprite) c.material.dispose();
  });
}

/** The module caches below outlive one World; free them with it. */
function disposeWorldCaches() {
  ice?.dispose();
  ward?.dispose();
  relicGeo?.dispose();
  ice = null;
  ward = null;
  relicGeo = null;
  // glowTex belongs to materials.ts (freed by disposeMaterials); just forget it
  glowTex = null;
}

let ice: THREE.MeshPhysicalMaterial | null = null;
function iceMaterial() {
  ice ??= new THREE.MeshPhysicalMaterial({
    color: 0xbfe6ff,
    roughness: 0.15,
    transmission: 0.6,
    thickness: 0.3,
    transparent: true,
    opacity: 0.55,
    emissive: new THREE.Color(0x3a7bd5),
    emissiveIntensity: 0.4,
    flatShading: true,
  });
  return ice;
}

let ward: THREE.MeshBasicMaterial | null = null;
function wardMaterial() {
  ward ??= new THREE.MeshBasicMaterial({
    color: 0x7fb8ff,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return ward;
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
