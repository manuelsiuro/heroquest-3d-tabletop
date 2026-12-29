// The 3D tabletop for one quest: owns the renderer, camera, lights, board,
// props, figures, overlays and effects. It knows nothing about rules: the
// animator tells it what to show, and it reports picks (tile / figure / door).

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Board } from '../../engine/board';
import { ConsumableId, DX, DY, FolkDef, GameState, KeyColor, MonsterState, PropState, QuestDef, Terrain, TraderState, TrapType } from '../../engine/types';
import { folkHere } from '../../engine/folk';
import { boardOfState, brazierIndex, interactTargets, monsterVisible, questOf, terrainOf } from '../../engine/queries';
import type { BoardWeather } from '../../content/world/weather';
import { companionFigure } from '../../content/sidequests';
import { createFx } from '../fx/fx';
import { createPost, FpsGovernor, pickQuality } from '../post';
import { createCompanionRig, createHeroRig, disposeModelCaches, setModelsReducedMotion } from '../models';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { setDecorQuality } from '../models/decor';
import { disposeMaterials, setAnisotropy } from '../materials';
import { HazardLayer } from './hazards';
import type { FxSystem, Quality, RigAnim, SceneHost } from '../types';
import { buildBoardMeshes, BoardMeshes } from './board';
import { tileToWorld } from './tiles';
import { AirMotes, TideAsh } from './air';
import { EXPOSURE, TideMood } from './mood';
import { TerrainScene } from './terrain';
import { disposeEnviron, setEnvironAnisotropy } from './environ';
import { atHour, BIOME_DEFS, BiomeDef, BUILDINGS, stageLight, underWeather } from '../biomes';
import { FogOfWar } from './fog';
import { disposeVeil } from './veil';
import { OpenSky } from './sky';
import { openGround } from './outside';
import { setPieceOf, settingOf } from './setPieces';
import { BEYOND } from './landForms';
import type { TintId } from '../fx/tints';
import { FindModels } from './findModels';
import type { FindId } from '../../content/finds/finds';
import type { TrophyId } from '../../content/trophies';
import { LootLayer } from './loot';
import { SmokeLayer } from './smoke';
import { PieceLayer } from './pieces';
import { KeyMarks } from './keys';
import { OmenMarks } from './omenMarks';
import type { OmenSign } from './omenSigns';
import { PlanMarks } from './planMarks';
import type { FoePlan } from '../../engine/ai';
import { isDelve } from '../../content/delve/spec';
import { LightRig } from './lights';
import { CameraRig, type CameraView } from './camera';
import { disposeFigureCaches, FigureLayer, type FigureKey } from './figures';
import { disposeFurnishCaches, facingIntoRegion, facingIntoRoom, Furnishings } from './furnish';
import { Floaters, TileOverlay, type FloatStyle, type Highlights } from './overlay';
import { DiceTray, type DiceViewport } from '../dice3d';
import { hashStr } from '../../lib/math';
import { Tasks } from '../tasks';
import { isBig } from './chunks';
import { behindTarget } from './cutaway';
import { SceneStream } from './stream';
import { BATCHED_LAYER, PropBatcher, SHADOW_LAYER } from './batch';
import { ChunkedBoard } from './boardChunks';

export type { FigureKey } from './figures';

export interface PickResult {
  tile: number | null;
  figure: FigureKey | null;
  door: string | null;
}

export type { Highlights } from './overlay';
export type { CameraView } from './camera';

export interface WorldOptions {
  quality: Quality | 'auto';
  reducedMotion: boolean;
  shake: boolean;
  colorblind?: boolean;
  /** The weather over an open-air board (content/world/weather.ts `weatherOver`). */
  weather?: BoardWeather;
  onPick(p: PickResult, kind: 'hover' | 'click'): void;
  onQuality?(q: Quality): void;
  onContextLost?(lost: boolean): void;
}

export type { FloatStyle } from './overlay';

/** How far down an upright screen the point looked at sits, below its middle (a share of its height). */
const UPRIGHT_DROP = 0.055;
const TMP = new THREE.Vector3();
const CUT_AT = new THREE.Vector3();
/** Where the key light stands from the point it lights (the board's centre, or on a big board the view's target). */
const KEY_OFFSET = new THREE.Vector3(-6, 14, 8);
/** The most a big board's shadow box reaches from the view's target, in tiles (it fits the view, see followView). */
const SHADOW_HALF = 22;
/** The screen's corners in normalised device coordinates (the shadow box fits their rays). */
const CORNERS: Array<[number, number]> = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];
/** The side of the window a big board's air drifts in, in tiles. */
const AIR_WINDOW = 36;
/** A big board builds the chunks this far (tiles) past what the view shows, and frees them past that and KEEP_TILES more. */
const LOAD_MARGIN = 6;
const KEEP_TILES = 16;
/** Milliseconds a frame may spend building chunks (one chunk at least, when one is wanted). */
const CHUNK_BUDGET = 6;
const RAY = new THREE.Raycaster();
// a big board's props draw as batches; their own meshes (still what a pick hits) sit on this layer
RAY.layers.enable(BATCHED_LAYER);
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
  private air: AirMotes | null = null;
  private raining = false;
  private level = new THREE.Group();
  /** Heroes, monsters and the companion. */
  private figs: FigureLayer;
  /** The quest's traders (they never move). */
  private traders: TraderState[] = [];
  /** The vale's people who stand here (nor do they). */
  private folk: FolkDef[] = [];
  /** How far past the middle of the view the walls give way, for the acting hero. */
  private cutBack = 0;
  /** Barrels, chandeliers, levers, statues, bridges, bone piles and ritual circles. */
  private pieces: PieceLayer | null = null;
  /** Keys lying on the floor. */
  private keyMarks: KeyMarks | null = null;
  /** Furniture, doors, chests, altars, shrines, torches, decor, traps, relics, light shafts (built per quest). */
  private furnish: Furnishings | null = null;
  private terrain: TerrainScene | null = null;
  /** Cracks, falling masonry, the collapse's dust and exit beacon (0.9). */
  private hazards: HazardLayer | null = null;
  /** The open sky of a churchyard at night, or of the vale. */
  private sky: OpenSky | null = null;
  private mood: TideMood;
  private ash: TideAsh | null = null;
  /** Tiles of braziers and shrines the active hero can use now (a soft ring). */
  private usable: number[] = [];
  /** The light pool, the lantern, braziers and flames. */
  private lights = new LightRig(this.scene, this.biome);
  private key = new THREE.DirectionalLight(0xffd8b0, 0.55);
  private hemi = new THREE.HemisphereLight(0x8a7560, 0x120e14, 0.5);
  /** Tile highlights (built per quest). */
  private overlay: TileOverlay | null = null;
  /** The tiles marked as within reach (see pick). */
  private reach = new Set<number>();
  /** Shared-context 3D dice tray overlay (rendered right after post-processing). */
  private diceTray: DiceTray | null = null;
  private diceAnchor: (() => DOMRect | null) | null = null;
  private tasks = new Tasks();
  private realTasks = new Tasks();
  private canvasRect: DOMRect | null = null;
  private hoverPos: { x: number; y: number } | null = null;
  private hoverRaf = 0;
  private contextLost = false;
  private floaters = new Floaters(this.scene);
  private plans = new PlanMarks((id) => this.figs.get(`monster:${id}`));
  private omens = new OmenMarks((id) => this.figs.get(`monster:${id}`), (i) => this.world(i % this.b.w, Math.floor(i / this.b.w)));
  private raf = 0;
  private last = 0;
  private time = 0;
  private resizeObs: ResizeObserver;
  private down: { x: number; y: number } | null = null;
  private ownedGeo: THREE.BufferGeometry[] = [];
  private ownedMat: THREE.Material[] = [];
  private disposed = false;
  private envMap: THREE.Texture;
  /** Coin heaps and belt items on the floor. */
  private loot: LootLayer;
  /** The finds held up and thrown. */
  private finds = new FindModels();
  private smoke: SmokeLayer;
  /** Follow, view presets, shake and the time effects of a big hit. */
  private cam: CameraRig;
  /** What the board layers (terrain, pieces, hazards) may ask of the World. */
  private host: SceneHost;
  /** A big board: the key light, its shadow box and the air follow the view (see followView). */
  private bigShadow = false;
  /** A big board: only what stands near the view stays in the scene graph (null on a small board). */
  private stream: SceneStream | null = null;
  /** A big board: props drawn as instances of their shared parts (null on a small board). */
  private batcher: PropBatcher | null = null;
  /** A big board's chunks, built near the view (see boardChunks.ts). */
  private chunked: ChunkedBoard | null = null;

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
    this.cam = new CameraRig(this.camera, this.controls, this.opts, (dur, fn) => this.realTween(dur, fn));

    this.scene.add(this.hemi, this.key, this.key.target, this.lights.lantern, this.level);
    this.key.position.copy(KEY_OFFSET);
    this.key.castShadow = true;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.02;
    this.mood = new TideMood(this.scene, this.camera, this.hemi, this.key, this.renderer);

    this.fx = createFx(this.scene, this.quality);
    this.fx.setReducedMotion(this.opts.reducedMotion);
    this.host = this.makeHost();
    this.figs = new FigureLayer(this.level, {
      fx: this.fx,
      world: (x, y) => this.world(x, y),
      facing: (x, y) => facingIntoRoom(this.b, x, y),
      tween: (dur, fn) => this.tween(dur, fn),
      shake: (n) => this.shake(n),
      reduced: () => this.opts.reducedMotion,
      focus: (x, y) => this.focus(x, y),
      keepInView: (p) => this.cam.keepInView(p),
      addLight: (anchor, tile, obj) => this.lights.add(anchor, tile, obj),
      moved: (root, to) => this.stream?.moved(root, to),
    });
    const toWorld = (x: number, y: number) => this.world(x, y);
    this.loot = new LootLayer(toWorld, (kind, at) => this.fx.burst(kind, at));
    this.smoke = new SmokeLayer(toWorld);
    this.smoke.setQuality(this.quality);
    this.smoke.setReducedMotion(this.opts.reducedMotion);
    this.scene.add(this.loot.root, this.smoke.root, this.finds.root);
    this.post = createPost(this.renderer, this.scene, this.camera, this.quality);
    this.applyQuality();

    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerleave', this.onLeave);
    canvas.addEventListener('contextmenu', this.onContext);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(canvas.parentElement ?? canvas);
    this.watchDpr();
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  // ---------------------------------------------------------------- level

  load(s: GameState, visible: ArrayLike<number>) {
    this.clearLevel();
    this.q = questOf(s);
    this.b = boardOfState(s);
    const b = this.b;
    this.figs.rigQuality = this.quality;
    this.loot.setBoard(b.w, this.quality, this.opts.reducedMotion);
    // the quest's setting: its stone, its light, its air (the mood owns the fog, sky and key light), at its hour
    const biome = underWeather(atHour(settingOf(this.q), s.hour), this.opts.weather);
    this.biome = biome;
    this.lights.setBiome(biome, biome.lamp);
    this.figs.stage = stageLight(biome);
    this.fog = new FogOfWar(b, biome);
    const veil = this.fog.veil();
    this.level.add(veil);
    this.scene.userData.fogLookup = this.fog.lookup;
    this.fog.set(visible, s.explored, true);
    // the floor draws first so pits and the stairwell can cut real holes into it (boardFloor.ts sets the order)
    const seed = s.questId.length * 31 + b.w * 7;
    // a delve floor's pillars stand as carved columns (a written quest's board stays as it was)
    const columns = isDelve(this.q.id);
    const buildings = BUILDINGS[this.q.id] ?? '';
    this.chunked = isBig(b) ? new ChunkedBoard(b, this.fog, this.quality, seed, biome, buildings, columns) : null;
    this.boardMeshes =
      this.chunked ??
      buildBoardMeshes({ b, fog: this.fog, quality: this.quality, seed, biome, buildings, columns, piece: setPieceOf(this.q.id), open: biome.open ? openGround(this.q, biome.glow) : undefined });
    this.level.add(this.boardMeshes.group);
    this.boardMeshes.setExplored((i) => this.reveal || this.fog.explored(i));
    this.addAir();
    this.mood.setBase(biome, this.ash);
    this.mood.set(s.dread, true);
    setDecorQuality(this.quality);
    setModelsReducedMotion(this.opts.reducedMotion);
    this.terrain = new TerrainScene(b, this.fog, this.quality, biome, this.host, s.terrain);
    this.level.add(this.terrain.root);
    this.terrain.setVents(s.vents);
    this.pieces = new PieceLayer(b, this.quality, this.host, (i) => ['chasm', 'bridge'].includes(terrainOf(s, i) ?? ''));
    this.level.add(this.pieces.root);
    this.keyMarks = new KeyMarks(b, this.quality, this.host.explored);
    this.level.add(this.keyMarks.root);
    this.hazards = new HazardLayer(
      this.host,
      this.quality,
      new THREE.Vector2(b.w / 2, b.h / 2),
      this.q.exit ? this.world(this.q.exit[0], this.q.exit[1]) : null,
    );
    this.level.add(this.hazards.root);
    this.hazards.setCracks(s.cracks);
    this.hazards.setMasonry(s.masonry);
    this.hazards.setCollapse(Boolean(s.collapse));
    // the open sky over a churchyard; pale shafts of light into a ruined hall
    const sky = biome.night ? new OpenSky(biome.night.zenith, biome.night.horizon, biome.night.moon) : biome.open ? new OpenSky(biome.sky, biome.fog, biome.key, biome.lamp < 1, biome.open) : null;
    this.sky = sky;
    if (sky) this.scene.add(sky.mesh);
    this.furnish = new Furnishings({ b, q: this.q, level: this.level, fog: this.fog, quality: this.quality, biome, lights: this.lights, boardMeshes: this.boardMeshes, lazy: Boolean(this.chunked) });
    // (in the open, only the sun throws them)
    if (biome.shafts && (!biome.open || (biome.lamp === 0 && (this.opts.weather ?? 'clear') === 'clear'))) this.furnish.addShafts(biome.shafts);

    if (biome.open) {
      // past its land, more of the same (round a dungeon, the veil)
      // (deeper down where the land goes under water: that has a floor of its own, and reaches as far)
      const under = biome.open.land.water || biome.open.land.form === 'sunk' ? 1.4 : 0;
      this.addGround(2 * BEYOND - 1, -0.3 - under, 0x080708);
      this.addGround(120, -0.32 - under, biome.open.land.low);
    }

    // shadow camera covers the board; a big board's follows the view instead (see followView)
    this.bigShadow = isBig(b);
    this.stream = this.bigShadow ? new SceneStream(this.level) : null;
    this.setShadowBox(this.bigShadow ? SHADOW_HALF : Math.max(b.w, b.h) * 0.62);

    this.overlay = new TileOverlay(b);
    this.overlay.setColorblind(Boolean(this.opts.colorblind));
    this.scene.add(this.overlay.mesh);
    this.furnish.build(s);
    if (this.chunked) this.startChunks(this.chunked, s);
    if (this.bigShadow) this.startBatches();
    this.addFigures(s, visible);
    this.sync(s, visible);

    this.frameParty(s, visible);
    this.renderer.compile(this.scene, this.camera);
  }

  /** Motes, rain or snow in the air, and the Ash Tide's ash, shown as the tide rises. */
  private addAir() {
    const b = this.b;
    const biome = this.biome;
    // a big board's air fills a window that follows the view (see followView), not the whole board
    const [aw, ah] = isBig(b) ? [AIR_WINDOW, AIR_WINDOW] : [b.w, b.h];
    this.raining = biome.air === 'rain' || biome.air === 'drizzle';
    const motes = this.quality === 'low' ? 0 : Math.round(aw * ah * (this.quality === 'high' ? 0.7 : 0.35));
    if (motes) {
      this.air = new AirMotes(biome.air, biome.airColor, aw, ah, motes, b.w * 13 + b.h, this.fog);
      this.level.add(this.air.points);
      this.showAir();
      this.ash = new TideAsh(aw, ah, Math.round(motes * 1.1), b.w * 7 + b.h * 5, this.fog);
      this.level.add(this.ash.points);
    }
  }

  /** A sheet of ground under the board, `extra` tiles wider than it. */
  private addGround(extra: number, y: number, color: THREE.ColorRepresentation) {
    const geo = new THREE.PlaneGeometry(this.b.w + extra, this.b.h + extra).rotateX(-Math.PI / 2);
    const mat = this.fog.apply(new THREE.MeshStandardMaterial({ color, roughness: 1 }));
    this.ownedGeo.push(geo);
    this.ownedMat.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    this.level.add(m);
  }

  /** The key light's shadows reach `half` tiles each way. */
  private setShadowBox(half: number) {
    const sc = this.key.shadow.camera;
    sc.left = sc.bottom = -half;
    sc.right = sc.top = half;
    sc.near = 1;
    sc.far = 60;
    sc.updateProjectionMatrix();
  }

  /** A big board: chunks bring and take what stands on them; those round the party are built now, the rest as the view reaches them. */
  private startChunks(chunked: ChunkedBoard, s: GameState) {
    // a chunk brings its furniture, torches and decor, and takes them when it is freed
    chunked.hooks = {
      built: (ci, area, m) => {
        for (const root of this.furnish?.buildChunk(ci, area, m.torchSpots, this.synced?.s ?? s) ?? []) dropSmallCasters(root);
      },
      dropped: (ci) => this.furnish?.dropChunk(ci, (root) => this.batcher?.forget(root)),
    };
    const h = s.heroes.find((hh) => hh.alive) ?? s.heroes[0];
    for (const ci of chunked.want(h.x, h.y, 20, KEEP_TILES)) chunked.build(ci);
  }

  /** A big board: its props are drawn as batches, and small parts cast no shadow. */
  private startBatches() {
    dropSmallCasters(this.level);
    const batcher = (this.batcher = new PropBatcher(this.level, this.stream?.parked));
    this.level.add(batcher.root);
    batcher.scan();
    // after three.js has updated the world matrices, before anything is drawn (once a frame)
    // the first pass of a frame draws with the view's camera (shadow maps do not call this)
    this.scene.onBeforeRender = (_r, _s, cam) => batcher.update(cam);
    // its shadow-only copies: the key light's shadow camera draws that layer too
    this.key.shadow.camera.layers.enable(SHADOW_LAYER);
  }

  /** Everybody on the board: heroes, monsters, the companion, traders and the vale's people. */
  private addFigures(s: GameState, visible: ArrayLike<number>) {
    const b = this.b;
    for (const h of s.heroes) {
      const rig = createHeroRig(h.cls, { seed: hashStr(h.id), quality: this.figs.rigQuality, reducedMotion: this.opts.reducedMotion });
      this.figs.add(`hero:${h.id}`, rig, h.x, h.y, (h.alive || h.downed !== undefined) && !h.escaped);
    }
    for (const m of s.monsters) this.figs.addMonster(m, this.sees(s, visible, m));
    if (s.companion) {
      const c = s.companion;
      // a delve floor's companion is a rescue's captive, a figure of its own (the written quest's cartographer is the companion)
      const rig = createCompanionRig({ seed: 77, quality: this.figs.rigQuality, reducedMotion: this.opts.reducedMotion }, companionFigure(this.q));
      this.figs.add('companion', rig, c.x, c.y, !c.escaped && Boolean(visible[c.y * b.w + c.x]));
    }
    this.traders = s.traders;
    for (const t of s.traders) this.figs.addTrader(t, t.y * b.w + t.x, facingIntoRegion(b, t.x, t.y));
    this.folk = folkHere(this.q, s.facts);
    for (const f of this.folk) this.figs.addFolk(f.id, f.x, f.y, facingIntoRegion(b, f.x, f.y));
  }

  /** Frames the party (no shake, lean or slow motion left over from the last quest). */
  private frameParty(s: GameState, visible: ArrayLike<number>) {
    const b = this.b;
    const start = s.heroes.find((h) => h.alive) ?? s.heroes[0];
    const at = tileToWorld(b, start.x, start.y);
    const seen = new THREE.Box3().setFromPoints([at]);
    const REACH = 6;
    for (let y = Math.max(0, start.y - REACH); y <= Math.min(b.h - 1, start.y + REACH); y++)
      for (let x = Math.max(0, start.x - REACH); x <= Math.min(b.w - 1, start.x + REACH); x++) if (visible[y * b.w + x] && b.region[y * b.w + x] >= 0) seen.expandByPoint(this.world(x, y));
    this.cam.reset(b, at, seen);
  }

  private clearLevel() {
    if (this.chunked) this.chunked.hooks = null;
    this.chunked = null;
    this.stream?.clear();
    this.stream = null;
    this.batcher?.dispose();
    this.batcher = null;
    this.key.shadow.camera.layers.disable(SHADOW_LAYER);
    // a big board's key light followed the view (see followView): back where a small board's stands
    this.key.position.copy(KEY_OFFSET);
    this.key.target.position.set(0, 0, 0);
    this.key.target.updateMatrixWorld();
    this.scene.onBeforeRender = () => {};
    this.overlay?.dispose();
    this.overlay = null;
    this.figs.clear();
    this.traders = [];
    this.folk = [];
    this.pieces?.dispose();
    this.pieces = null;
    this.keyMarks?.dispose();
    this.keyMarks = null;
    this.furnish?.dispose();
    this.furnish = null;
    this.lights.clear();
    this.usable = [];
    this.terrain?.dispose();
    this.terrain = null;
    this.hazards?.dispose();
    this.hazards = null;
    this.sky?.dispose();
    this.sky = null;
    this.ash?.dispose();
    this.ash = null;
    this.mood.setAsh(null);
    this.boardMeshes?.dispose();
    this.air?.dispose();
    this.air = null;
    this.fog?.dispose();
    this.ownedGeo.forEach((g) => g.dispose());
    this.ownedMat.forEach((m) => m.dispose());
    this.ownedGeo = [];
    this.ownedMat = [];
    this.level.clear();
    this.floaters.clear();
    this.plans.set([]);
    this.omens.set([]);
    this.loot.clear();
    this.finds.clear();
    this.smoke.clear();
  }

  private applyGates() {
    this.furnish?.applyGates();
    this.loot.gate((i) => this.fog.explored(i));
    this.pieces?.gate();
    this.keyMarks?.gate();
    // a trader stays where they stand: once seen, they show like the furniture
    for (const t of this.traders) this.figs.setShown(`trader:${t.id}`, this.fog.explored(t.y * this.b.w + t.x));
    for (const f of this.folk) this.figs.setShown(`folk:${f.id}`, this.fog.explored(f.y * this.b.w + f.x));
  }

  private world(x: number, y: number) {
    return tileToWorld(this.b, x, y);
  }

  // ---------------------------------------------------------------- figures

  addMonster(m: MonsterState, shown: boolean) {
    this.figs.addMonster(m, shown);
  }
  /** An elite acts: its aura flares and a ring of its colour runs out at its feet. */
  eliteFlare(key: FigureKey) {
    this.figs.eliteFlare(key);
  }
  isElite(key: FigureKey) {
    return this.figs.isElite(key);
  }
  has(key: FigureKey) {
    return this.figs.has(key);
  }
  tileOf(key: FigureKey): [number, number] | null {
    return this.figs.tileOf(key);
  }
  /** Chest-height world point of a figure (or a tile). */
  chest(keyOrTile: FigureKey | [number, number]): THREE.Vector3 {
    return this.figs.chest(keyOrTile);
  }
  head(key: FigureKey): THREE.Vector3 {
    return this.figs.head(key);
  }
  setShown(key: FigureKey, shown: boolean) {
    this.figs.setShown(key, shown);
  }
  setDown(key: FigureKey, down: boolean) {
    this.figs.setDown(key, down);
  }
  sit(key: FigureKey): number {
    return this.figs.sit(key);
  }
  face(key: FigureKey, x: number, y: number) {
    this.figs.face(key, x, y);
  }
  /** Walks one tile (with turn and bob). */
  stepTo(key: FigureKey, x: number, y: number, dur: number) {
    return this.figs.stepTo(key, x, y, dur);
  }
  stopMoving(key: FigureKey) {
    this.figs.stopMoving(key);
  }
  /** Sliding push (gale) without a walk cycle. */
  slide(key: FigureKey, x: number, y: number, dur: number) {
    return this.figs.slide(key, x, y, dur);
  }
  anim(key: FigureKey, a: RigAnim): number {
    return this.figs.anim(key, a);
  }
  /** When the blow of that animation lands, as a share of its length. */
  beat(key: FigureKey, a: RigAnim): number {
    return this.figs.beat(key, a);
  }
  /** A blow's push on a figure, away from who struck (`aside`: a step out of the way). */
  knock(key: FigureKey, from: FigureKey, dist: number, aside = false) {
    this.figs.knock(key, from, dist, aside);
  }
  /** Removes a figure after its death animation finished. */
  remove(key: FigureKey) {
    this.figs.remove(key);
  }
  /** Sinks a figure into the stairs. */
  descend(key: FigureKey) {
    return this.figs.descend(key);
  }
  appear(key: FigureKey) {
    return this.figs.appear(key);
  }
  setFrozen(key: FigureKey, on: boolean) {
    this.figs.setFrozen(key, on);
  }
  setWard(key: FigureKey, on: boolean) {
    this.figs.setWard(key, on);
  }
  setGuard(key: FigureKey, on: boolean) {
    this.figs.setGuard(key, on);
  }
  setWebbed(key: FigureKey, on: boolean) {
    this.figs.setWebbed(key, on);
  }
  /** Glides the camera to a figure if it is far from the view's centre. */
  keepInView(key: FigureKey) {
    const f = this.figs.get(key);
    if (f) this.cam.keepInView(f.rig.root.position);
  }
  setActive(key: FigureKey | null, focus = true) {
    this.figs.setActive(key, focus);
  }
  setTargets(keys: FigureKey[]) {
    this.figs.setTargets(keys);
  }
  /** The ground fell under a hero, who scrambles to (x, y): a stumbling hop and dust. */
  tumble(key: FigureKey, x: number, y: number) {
    return this.figs.tumble(key, x, y);
  }
  /** A monster pushed into a chasm drops out of sight (the death that follows plays no second animation). */
  fall(key: FigureKey) {
    return this.figs.fall(key);
  }
  /** A monster drops from above into a room (an ambush): a fall, a thud, dust. */
  dropIn(key: FigureKey) {
    return this.figs.dropIn(key);
  }
  /** A figure stands up out of the floor (a skeleton the ritual summoned, or one risen from its bones). */
  riseFromGround(key: FigureKey, depth = 0.9) {
    return this.figs.riseFromGround(key, depth);
  }
  /** A red mist drawn out of `from` into the vampire `to`. Returns its length. */
  drain(from: FigureKey, to: FigureKey): number {
    return this.figs.drain(from, to);
  }

  // ---------------------------------------------------------------- state sync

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

  /** Makes doors, chests, traps, altars, relics and figure visibility match the state. */
  sync(s: GameState, seen: ArrayLike<number>) {
    const b = this.b;
    this.synced = { s, visible: seen };
    const visible = this.reveal ? this.everything() : seen;
    this.fog.set(visible, this.reveal ? visible : s.explored);
    this.boardMeshes?.setExplored((i) => this.reveal || this.fog.explored(i));
    this.terrain?.setAll(s.terrain);
    this.terrain?.refresh();
    this.terrain?.setVents(s.vents);
    this.hazards?.setCracks(s.cracks);
    this.hazards?.setMasonry(s.masonry);
    this.hazards?.setCollapse(Boolean(s.collapse));
    this.mood.set(s.dread);
    this.setKindled(s.kindled);
    // loot first, so the gates below see the heaps
    this.loot.sync(s.loot);
    for (const h of s.heroes) this.finds.want(h.finds.pack.map((p) => p.id));
    this.smoke.sync(s.smoke, true);
    this.applyGates();
    this.pieces?.sync(s);
    this.keyMarks?.sync(s);
    this.furnish?.sync(s);
    const c = s.companion;
    this.figs.sync(s, (m) => this.sees(s, visible, m), Boolean(c && (visible[c.y * b.w + c.x] || c.freed)));
    // braziers and shrines the active hero can use: a soft ring under them
    this.usable = [];
    const h = s.phase === 'heroes' ? s.heroes.find((hh) => hh.id === s.active) : undefined;
    if (h) for (const t of interactTargets(s, h)) if (t.kind === 'brazier' || t.kind === 'shrine') this.usable.push(t.tiles[0]);
  }

  /** Whether a monster shows: seen by the party (one on a dark tile only from next to it), or the developer's reveal. */
  private sees(s: GameState, visible: ArrayLike<number>, m: MonsterState) {
    if (!m.alive) return false;
    return this.reveal || monsterVisible(s, visible as Uint8Array, m);
  }

  setFog(visible: ArrayLike<number>, explored: ArrayLike<number>) {
    if (this.reveal) visible = explored = this.everything();
    this.fog.set(visible, explored);
    this.boardMeshes?.setExplored((i) => this.reveal || this.fog.explored(i));
    this.applyGates();
    this.terrain?.refresh();
  }

  openDoor(id: string) {
    this.furnish?.doors.get(id)?.setOpen(true);
  }
  openChest(id: string) {
    this.furnish?.chests.get(id)?.setOpen(true);
  }
  sealAltar(id: string) {
    this.furnish?.altars.get(id)?.setSealed(true);
  }
  revealTrap(id: string, type: TrapType, x: number, y: number) {
    this.furnish?.revealTrap(id, type, x, y);
  }
  removeTrap(id: string) {
    this.furnish?.removeTrap(id);
  }

  // ---------------------------------------------------------------- terrain, the Ash Tide, braziers, shrines

  private makeHost(): SceneHost {
    return {
      fx: this.fx,
      at: (i) => this.world(i % this.b.w, Math.floor(i / this.b.w)),
      explored: (i) => this.reveal || this.fog.explored(i),
      fog: (m) => this.fog.apply(m),
      shake: (n) => this.shake(n),
      reduced: () => this.opts.reducedMotion,
      facing: (x, y) => facingIntoRoom(this.b, x, y),
      addLight: (anchor, tile, obj) => this.lights.add(anchor, tile, obj),
      removeLight: (anchor) => this.lights.remove(anchor),
      hideFloor: (tiles) => this.boardMeshes?.setFloorHidden(tiles),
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
    this.lights.setKindled(ids);
  }

  /** A hero kindles a brazier: a flare rises and it burns high from now on. Returns the flare's length. */
  kindle(id: string): number {
    const at = this.lights.kindle(id);
    if (!at) return 0;
    this.fx.burst('flare', at);
    return 1.1;
  }

  /** Where a brazier's flame burns (for facing and effects). */
  brazierTile(id: string): [number, number] | null {
    const i = this.synced ? brazierIndex(this.synced.s, id) : -1;
    const f = i >= 0 ? this.q.furniture[i] : undefined;
    return f ? [f.x, f.y] : null;
  }

  /** A shrine rises out of the floor with dust. */
  async raiseShrine(p: Pick<PropState, 'id' | 'x' | 'y' | 'sealed'>) {
    if (!this.furnish) return;
    const fresh = !this.furnish.shrines.has(p.id);
    const sp = this.furnish.shrine(p);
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
    const sp = this.furnish?.shrines.get(id);
    if (!sp || sp.used) return 0;
    void sp.pray();
    return this.opts.reducedMotion ? 1 : 1.6;
  }

  /** A room's ill omen: every light in it flickers cold for a moment. */
  omenRoom(room: number) {
    this.lights.setOmen(room, this.opts.reducedMotion ? 1.2 : 1.6);
  }

  // ---------------------------------------------------------------- room pieces, bones, rituals (0.8)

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

  /** A tool of the room is worked: it moves, or is gone. */
  workTool(id: string) {
    this.pieces?.workTool(id);
  }

  pullLever(id: string, on: boolean): Promise<void> {
    return this.pieces?.pullLever(id, on) ?? Promise.resolve();
  }

  /** A portcullis rises (resolves when up) or drops (resolves after the slam). */
  async setGate(doorId: string, open: boolean) {
    const g = this.furnish?.gates.get(doorId);
    if (!g) return;
    if (open) await g.raise();
    else {
      await g.lower();
      this.shake(0.12);
    }
  }

  // ---------------------------------------------------------------- the Deep Vaults' doors and keys

  /** A key is picked up at (x, y): it rises and fades. */
  takeKey(key: KeyColor, x: number, y: number): Promise<void> {
    return this.keyMarks?.take(key, x, y) ?? Promise.resolve();
  }
  /** A key falls to (x, y). */
  dropKey(key: KeyColor, x: number, y: number): Promise<void> {
    return this.keyMarks?.fall(key, x, y) ?? Promise.resolve();
  }
  /** A locked door's padlock drops away. */
  unlockDoor(id: string): Promise<void> {
    return this.furnish?.worked.get(id)?.unlock?.() ?? Promise.resolve();
  }
  /** A blow on a door: it shudders. */
  bashDoor(id: string): Promise<void> {
    return this.furnish?.worked.get(id)?.bash?.() ?? Promise.resolve();
  }
  /** A door gives way and crashes down. */
  async smashDoor(id: string) {
    await this.furnish?.worked.get(id)?.smash?.();
    this.shake(0.1);
  }
  /** A rune seal's slab sinks into the floor. */
  async unsealDoor(id: string) {
    const w = this.furnish?.worked.get(id);
    // a hidden passage (a secret door) sinks as a secret door does
    if (w?.unseal) await w.unseal();
    else this.openDoor(id);
  }
  /** A rune stone or a sconce is worked. */
  workSwitch(id: string): Promise<void> {
    return this.pieces?.workSwitch(id) ?? Promise.resolve();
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
    const f = this.figs.get(key);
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

  /**
   * A lurking ghoul bursts out of the sarcophagus next to its tile: the lid shudders, grave dust
   * and chips fly, and the ghoul leaps out onto its tile.
   */
  async burstOut(key: FigureKey) {
    const f = this.figs.get(key);
    if (!f) return;
    const b = this.b;
    let lid: THREE.Object3D | null = null;
    for (let d = 0; d < 4 && !lid; d++) {
      const nx: number = f.x + DX[d];
      const ny: number = f.y + DY[d];
      if (nx < 0 || ny < 0 || nx >= b.w || ny >= b.h) continue;
      const fi: number = b.furnitureAt[ny * b.w + nx];
      if (fi >= 0 && this.q.furniture[fi]?.type === 'sarcophagus') lid = this.furnish?.furniture.get(fi)?.root ?? null;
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
    const f = this.figs.get(key);
    if (!f) return;
    this.pieces?.ritualBegin(id, f.x, f.y);
    this.figs.setChant(key, true);
  }

  ritualProgress(id: string, p: number) {
    this.pieces?.ritualProgress(id, p);
  }

  /** The ritual completes: the circle blazes; resolves at the flare. */
  async ritualDone(key: FigureKey, id: string) {
    this.figs.setChant(key, false);
    this.figs.get(key)?.rig.pulse?.('#ff3a1a', 1.2);
    await this.pieces?.ritualDone(id);
  }

  ritualBroken(key: FigureKey, id: string): Promise<void> {
    this.figs.setChant(key, false);
    return this.pieces?.ritualBroken(id) ?? Promise.resolve();
  }

  // ---------------------------------------------------------------- overlays

  setHighlights(h: Highlights) {
    this.reach = new Set(h.reach);
    this.overlay?.set({ ...h, reach: this.reach }, this.usable);
  }

  /** What the foes in sight mean to do, over their heads (none: an empty list). */
  setPlans(plans: readonly FoePlan[]) {
    if (!this.plans.root.parent) this.scene.add(this.plans.root);
    this.plans.set(plans);
  }

  /** The moves the bosses announce, and which of them shake holds off (none: an empty list). */
  setOmens(signs: readonly OmenSign[]) {
    if (!this.omens.root.parent) this.scene.add(this.omens.root);
    this.omens.set(signs);
  }

  /** A boss's announced move fell or broke. */
  dropOmen(id: string) {
    this.omens.drop(id);
  }

  /** Just over a figure's head, in the canvas's CSS pixels (null: not in view). */
  screenOf(key: FigureKey): { x: number; y: number } | null {
    const f = this.figs.get(key);
    if (!f || !this.alive) return null;
    const { clientWidth, clientHeight } = this.renderer.domElement;
    return this.cam.screenOf(TMP.copy(f.rig.root.position).setY(f.rig.root.position.y + f.rig.height + 0.12), clientWidth, clientHeight);
  }

  /** Where a figure's words go, in the canvas's CSS pixels: `y` over its head and over any sign it bears, `under` at its feet; null when out of view. */
  speechOf(key: FigureKey): { x: number; y: number; under: number } | null {
    const head = this.screenOf(key);
    if (!head) return null;
    const { clientWidth, clientHeight } = this.renderer.domElement;
    const { root, height } = this.figs.get(key)!.rig;
    const under = this.cam.directionOf(root.position, clientWidth, clientHeight).y;
    const sign = this.omens.heightOver(key.slice(key.indexOf(':') + 1));
    if (!sign) return { ...head, under };
    const foot = TMP.copy(root.position).setY(root.position.y + height + 0.12);
    return { x: head.x, y: this.cam.directionOf(this.cam.raise(foot, sign), clientWidth, clientHeight).y, under };
  }

  /** A tile's middle in the canvas's CSS pixels, outside it when out of view. */
  tileOnScreen(x: number, y: number): { x: number; y: number } | null {
    if (!this.alive) return null;
    const { clientWidth, clientHeight } = this.renderer.domElement;
    return this.cam.directionOf(this.world(x, y), clientWidth, clientHeight);
  }

  // ---------------------------------------------------------------- floating text

  floatText(at: THREE.Vector3, text: string, color: string, big = false, style: FloatStyle = {}) {
    this.floaters.add(at, text, color, big, style);
  }

  shake(amount: number) {
    this.cam.shake(amount);
  }

  // ---------------------------------------------------------------- time

  /** A killing blow's beat: slow motion and a lean towards `at` (see CameraRig.slowMo). */
  slowMo(at: THREE.Vector3, dur = 0.5, low = 0.35) {
    this.cam.slowMo(at, dur, low);
  }

  /** A short freeze of every animation (hit-stop), in real seconds. */
  hitStop(sec: number) {
    this.cam.hitStop(sec);
  }

  // ---------------------------------------------------------------- loot, belt items, smoke

  /** A slain foe's drop flies out of `from` and lands as (or onto) the heap at (x, y). Returns its length. */
  dropLoot(id: string, x: number, y: number, gold: number, items: ConsumableId[], from: THREE.Vector3, finds: readonly FindId[] = [], trophies: readonly TrophyId[] = []): number {
    return this.loot.spill(id, x, y, gold, items, from, finds, trophies);
  }

  /** A hero gathers a heap: its coins stream into them. Returns the time until the last coin arrives. */
  gatherLoot(id: string, hero: FigureKey, quick: boolean): number {
    return this.loot.gather(id, this.chest(hero), quick);
  }

  /** A belt item thrown in a spinning arc. Returns the flight time. */
  throwItem(item: ConsumableId, from: THREE.Vector3, to: THREE.Vector3, arc?: number): number {
    return this.loot.throwItem(item, from, to, arc);
  }

  /** The point a figure holds something up at, in front of it, and the way it faces. */
  private hand(key: FigureKey): { at: THREE.Vector3; yaw: number } | null {
    const f = this.figs.get(key);
    if (!f) return null;
    const yaw = f.rig.root.rotation.y;
    return { yaw, at: f.rig.root.position.clone().add(TMP.set(Math.sin(yaw) * 0.42, Math.max(0.5, f.rig.height * 0.62), Math.cos(yaw) * 0.42)) };
  }

  /** An ember scroll held up in front of a hero flares and burns to ash. Returns its length. */
  burnScroll(hero: FigureKey): number {
    const hand = this.hand(hero);
    if (!hand) return 0;
    this.fx.burst('scroll', hand.at);
    return this.loot.burnItem('ember_scroll', hand.at, hand.yaw + Math.PI / 2);
  }

  /** A find held up by a hero for `dur` seconds (`tip`: drunk). Returns the point it is held at. */
  holdFind(id: FindId, hero: FigureKey, dur: number, tip: boolean): THREE.Vector3 {
    const hand = this.hand(hero);
    if (!hand) return this.chest(hero);
    this.finds.hold(id, hand.at, hand.yaw, dur, tip);
    return hand.at;
  }

  /** A find thrown from a point to another, and back when `returns`. Returns the seconds until it strikes. */
  throwFind(id: FindId, from: THREE.Vector3, to: THREE.Vector3, tint: TintId, returns: boolean): number {
    const flight = this.finds.fly(id, from, to, returns);
    return this.fx.item('wake', from, to, tint, flight);
  }

  addSmoke(x: number, y: number, r: number) {
    this.smoke.add(x, y, r);
  }

  fadeSmoke(x: number, y: number) {
    this.smoke.fade(x, y);
  }

  // ---------------------------------------------------------------- camera

  focus(x: number, y: number, instant = false) {
    this.cam.focus(this.world(x, y), instant);
  }

  /** If any of these tiles is off screen (or near an edge), glide to their centre. */
  frameTiles(tiles: Array<[number, number]>) {
    this.cam.frame(tiles.map(([x, y]) => this.world(x, y)));
  }

  setView(v: CameraView) {
    const f = v === 'hero' ? this.figs.active() : null;
    if (f) this.focus(f.x, f.y);
    this.cam.setView(v);
  }

  /** Keyboard camera: pan in screen-aligned ground axes, rotate, zoom. */
  pan(right: number, forward: number) {
    this.cam.pan(right, forward);
  }

  rotate(angle: number) {
    this.cam.rotate(angle);
  }

  zoom(f: number) {
    this.cam.zoom(f);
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
    this.hoverPos = { x: e.clientX, y: e.clientY };
    if (this.hoverRaf) return;
    this.hoverRaf = requestAnimationFrame(() => {
      this.hoverRaf = 0;
      if (this.hoverPos && !this.disposed) this.opts.onPick(this.pick(this.hoverPos.x, this.hoverPos.y, true), 'hover');
    });
  };
  private onLeave = (e: PointerEvent) => {
    // a finger lifted leaves too, right after its tap: the tap's tip stays
    if (e.pointerType !== 'mouse') return;
    this.hoverPos = null;
    if (this.hoverRaf) {
      cancelAnimationFrame(this.hoverRaf);
      this.hoverRaf = 0;
    }
    this.opts.onPick({ tile: null, figure: null, door: null }, 'hover');
  };
  private onContext = (e: Event) => e.preventDefault();
  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.opts.onContextLost?.(true);
  };
  private onContextRestored = () => {
    this.contextLost = false;
    this.opts.onContextLost?.(false);
    if (!this.disposed && !this.raf) {
      this.last = 0;
      this.raf = requestAnimationFrame(this.frame);
    }
  };

  pick(cx: number, cy: number, hoverOnly = false): PickResult {
    const out: PickResult = { tile: null, figure: null, door: null };
    if (!this.b) return out;
    const rect = this.canvasRect ?? (this.canvasRect = this.canvas.getBoundingClientRect());
    NDC.set(((cx - rect.left) / Math.max(1, rect.width)) * 2 - 1, -((cy - rect.top) / Math.max(1, rect.height)) * 2 + 1);
    RAY.setFromCamera(NDC, this.camera);
    // figures first (cheap sphere tests)
    let fig = this.figs.pick(RAY.ray);
    const best = fig?.along ?? Infinity;
    out.figure = fig?.key ?? null;
    // doors: skip expensive mesh traversal during mouse hover unless clicking
    if (!hoverOnly) {
      const doorRoots = [...(this.furnish?.doors.values() ?? [])].map((d) => d.root).filter((r) => r.visible);
      const hit = RAY.intersectObjects(doorRoots, true)[0];
      if (hit && hit.distance < best) {
        let o: THREE.Object3D | null = hit.object;
        while (o && !o.userData.door) o = o.parent;
        if (o) out.door = o.userData.door as string;
      }
    }
    // ground plane
    const t = -RAY.ray.origin.y / RAY.ray.direction.y;
    if (t > 0) {
      const p = RAY.ray.at(t, TMP);
      const x = Math.round(p.x + (this.b.w - 1) / 2);
      const y = Math.round(p.z + (this.b.h - 1) / 2);
      if (x >= 0 && y >= 0 && x < this.b.w && y < this.b.h) out.tile = y * this.b.w + x;
    }
    // the edge of a foe's base, or the ground under a tall or floating one, stands for the foe
    if (!fig && !out.door && out.tile != null) {
      fig = this.figs.foeOn(out.tile % this.b.w, Math.floor(out.tile / this.b.w));
      out.figure = fig?.key ?? null;
    }
    // a tile in reach just behind a hero's head: the tap means the tile, above all if it is the hero whose turn it is
    if (fig?.key.startsWith('hero:') && out.tile != null && (fig.f === this.figs.active() || fig.edge > 0.72) && out.tile !== fig.f.y * this.b.w + fig.f.x && this.reach.has(out.tile)) {
      out.figure = null;
      return out;
    }
    if (fig) out.tile = fig.f.y * this.b.w + fig.f.x;
    return out;
  }

  // ---------------------------------------------------------------- tweens

  /** False once disposed: animations stop early instead of waiting on a dead frame loop. */
  get alive() {
    return !this.disposed;
  }

  /** Runs `fn(k)` for k from 0 to 1 over `dur` scaled seconds; a near-zero length (or a disposed
   *  World) runs `fn(1)` at once, so reduced motion never waits a frame. */
  tween(dur: number, fn: (k: number) => void): Promise<void> {
    if (dur <= 0.011 || this.disposed) {
      fn(1);
      return Promise.resolve();
    }
    return this.tasks.play(dur, (k) => void fn(k));
  }

  /** Unscaled real-time tween (camera presets ignore hit-stop/slow-mo). */
  private realTween(dur: number, fn: (k: number) => void): Promise<void> {
    if (dur <= 0.011 || this.disposed) {
      fn(1);
      return Promise.resolve();
    }
    return this.realTasks.play(dur, (k) => void fn(k));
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

  setOptions(o: Partial<Pick<WorldOptions, 'reducedMotion' | 'shake' | 'colorblind'>>) {
    Object.assign(this.opts, o);
    setModelsReducedMotion(this.opts.reducedMotion);
    this.figs.setReducedMotion(this.opts.reducedMotion);
    this.fx.setReducedMotion(this.opts.reducedMotion);
    this.loot.setReducedMotion(this.opts.reducedMotion);
    this.smoke.setReducedMotion(this.opts.reducedMotion);
    if ('colorblind' in o) this.overlay?.setColorblind(Boolean(this.opts.colorblind));
    this.showAir();
    if (this.opts.reducedMotion) this.cam.stopTimeEffects();
  }

  /** Attaches a 3D dice tray sharing this World's WebGL context and environment map. */
  attachDiceTray(
    getRect: () => DOMRect | null,
    opts?: { onBounce?: (intensity: number, pan: number, kind: 'hero' | 'foe' | 'd6') => void }
  ): DiceTray {
    this.diceTray?.dispose();
    this.diceAnchor = getRect;
    this.diceTray = new DiceTray(
      { renderer: this.renderer, env: this.envMap, getViewport: () => this.diceViewport() },
      opts
    );
    return this.diceTray;
  }

  private diceViewport(): DiceViewport | null {
    const r = this.diceAnchor?.();
    const cr = this.canvasRect ?? this.canvas.getBoundingClientRect();
    if (!r || !cr || r.width < 2 || r.height < 2 || cr.width < 2 || cr.height < 2) return null;
    return {
      x: r.left - cr.left,
      y: r.top - cr.top,
      w: r.width,
      h: r.height,
      fullW: cr.width,
      fullH: cr.height,
    };
  }

  /** Rain that hung still would be no rain: with reduced motion there is none. */
  private showAir() {
    if (this.air) this.air.points.visible = this.quality !== 'low' && !(this.raining && this.opts.reducedMotion);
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
    this.lights.setQuality(q, manual);
    this.post.setQuality(q);
    this.fx.setQuality(q, !manual);
    this.smoke.setQuality(q);
    // the governor can drop a tier mid-quest: what the low tier leaves out goes with it
    this.boardMeshes?.setQuality(q);
    this.terrain?.setQuality(q);
    this.pieces?.setQuality(q);
    this.loot.setQuality(q);
    this.finds.quality = q;
    this.showAir();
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
    // upright, more of the interface lies over the top than over the foot: the view's middle sits a little lower
    if (w < h) this.camera.setViewOffset(w, h, 0, -Math.round(h * UPRIGHT_DROP), w, h);
    else if (this.camera.view) this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    // post.setSize sizes the renderer and caps the pixel ratio for the tier
    this.post.setSize(w, h);
    this.canvasRect = this.canvas.getBoundingClientRect();
  }

  // ---------------------------------------------------------------- frame

  private frame = (now: number) => {
    if (this.disposed || this.contextLost) return;
    this.raf = requestAnimationFrame(this.frame);
    const rawDt = this.last ? (now - this.last) / 1000 : 0.016;
    const realDt = Math.min(0.1, rawDt);
    this.last = now;
    if (document.hidden) return;
    // slow motion and hit-stop scale every animation; the camera keeps real time
    const dt = realDt * this.cam.timeScale(realDt);
    this.time += dt;
    const reduced = this.opts.reducedMotion;

    this.tasks.tick(dt);
    this.realTasks.tick(realDt);

    this.figs.update(dt, this.time, reduced);
    this.furnish?.update(dt, this.time, reduced);
    this.pieces?.update(dt, this.time);
    this.keyMarks?.update(dt, this.time);
    this.plans.update(this.time, reduced);
    this.omens.update(this.time, reduced);
    this.terrain?.update(dt, this.time);
    this.hazards?.update(dt, this.time);
    this.mood.update(dt, this.time, reduced);
    this.lights.updateFlames(dt, this.mood.gutter);
    this.fx.update(dt, this.time);
    this.loot.update(dt);
    this.finds.update(dt);
    this.smoke.update(dt);
    this.fog?.update(dt, reduced, this.time);
    this.overlay?.update(this.time, reduced);
    this.floaters.update(dt, reduced, this.camera);

    // lights
    const hero = this.figs.active();
    this.lights.update(dt, {
      time: this.time,
      target: this.controls.target,
      hero: hero ? { position: hero.rig.root.position, shown: hero.shown } : null,
      explored: this.fog ? (i) => this.fog.explored(i) : null,
      region: this.b?.region ?? null,
      gutter: this.mood.gutter,
      reduced: this.opts.reducedMotion,
    });

    // camera follow, controls, shake (real time)
    this.cam.update(realDt);
    if (this.bigShadow) this.followView();
    this.stream?.update(this.controls.target);
    this.batcher?.tick();
    // (a corridor's near wall would hide a hero beyond the middle of the view: the cut reaches back to them)
    const beyond = hero?.shown ? behindTarget(this.camera.position, this.controls.target, hero.rig.root.position) : 0;
    this.cutBack = this.opts.reducedMotion ? beyond : THREE.MathUtils.damp(this.cutBack, beyond, 6, realDt);
    CUT_AT.subVectors(this.controls.target, this.camera.position).setY(0).setLength(this.cutBack).add(this.controls.target);
    this.boardMeshes?.updateCutaway(this.camera, CUT_AT, true);
    this.sky?.update(this.camera, this.time);
    this.furnish?.updateWallHung();
    if (!this.opts.reducedMotion) {
      this.boardMeshes?.update(this.time);
      if (this.air?.points.visible) this.air.update(dt, this.time);
    }

    this.post.render(dt);
    this.diceTray?.stepAndRender(now / 1000);

    if (this.auto) {
      // the raw frame time, so the governor can skip hitches (shader compiles, tab switches)
      const nq = this.governor.sample(rawDt);
      if (nq && nq !== this.quality) {
        this.quality = nq;
        this.applyQuality(false);
      }
    }
  };

  /**
   * On a big board the key light keeps its angle but moves with the view, and its shadow box
   * covers only the ground around the camera's target, snapped to whole shadow-map texels so
   * shadows do not crawl as the view glides. The air's window follows the target too.
   */
  private followView() {
    const t = this.controls.target;
    this.air?.follow(t.x, t.z);
    this.ash?.follow(t.x, t.z);
    // the box fits the ground the camera sees (its corners' rays on the floor), in steps of
    // two tiles so a zoom does not resize it every frame
    let reach = 0;
    for (const [nx, ny] of CORNERS) {
      RAY.setFromCamera(NDC.set(nx, ny), this.camera);
      const dy = RAY.ray.direction.y;
      const d = dy < -0.05 ? -RAY.ray.origin.y / dy : SHADOW_HALF * 3;
      const p = RAY.ray.at(Math.min(d, SHADOW_HALF * 3), TMP);
      reach = Math.max(reach, Math.abs(p.x - t.x), Math.abs(p.z - t.z));
    }
    // what stands on the ground the view shows stays in the scene (the chunks there are built)
    this.stream?.reach(reach);
    this.loadChunks(t, reach);
    // batched props: the camera's copies are culled to its frustum, the shadow copies to the shadow box
    const pad = 3;
    // far ground (towards the horizon) is small on screen and deep in the haze: the box stops
    // about one view distance past the target, and shadows beyond it fade into the dark
    const near = this.camera.position.distanceTo(t);
    const half = Math.min(SHADOW_HALF, Math.max(8, Math.ceil((Math.min(reach, near) + 2) / 2) * 2));
    if (this.key.shadow.camera.right !== half) this.setShadowBox(half);
    this.batcher?.setShadowRect(t.x - half - pad, t.x + half + pad, t.z - half - pad, t.z + half + pad);
    const texel = (half * 2) / this.key.shadow.mapSize.x;
    const x = Math.round(t.x / texel) * texel;
    const z = Math.round(t.z / texel) * texel;
    this.key.target.position.set(x, 0, z);
    this.key.position.set(x + KEY_OFFSET.x, KEY_OFFSET.y, z + KEY_OFFSET.z);
    this.key.target.updateMatrixWorld();
  }

  /** A big board's chunks: how many are built, of how many (the developer's readout); null on a small board. */
  get chunkStats() {
    const cb = this.chunked;
    return cb ? { built: cb.built, of: cb.cw * cb.ch } : null;
  }

  /** Builds the wanted chunks around the view, a few each frame, and frees the far ones. */
  private loadChunks(t: THREE.Vector3, reach: number) {
    const cb = this.chunked;
    if (!cb) return;
    const b = this.b;
    const tx = Math.round(t.x + (b.w - 1) / 2);
    const ty = Math.round(t.z + (b.h - 1) / 2);
    const want = cb.want(tx, ty, Math.ceil(reach) + LOAD_MARGIN, KEEP_TILES);
    if (!want.length) return;
    const t0 = performance.now();
    for (const ci of want) {
      cb.build(ci);
      if (performance.now() - t0 > CHUNK_BUDGET) break;
    }
    // the new props: parked if far, batched with their kind
    this.stream?.update(t, true);
    this.batcher?.scan();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    if (this.hoverRaf) cancelAnimationFrame(this.hoverRaf);
    this.resizeObs.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
    this.canvas.removeEventListener('contextmenu', this.onContext);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.tasks.cancel();
    this.realTasks.cancel();
    this.floaters.dispose();
    this.plans.dispose();
    this.omens.dispose();
    this.clearLevel();
    this.loot.dispose();
    this.finds.dispose();
    this.smoke.dispose();
    this.mood.dispose();
    this.fx.dispose();
    this.post.dispose();
    this.controls.dispose();
    this.lights.dispose();
    this.key.dispose();
    this.dprQuery?.removeEventListener('change', this.onDpr);
    disposeFigureCaches();
    disposeFurnishCaches();
    this.diceTray?.dispose();
    this.diceTray = null;
    this.diceAnchor = null;
    this.envMap.dispose();
    disposeModelCaches();
    disposeMaterials();
    disposeEnviron();
    disposeVeil();
    this.renderer.dispose();
    // release the context now rather than at GC, but only if the canvas has left the page:
    // a canvas that stays (hot reload) is reused, and a lost context would break the next World
    if (!this.canvas.isConnected) this.renderer.forceContextLoss();
  }
}

// ---------------------------------------------------------------- helpers

/** Parts smaller than this (bounding radius, world units) cast no shadow on a big board. */
const SMALL_CASTER = 0.22;

/**
 * A big board draws its shadow map with many more props in it: rivets, hinges, sconces, cups and
 * other small parts stop casting (their shadows are a few pixels), the bodies of things keep
 * theirs. Figures are added later and are not touched.
 */
function dropSmallCasters(level: THREE.Object3D) {
  const sphere = new THREE.Sphere();
  const scale = new THREE.Vector3();
  level.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.castShadow || (m as THREE.InstancedMesh).isInstancedMesh || m.name.startsWith('walls') || m.name.startsWith('wallcaps')) return;
    const g = m.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    sphere.copy(g.boundingSphere!);
    m.updateWorldMatrix(true, false);
    scale.setFromMatrixScale(m.matrixWorld);
    if (sphere.radius * Math.max(scale.x, scale.y, scale.z) < SMALL_CASTER) m.castShadow = false;
  });
}
