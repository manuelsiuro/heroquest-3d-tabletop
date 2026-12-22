// Interactive 3D model preview widget pinned at the top of the left tool column.
// Renders the REAL game 3D asset (GLB figure rig, furniture, door, worked door, chest,
// trap, altar/shrine, room piece, terrain layer, key, stairs) with component-specific controls.

import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { shapeMask } from '../../src/content/delve/roomShapes';
import { ELITE_TRAITS, KEY_COLORS, type EliteTrait } from '../../src/engine/types';
import { BIOME_DEFS, ROOM_THEMES, floorKindOf, wallScaleOf, wallStyleOf, type RoomTheme } from '../../src/render/biomes';
import { wallMaterial } from '../../src/render/materials';
import { atlas, floorSet, rockMaterial, wallSet, waterMaterial } from '../../src/render/scene/environ';
import {
  createCaptiveRig,
  createCompanionRig,
  createTraderRig,
  createHeroRig,
  createMonsterRig,
  loadFigures,
  monsterFigures,
} from '../../src/render/models';
import { createChestKind } from '../../src/render/models/delveLoot';
import {
  createKey,
  createRunestone,
  createSconce,
  createSecretSign,
  createWorkedDoor,
  type SwitchPiece,
  type WorkedDoor,
} from '../../src/render/models/doorworks';
import { createEliteAura, type AuraProp } from '../../src/render/models/eliteAura';
import { createFurniture } from '../../src/render/models/furniture';
import { createPortcullis, createShrine, type PortcullisProp, type ShrineProp } from '../../src/render/models/furnishPieces';
import { createAltar, createChest, createDoor, createStairs, createTrap } from '../../src/render/models/props';
import {
  createBarrel,
  createBridge,
  createChandelier,
  createLever,
  createStatue,
  type BarrelProp,
  type BridgeProp,
  type ChandelierProp,
  type LeverProp,
  type StatueProp,
} from '../../src/render/models/setpieces';
import { createTerrainLayer } from '../../src/render/models/terrainTiles';
import { BOARD_RENDER_ORDER } from '../../src/render/models/kit';
import {
  WALL_HEIGHT,
  WALL_THICKNESS,
  type AltarProp,
  type ChestProp,
  type DoorProp,
  type LightAnchor,
  type Quality,
  type Rig,
  type RigAnim,
} from '../../src/render/types';
import type { ToolOptions } from '../core/types';
import { previewSpecKey, type PreviewSpec } from '../runtime/previewCatalog';
import { EdIcon } from './icons';

const RUNE_COLORS = ['#6fd3ff', '#c88cff', '#7dffb2', '#ffd36a'] as const;
const ELITE_TINT: Record<EliteTrait, string> = {
  burning: '#ff5a1a',
  armoured: '#7fa8ff',
  swift: '#bfffe8',
  vampiric: '#d01430',
};

interface BuiltPreview {
  root: THREE.Group;
  dispose(): void;
  update?(dt: number, t: number): void;
  light?: LightAnchor;
  door?: DoorProp;
  workedDoor?: WorkedDoor;
  portcullis?: PortcullisProp;
  chest?: ChestProp;
  altar?: AltarProp;
  shrine?: ShrineProp;
  barrel?: BarrelProp;
  chandelier?: ChandelierProp;
  lever?: LeverProp;
  statue?: StatueProp;
  bridge?: BridgeProp;
  sw?: SwitchPiece;
  rig?: Rig;
  secretSign?: { update?(dt: number, t: number): void; dispose(): void };
}

interface ModelPreview3DProps {
  spec: PreviewSpec;
  opts: ToolOptions;
  quality: Quality;
  /** Incremented whenever Viewport3D or PlaytestModal disposes shared model/material caches. */
  cacheEpoch: number;
  onOpts(patch: Partial<ToolOptions>): void;
}

export function ModelPreview3D({ spec, opts, quality, cacheEpoch, onOpts }: ModelPreview3DProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const pedestalRef = useRef<THREE.Group | null>(null);
  const holderRef = useRef<THREE.Group | null>(null);
  const accentLightRef = useRef<THREE.PointLight | null>(null);
  const builtRef = useRef<BuiltPreview | null>(null);
  const auraRef = useRef<AuraProp | null>(null);
  const spinRef = useRef(true);
  const draggingRef = useRef(false);
  const ticketRef = useRef(0);
  const statueDirRef = useRef(1);

  const [spin, setSpin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rebuildKey, setRebuildKey] = useState(0);

  // Component-specific interactive state
  const [doorOpen, setDoorOpen] = useState(false);
  const [secretHint, setSecretHint] = useState<'none' | 'cracks' | 'draught'>('none');
  const [runeIdx, setRuneIdx] = useState(0);
  const [chestOpen, setChestOpen] = useState(false);
  const [relicGlow, setRelicGlow] = useState(false);
  const [altarSealed, setAltarSealed] = useState(false);
  const [barrelLit, setBarrelLit] = useState(false);
  const [leverOn, setLeverOn] = useState(false);
  const [sconceFound, setSconceFound] = useState(false);
  const [walking, setWalking] = useState(false);
  const [ringOn, setRingOn] = useState(false);
  const [auraTrait, setAuraTrait] = useState<EliteTrait | 'none'>('none');
  const [variantSeed, setVariantSeed] = useState(1);
  const [npcKind, setNpcKind] = useState<'companion' | 'captive'>('companion');
  const [showWalls, setShowWalls] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [webglFailed, setWebglFailed] = useState<string | null>(null);
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;
  const lastFramedKeyRef = useRef<string | null>(null);

  spinRef.current = spin;

  const specKey = previewSpecKey(spec);

  // Reset per-asset toggles whenever the previewed asset changes
  useEffect(() => {
    setDoorOpen(false);
    setChestOpen(false);
    setAltarSealed(false);
    setBarrelLit(false);
    setLeverOn(false);
    setSconceFound(false);
    setWalking(false);
    setRingOn(false);
  }, [specKey]);

  const frameCamera = useCallback((obj: THREE.Object3D, preset: 'iso' | 'front' | 'top' = 'iso') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) {
      box.setFromCenterAndSize(new THREE.Vector3(0, 0.45, 0), new THREE.Vector3(1.1, 0.9, 1.1));
    }
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(0.45, size.length() * 0.5);
    const fov = THREE.MathUtils.degToRad(cam.fov);
    const dist = Math.max(1.55, (radius / Math.sin(fov / 2)) * 0.98);
    ctrl.target.copy(center);
    if (preset === 'top') {
      cam.position.copy(center).add(new THREE.Vector3(0, dist * 1.15, dist * 0.16));
    } else if (preset === 'front') {
      cam.position.copy(center).add(new THREE.Vector3(0, size.y * 0.32 + 0.3, dist * 1.05));
    } else {
      cam.position.copy(center).add(new THREE.Vector3(dist * 0.62, dist * 0.52, dist * 0.78));
    }
    ctrl.update();
  }, []);

  const disposeBuilt = useCallback(() => {
    auraRef.current?.dispose();
    auraRef.current = null;
    if (builtRef.current) {
      builtRef.current.dispose();
      builtRef.current = null;
    }
    if (holderRef.current) {
      holderRef.current.clear();
      holderRef.current.rotation.set(0, 0, 0);
    }
    if (accentLightRef.current) accentLightRef.current.intensity = 0;
  }, []);

  // Build static pedestal once on mount (obsidian stone slate + brass rim + 1×1 game-tile grid)
  const buildStaticPedestal = useCallback((ped: THREE.Group): Array<{ dispose(): void }> => {
    const owned: Array<{ dispose(): void }> = [];
    const slabGeo = new THREE.CylinderGeometry(1.5, 1.62, 0.14, 48);
    const slabMat = new THREE.MeshStandardMaterial({ color: '#241f1a', roughness: 0.88, metalness: 0.08 });
    owned.push(slabGeo, slabMat);
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.y = -0.07;
    slab.receiveShadow = true;
    // Match BOARD_RENDER_ORDER so depth-punched holes (pit trap, exit stairs, chasm) cut cleanly into the pedestal
    slab.renderOrder = BOARD_RENDER_ORDER;
    ped.add(slab);

    // Brushed brass outer bevel ring
    const rimGeo = new THREE.TorusGeometry(1.51, 0.022, 12, 64);
    const rimMat = new THREE.MeshStandardMaterial({ color: '#9c7d4d', metalness: 0.72, roughness: 0.36 });
    owned.push(rimGeo, rimMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.004;
    rim.renderOrder = BOARD_RENDER_ORDER + 1;
    ped.add(rim);

    // Subtle recessed 1×1 tile scale frame (shows exact game tile footprint)
    const boxTmp = new THREE.BoxGeometry(1, 0.002, 1);
    const tileBorderGeo = new THREE.EdgesGeometry(boxTmp);
    boxTmp.dispose();
    const tileBorderMat = new THREE.LineBasicMaterial({ color: '#8d7652', transparent: true, opacity: 0.38 });
    owned.push(tileBorderGeo, tileBorderMat);
    const tileBorder = new THREE.LineSegments(tileBorderGeo, tileBorderMat);
    tileBorder.position.y = 0.002;
    ped.add(tileBorder);

    // Subtle outer 2×2 reference circle
    const innerRingGeo = new THREE.RingGeometry(0.99, 1.005, 48);
    const innerRingMat = new THREE.MeshBasicMaterial({ color: '#6b5a42', transparent: true, opacity: 0.25, side: THREE.DoubleSide });
    owned.push(innerRingGeo, innerRingMat);
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.0015;
    ped.add(innerRing);
    return owned;
  }, []);

  // Initialize persistent WebGL renderer once on mount
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (err) {
      setWebglFailed(err instanceof Error ? err.message : 'WebGL unavailable');
      setLoading(false);
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c0b0a');
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();
    scene.environment = envTex;
    scene.environmentIntensity = 0.28;

    const camera = new THREE.PerspectiveCamera(36, 1.4, 0.08, 40);
    camera.position.set(1.6, 1.4, 2.0);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 0.9;
    controls.maxDistance = 8;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.addEventListener('start', () => { draggingRef.current = true; });
    controls.addEventListener('end', () => { draggingRef.current = false; });

    scene.add(new THREE.HemisphereLight('#c4b8cc', '#2a2018', 0.72));
    const key = new THREE.DirectionalLight('#ffdfba', 1.45);
    key.position.set(3.2, 5.5, 4.0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5 });
    key.shadow.bias = -0.0005;
    scene.add(key);

    const rimLight = new THREE.DirectionalLight('#7fa4d4', 0.42);
    rimLight.position.set(-3, 2.5, -3);
    scene.add(rimLight);

    const accent = new THREE.PointLight('#ff9a4a', 0, 5, 1.8);
    scene.add(accent);

    const pedestal = new THREE.Group();
    const pedOwned = buildStaticPedestal(pedestal);
    const holder = new THREE.Group();
    scene.add(pedestal, holder);

    rendererRef.current = renderer;
    sceneRef.current = scene;
    cameraRef.current = camera;
    controlsRef.current = controls;
    pedestalRef.current = pedestal;
    holderRef.current = holder;
    accentLightRef.current = accent;

    const resize = () => {
      const r = stage.getBoundingClientRect();
      const w = Math.max(80, Math.round(r.width));
      const h = Math.max(80, Math.round(r.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(stage);

    const timer = new THREE.Timer();
    let raf = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || collapsedRef.current) return;
      timer.update(now);
      const dt = Math.min(0.2, Math.max(0, timer.getDelta()));
      const t = timer.getElapsed();
      const built = builtRef.current;
      built?.update?.(dt, t);
      auraRef.current?.update?.(dt, t);
      if (built?.light && accentLightRef.current) {
        const flicker = 1 + Math.sin(t * 9.3) * 0.08 * built.light.flicker;
        accentLightRef.current.color.setHex(built.light.color);
        accentLightRef.current.intensity = built.light.intensity * 2.4 * flicker;
        accentLightRef.current.position.copy(built.light.position).applyMatrix4(holder.matrixWorld);
      }
      if (spinRef.current && !draggingRef.current && holder.children.length > 0) {
        holder.rotation.y += dt * 0.42;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      disposeBuilt();
      pedOwned.forEach((o) => o.dispose());
      pedestal.clear();
      controls.dispose();
      envTex.dispose();
      renderer.dispose();
      if (!canvas.isConnected) renderer.forceContextLoss();
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      pedestalRef.current = null;
      holderRef.current = null;
      accentLightRef.current = null;
    };
  }, [disposeBuilt, buildStaticPedestal]);

  // Add framing stone wall with optional doorway gap for doors / wall sconces
  const addWallFrame = (parent: THREE.Group, withGap: boolean, owned: Array<{ dispose(): void }>) => {
    const wallMat = wallMaterial();
    const addSeg = (x0: number, x1: number) => {
      const len = x1 - x0;
      const geo = new THREE.BoxGeometry(len, WALL_HEIGHT, WALL_THICKNESS);
      owned.push(geo);
      const mesh = new THREE.Mesh(geo, wallMat);
      mesh.position.set((x0 + x1) / 2, WALL_HEIGHT / 2, 0);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
    };
    if (withGap) {
      addSeg(-1.12, -0.46);
      addSeg(0.46, 1.12);
    } else {
      addSeg(-0.95, 0.95);
    }
  };

  // Build current preview model whenever spec, quality, variant, cacheEpoch, or npcKind changes
  useEffect(() => {
    const holder = holderRef.current;
    if (!holder || webglFailed) return;
    const ticket = ++ticketRef.current;
    disposeBuilt();
    setError(null);

    const frameKey = `${specKey}:${variantSeed}:${npcKind}`;
    const shouldFrame = lastFramedKeyRef.current !== frameKey;

    const mountBuilt = (b: BuiltPreview, camPreset: 'iso' | 'front' | 'top' = 'iso') => {
      if (ticket !== ticketRef.current || !holderRef.current) {
        b.dispose();
        return;
      }
      builtRef.current = b;
      holderRef.current.add(b.root);
      if (shouldFrame) {
        frameCamera(b.root, camPreset);
        lastFramedKeyRef.current = frameKey;
      }
      setLoading(false);
    };

    try {
      switch (spec.kind) {
        case 'surface': {
          const root = new THREE.Group();
          const owned: Array<{ dispose(): void }> = [];
          const biomeDef = BIOME_DEFS[spec.biome];

          if (spec.target === 'rock') {
            const rockMat = rockMaterial(biomeDef.rock, biomeDef.rockGlow);
            const blocks: Array<[number, number, number, number, number, number]> = [
              [-0.44, 0.36, -0.44, 0.88, 0.72, 0.88],
              [0.44, 0.28, -0.42, 0.82, 0.56, 0.82],
              [-0.4, 0.24, 0.44, 0.8, 0.48, 0.8],
              [0.42, 0.4, 0.4, 0.84, 0.8, 0.84],
            ];
            for (const [bx, by, bz, bw, bh, bd] of blocks) {
              const g = new THREE.BoxGeometry(bw, bh, bd);
              owned.push(g);
              const m = new THREE.Mesh(g, rockMat);
              m.position.set(bx, by, bz);
              m.castShadow = m.receiveShadow = true;
              root.add(m);
            }
            // subtle rock bevel rim base
            const baseGeo = new THREE.BoxGeometry(1.78, 0.08, 1.78);
            const baseMat = new THREE.MeshStandardMaterial({ color: biomeDef.trim, roughness: 0.9 });
            owned.push(baseGeo, baseMat);
            const baseMesh = new THREE.Mesh(baseGeo, baseMat);
            baseMesh.position.y = 0.04;
            baseMesh.receiveShadow = true;
            root.add(baseMesh);

            mountBuilt({
              root,
              dispose: () => {
                owned.forEach((o) => o.dispose());
                root.removeFromParent();
              },
            });
            break;
          }

          const rTheme: RoomTheme = spec.target === 'corridor' ? 'corridor' : spec.theme;
          const fKind = floorKindOf(rTheme, spec.biome);
          const fSet = floorSet(fKind, 256);
          const fMat = atlas(fSet.material.clone(), 2);
          owned.push(fMat);

          const tileGeo = new THREE.BoxGeometry(0.99, 0.1, 0.99);
          owned.push(tileGeo);
          const coords: Array<[number, number]> = [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1],
          ];
          const cells = new Float32Array(coords.length * 2);
          const floorMesh = new THREE.InstancedMesh(tileGeo, fMat, coords.length);
          owned.push(floorMesh);
          const dummy = new THREE.Object3D();
          const tint = new THREE.Color();
          coords.forEach(([tx, ty], i) => {
            dummy.position.set(tx - 0.5, 0.05, ty - 0.5);
            dummy.rotation.set(0, fSet.turn ? ((tx * 3 + ty) % 4) * (Math.PI / 2) : 0, 0);
            dummy.updateMatrix();
            floorMesh.setMatrixAt(i, dummy.matrix);
            const v = fSet.checker ? ((tx + ty) & 1) * 2 + (tx % 2) : i % 4;
            cells[i * 2] = v % 2;
            cells[i * 2 + 1] = 1 - Math.floor(v / 2);
            const tone = 0.94 + (i % 3) * 0.05;
            floorMesh.setColorAt(i, tint.setRGB(biomeDef.floor[0] * tone, biomeDef.floor[1] * tone, biomeDef.floor[2] * tone));
          });
          tileGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
          floorMesh.receiveShadow = true;
          floorMesh.castShadow = true;
          root.add(floorMesh);

          // Thin shimmering water surface on flooded rooms
          if (ROOM_THEMES[rTheme].water) {
            const wGeo = new THREE.PlaneGeometry(1.96, 1.96);
            wGeo.rotateX(-Math.PI / 2);
            owned.push(wGeo);
            const wMesh = new THREE.Mesh(wGeo, waterMaterial());
            wMesh.position.y = 0.118;
            root.add(wMesh);
          }

          // Matching biome + theme corner walls (North & West edges)
          if (showWalls) {
            const wStyle = wallStyleOf(rTheme, spec.biome);
            const wScale = wallScaleOf(spec.biome);
            const wH = WALL_HEIGHT * wScale;
            const wMat = wallSet(wStyle, biomeDef.stone, 256);
            const capMat = new THREE.MeshStandardMaterial({ color: biomeDef.trim, roughness: 0.85 });
            owned.push(capMat);

            const nGeo = new THREE.BoxGeometry(2 + WALL_THICKNESS, wH, WALL_THICKNESS);
            const wGeo = new THREE.BoxGeometry(WALL_THICKNESS, wH, 2);
            const nCapGeo = new THREE.BoxGeometry(2 + WALL_THICKNESS + 0.03, 0.05, WALL_THICKNESS + 0.03);
            const wCapGeo = new THREE.BoxGeometry(WALL_THICKNESS + 0.03, 0.05, 2 + 0.03);
            owned.push(nGeo, wGeo, nCapGeo, wCapGeo);

            const nWall = new THREE.Mesh(nGeo, wMat);
            nWall.position.set(0, 0.1 + wH / 2, -1);
            nWall.castShadow = nWall.receiveShadow = true;
            const wWall = new THREE.Mesh(wGeo, wMat);
            wWall.position.set(-1, 0.1 + wH / 2, 0);
            wWall.castShadow = wWall.receiveShadow = true;
            const nCap = new THREE.Mesh(nCapGeo, capMat);
            nCap.position.set(0, 0.1 + wH + 0.02, -1);
            const wCap = new THREE.Mesh(wCapGeo, capMat);
            wCap.position.set(-1, 0.1 + wH + 0.02, 0);
            root.add(nWall, wWall, nCap, wCap);
          }

          // Warm amber accent light for forge rooms so glowing joints pop
          const light: LightAnchor | undefined =
            rTheme === 'forge' || spec.biome === 'forge'
              ? { position: new THREE.Vector3(0, 0.85, 0), color: 0xff8030, intensity: 1.2, flicker: 0.25 }
              : undefined;

          mountBuilt({
            root,
            light,
            dispose: () => {
              owned.forEach((o) => o.dispose());
              root.removeFromParent();
            },
          });
          break;
        }

        case 'shape': {
          const root = new THREE.Group();
          const owned: Array<{ dispose(): void }> = [];
          const biomeDef = BIOME_DEFS[spec.biome];
          const fKind = floorKindOf(spec.theme, spec.biome);
          const fSet = floorSet(fKind, 256);
          const fMat = atlas(fSet.material.clone(), 2);
          owned.push(fMat);

          const mask = shapeMask(spec.shape, spec.w, spec.h, spec.variant);
          const tiles: Array<[number, number]> = [];
          for (let ly = 0; ly < spec.h; ly++) {
            for (let lx = 0; lx < spec.w; lx++) {
              if (mask[ly * spec.w + lx]) tiles.push([lx, ly]);
            }
          }
          const span = Math.max(spec.w, spec.h, 1);
          const scale = Math.min(0.42, 2.15 / span);
          const ox = (spec.w - 1) / 2;
          const oy = (spec.h - 1) / 2;

          if (tiles.length > 0) {
            const tGeo = new THREE.BoxGeometry(0.98, 0.12, 0.98);
            owned.push(tGeo);
            const cells = new Float32Array(tiles.length * 2);
            const floorMesh = new THREE.InstancedMesh(tGeo, fMat, tiles.length);
            owned.push(floorMesh);
            const dummy = new THREE.Object3D();
            const tint = new THREE.Color();
            tiles.forEach(([lx, ly], i) => {
              dummy.position.set(lx - ox, 0.06, ly - oy);
              dummy.rotation.set(0, fSet.turn ? ((lx * 5 + ly * 3) % 4) * (Math.PI / 2) : 0, 0);
              dummy.updateMatrix();
              floorMesh.setMatrixAt(i, dummy.matrix);
              const v = fSet.checker ? ((lx + ly) & 1) * 2 + (i % 2) : (lx + ly * 3) % 4;
              cells[i * 2] = v % 2;
              cells[i * 2 + 1] = 1 - Math.floor(v / 2);
              const tone = 0.94 + (i % 3) * 0.04;
              floorMesh.setColorAt(i, tint.setRGB(biomeDef.floor[0] * tone, biomeDef.floor[1] * tone, biomeDef.floor[2] * tone));
            });
            tGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
            floorMesh.receiveShadow = true;
            floorMesh.castShadow = true;
            root.add(floorMesh);

            if (ROOM_THEMES[spec.theme].water) {
              const wGeo = new THREE.PlaneGeometry(spec.w, spec.h);
              wGeo.rotateX(-Math.PI / 2);
              owned.push(wGeo);
              const wMesh = new THREE.Mesh(wGeo, waterMaterial());
              wMesh.position.y = 0.135;
              root.add(wMesh);
            }

            if (showWalls) {
              const wStyle = wallStyleOf(spec.theme, spec.biome);
              const wMat = wallSet(wStyle, biomeDef.stone, 256);
              const wallH = WALL_HEIGHT * wallScaleOf(spec.biome);
              const edgeGeoH = new THREE.BoxGeometry(1.04, wallH, 0.12);
              const edgeGeoV = new THREE.BoxGeometry(0.12, wallH, 1.04);
              owned.push(edgeGeoH, edgeGeoV);
              const on = (x: number, y: number) => x >= 0 && y >= 0 && x < spec.w && y < spec.h && mask[y * spec.w + x] === 1;
              for (const [lx, ly] of tiles) {
                if (!on(lx, ly - 1)) {
                  const m = new THREE.Mesh(edgeGeoH, wMat);
                  m.position.set(lx - ox, 0.12 + wallH / 2, ly - oy - 0.5);
                  m.castShadow = m.receiveShadow = true;
                  root.add(m);
                }
                if (!on(lx, ly + 1)) {
                  const m = new THREE.Mesh(edgeGeoH, wMat);
                  m.position.set(lx - ox, 0.12 + wallH / 2, ly - oy + 0.5);
                  m.castShadow = m.receiveShadow = true;
                  root.add(m);
                }
                if (!on(lx - 1, ly)) {
                  const m = new THREE.Mesh(edgeGeoV, wMat);
                  m.position.set(lx - ox - 0.5, 0.12 + wallH / 2, ly - oy);
                  m.castShadow = m.receiveShadow = true;
                  root.add(m);
                }
                if (!on(lx + 1, ly)) {
                  const m = new THREE.Mesh(edgeGeoV, wMat);
                  m.position.set(lx - ox + 0.5, 0.12 + wallH / 2, ly - oy);
                  m.castShadow = m.receiveShadow = true;
                  root.add(m);
                }
              }
            }
          }
          root.scale.setScalar(scale);
          mountBuilt({
            root,
            dispose: () => {
              owned.forEach((o) => o.dispose());
              root.removeFromParent();
            },
          });
          break;
        }

        case 'door': {
          const root = new THREE.Group();
          const owned: Array<{ dispose(): void }> = [];
          let door: DoorProp | undefined;
          let workedDoor: WorkedDoor | undefined;
          let portcullis: PortcullisProp | undefined;
          let secretSign: { update?(dt: number, t: number): void; dispose(): void } | undefined;

          // Always flank the door opening with side walls so secret/illusory/runeSecret slabs never z-fight at z = 0
          addWallFrame(root, true, owned);

          if (spec.preset === 'wood') {
            door = createDoor(false, quality);
            root.add(door.root);
            owned.push(door);
          } else if (spec.preset === 'secret') {
            door = createDoor(true, quality);
            root.add(door.root);
            owned.push(door);
            if (secretHint !== 'none') {
              const sg = createSecretSign(secretHint, quality);
              // secretSign already places cracks/draught on both wall faces (±(WALL_THICKNESS/2 + 0.004))
              root.add(sg.root);
              secretSign = sg;
              owned.push(sg);
            }
          } else if (spec.preset === 'portcullis') {
            portcullis = createPortcullis(quality);
            root.add(portcullis.root);
            owned.push(portcullis);
          } else {
            const wd = createWorkedDoor(
              {
                lock: spec.preset === 'locked' ? spec.lock : undefined,
                stuck: spec.preset === 'stuck' ? true : undefined,
                rune: spec.preset === 'rune' || spec.preset === 'runeSecret' ? true : undefined,
                secret: spec.preset === 'illusory' || spec.preset === 'runeSecret',
                illusory: spec.preset === 'illusory' ? true : undefined,
              },
              quality
            );
            if (wd) {
              workedDoor = wd;
              door = wd;
              root.add(wd.root);
              owned.push(wd);
            } else {
              // Matches furnish.ts fallback when createWorkedDoor returns null (e.g. runeSecret)
              door = createDoor(true, quality);
              root.add(door.root);
              owned.push(door);
            }
          }
          mountBuilt(
            {
              root,
              door,
              workedDoor,
              portcullis,
              secretSign,
              update: (dt, t) => {
                door?.update?.(dt, t);
                portcullis?.update?.(dt, t);
                secretSign?.update?.(dt, t);
              },
              dispose: () => {
                owned.forEach((o) => o.dispose());
                root.removeFromParent();
              },
            },
            'front'
          );
          break;
        }

        case 'monster': {
          setLoading(true);
          // its own figure comes first; those of whatever it calls are not needed here
          void loadFigures(monsterFigures(spec.type).slice(0, 1))
            .then(() => {
              if (ticket !== ticketRef.current) return;
              const root = new THREE.Group();
              const rig = createMonsterRig(spec.type, { seed: variantSeed, quality, boss: spec.boss });
              root.add(rig.root);
              mountBuilt({
                root,
                rig,
                update: (dt, t) => rig.update(dt, t),
                dispose: () => {
                  rig.root.removeFromParent();
                  rig.dispose();
                  root.removeFromParent();
                },
              });
            })
            .catch((e) => {
              if (ticket !== ticketRef.current) return;
              setError(e instanceof Error ? e.message : 'Failed to load figure.');
              setLoading(false);
            });
          break;
        }

        case 'start': {
          setLoading(true);
          void loadFigures([spec.hero])
            .then(() => {
              if (ticket !== ticketRef.current) return;
              const root = new THREE.Group();
              const rig = createHeroRig(spec.hero, { seed: 1, quality });
              root.add(rig.root);
              mountBuilt({
                root,
                rig,
                update: (dt, t) => rig.update(dt, t),
                dispose: () => {
                  rig.root.removeFromParent();
                  rig.dispose();
                  root.removeFromParent();
                },
              });
            })
            .catch((e) => {
              if (ticket !== ticketRef.current) return;
              setError(e instanceof Error ? e.message : 'Failed to load hero.');
              setLoading(false);
            });
          break;
        }

        case 'trader':
        case 'companion': {
          setLoading(true);
          const npc = spec.kind === 'trader' ? spec.trader : npcKind;
          void loadFigures([npc])
            .then(() => {
              if (ticket !== ticketRef.current) return;
              const root = new THREE.Group();
              const opts = { seed: 1, quality };
              const rig = spec.kind === 'trader' ? createTraderRig(spec.trader, opts) : npc === 'captive' ? createCaptiveRig(opts) : createCompanionRig(opts);
              root.add(rig.root);
              mountBuilt({
                root,
                rig,
                update: (dt, t) => rig.update(dt, t),
                dispose: () => {
                  rig.root.removeFromParent();
                  rig.dispose();
                  root.removeFromParent();
                },
              });
            })
            .catch((e) => {
              if (ticket !== ticketRef.current) return;
              setError(e instanceof Error ? e.message : 'Failed to load NPC.');
              setLoading(false);
            });
          break;
        }

        case 'chest': {
          const ch = spec.chestKind ? createChestKind(spec.chestKind, quality) : createChest(relicGlow, quality);
          const root = new THREE.Group();
          root.add(ch.root);
          mountBuilt({
            root,
            chest: ch,
            light: ch.light,
            update: (dt, t) => ch.update?.(dt, t),
            dispose: () => {
              ch.dispose();
              root.removeFromParent();
            },
          });
          break;
        }

        case 'furniture': {
          // Match src/render/scene/furnish.ts:186-190 (odd rot swaps w/h and rotates by -rot * PI/2)
          const odd = spec.rot % 2 === 1;
          const f = createFurniture(spec.type, odd ? spec.h : spec.w, odd ? spec.w : spec.h, variantSeed, quality);
          f.root.rotation.y = -spec.rot * (Math.PI / 2);
          const root = new THREE.Group();
          root.add(f.root);
          mountBuilt({
            root,
            light: f.light,
            update: (dt, t) => f.update?.(dt, t),
            dispose: () => {
              f.dispose();
              root.removeFromParent();
            },
          });
          break;
        }

        case 'trap': {
          const tProp = createTrap(spec.type);
          const root = new THREE.Group();
          root.add(tProp.root);
          mountBuilt(
            {
              root,
              update: (dt, t) => tProp.update?.(dt, t),
              dispose: () => {
                tProp.dispose();
                root.removeFromParent();
              },
            },
            'iso'
          );
          break;
        }

        case 'prop': {
          const root = new THREE.Group();
          if (spec.type === 'ward_altar') {
            const altar = createAltar();
            root.add(altar.root);
            mountBuilt({
              root,
              altar,
              light: altar.light,
              update: (dt, t) => altar.update?.(dt, t),
              dispose: () => {
                altar.dispose();
                root.removeFromParent();
              },
            });
          } else {
            const shrine = createShrine(quality);
            root.add(shrine.root);
            mountBuilt({
              root,
              shrine,
              light: shrine.light,
              update: (dt, t) => shrine.update?.(dt, t),
              dispose: () => {
                shrine.dispose();
                root.removeFromParent();
              },
            });
          }
          break;
        }

        case 'terrain': {
          const root = new THREE.Group();
          const owned: Array<{ dispose(): void }> = [];
          const sz = spec.brushSize;
          const half = Math.floor((sz - 1) / 2);
          const tiles: Array<[number, number]> = [];
          for (let dy = 0; dy < sz; dy++) {
            for (let dx = 0; dx < sz; dx++) {
              tiles.push([dx - half, dy - half]);
            }
          }
          // Render biome floor slab beneath non-chasm overlays so water/rubble/dark read accurately
          if (spec.type !== 'chasm') {
            const biomeDef = BIOME_DEFS[spec.biome];
            const fSet = floorSet(floorKindOf('hall', spec.biome), 256);
            const fMat = atlas(fSet.material.clone(), 2);
            const tGeo = new THREE.BoxGeometry(0.99, 0.08, 0.99);
            const floorMesh = new THREE.InstancedMesh(tGeo, fMat, tiles.length);
            const cells = new Float32Array(tiles.length * 2);
            const dummy = new THREE.Object3D();
            const tint = new THREE.Color();
            tiles.forEach(([tx, ty], i) => {
              dummy.position.set(tx, -0.04, ty);
              dummy.updateMatrix();
              floorMesh.setMatrixAt(i, dummy.matrix);
              cells[i * 2] = i % 2;
              cells[i * 2 + 1] = 1 - (Math.floor(i / 2) % 2);
              floorMesh.setColorAt(i, tint.setRGB(biomeDef.floor[0], biomeDef.floor[1], biomeDef.floor[2]));
            });
            tGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
            floorMesh.receiveShadow = true;
            floorMesh.renderOrder = BOARD_RENDER_ORDER;
            owned.push(fMat, tGeo, floorMesh);
            root.add(floorMesh);
          }
          const layer = createTerrainLayer(spec.type, tiles, quality);
          root.add(layer.root);
          if (sz >= 3) root.scale.setScalar(0.72);
          else if (sz === 2) root.scale.setScalar(0.92);
          mountBuilt(
            {
              root,
              light: layer.light,
              update: (dt, t) => layer.update?.(dt, t),
              dispose: () => {
                layer.dispose();
                owned.forEach((o) => o.dispose());
                root.removeFromParent();
              },
            },
            'iso'
          );
          break;
        }

        case 'piece': {
          const root = new THREE.Group();
          if (spec.type === 'barrel') {
            const barrel = createBarrel(quality);
            root.add(barrel.root);
            mountBuilt({ root, barrel, light: barrel.light, update: (dt, t) => barrel.update?.(dt, t), dispose: () => { barrel.dispose(); root.removeFromParent(); } });
          } else if (spec.type === 'chandelier') {
            const chandelier = createChandelier(quality);
            root.add(chandelier.root);
            mountBuilt({ root, chandelier, light: chandelier.light, update: (dt, t) => chandelier.update?.(dt, t), dispose: () => { chandelier.dispose(); root.removeFromParent(); } });
          } else if (spec.type === 'lever') {
            const lever = createLever(quality);
            root.add(lever.root);
            mountBuilt({ root, lever, update: (dt, t) => lever.update?.(dt, t), dispose: () => { lever.dispose(); root.removeFromParent(); } });
          } else if (spec.type === 'statue') {
            const statue = createStatue(quality);
            root.add(statue.root);
            mountBuilt({ root, statue, update: (dt, t) => statue.update?.(dt, t), dispose: () => { statue.dispose(); root.removeFromParent(); } });
          } else if (spec.type === 'bridge') {
            const bridge = createBridge([[-1, 0], [0, 0], [1, 0]], quality);
            bridge.root.scale.setScalar(0.78);
            root.add(bridge.root);
            mountBuilt({ root, bridge, update: (dt, t) => bridge.update?.(dt, t), dispose: () => { bridge.dispose(); root.removeFromParent(); } });
          } else if (spec.type === 'runestone') {
            const sw = createRunestone(quality);
            root.add(sw.root);
            mountBuilt({ root, sw, light: sw.light, update: (dt, t) => sw.update?.(dt, t), dispose: () => { sw.dispose(); root.removeFromParent(); } });
          } else if (spec.type === 'sconce') {
            const owned: Array<{ dispose(): void }> = [];
            addWallFrame(root, false, owned);
            const sw = createSconce(quality);
            // createSconce places bracket at z = -0.5 + WALL_THICKNESS/2; offset +0.5 to sit flush on wall front face
            sw.root.position.set(0, 0, 0.5);
            root.add(sw.root);
            mountBuilt(
              {
                root,
                sw,
                light: sw.light,
                update: (dt, t) => sw.update?.(dt, t),
                dispose: () => {
                  sw.dispose();
                  owned.forEach((o) => o.dispose());
                  root.removeFromParent();
                },
              },
              'front'
            );
          }
          break;
        }

        case 'key': {
          const k = createKey(spec.color, quality);
          k.root.scale.setScalar(1.85);
          k.root.position.y = 0.08;
          const root = new THREE.Group();
          root.add(k.root);
          mountBuilt({
            root,
            light: k.light,
            update: (dt, t) => k.update?.(dt, t),
            dispose: () => {
              k.dispose();
              root.removeFromParent();
            },
          });
          break;
        }

        case 'exit': {
          const st = createStairs();
          const root = new THREE.Group();
          root.add(st.root);
          mountBuilt({
            root,
            light: st.light,
            update: (dt, t) => st.update?.(dt, t),
            dispose: () => {
              st.dispose();
              root.removeFromParent();
            },
          });
          break;
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview unavailable');
      setLoading(false);
    }

    return () => {
      disposeBuilt();
    };
  }, [specKey, quality, variantSeed, cacheEpoch, rebuildKey, npcKind, relicGlow, secretHint, showWalls, webglFailed, disposeBuilt, frameCamera]);

  // Attach/detach Elite Aura + figure rim tint cleanly on monster rig
  useEffect(() => {
    auraRef.current?.dispose();
    auraRef.current = null;
    const rig = builtRef.current?.rig;
    if (!rig || spec.kind !== 'monster') return;
    if (auraTrait === 'none') {
      rig.setTint?.(null, 0);
      return;
    }
    const aura = createEliteAura(auraTrait, quality, 0.34);
    aura.setStrength(0.8);
    rig.root.add(aura.root);
    rig.setTint?.(ELITE_TINT[auraTrait], 0.22);
    auraRef.current = aura;
    return () => {
      aura.dispose();
      auraRef.current = null;
      rig.setTint?.(null, 0);
    };
  }, [auraTrait, spec.kind, specKey, quality, loading]);

  const playClip = (clip: RigAnim) => {
    builtRef.current?.rig?.play(clip);
  };

  const resetView = () => {
    if (builtRef.current) frameCamera(builtRef.current.root, spec.kind === 'door' || (spec.kind === 'piece' && spec.type === 'sconce') ? 'front' : 'iso');
  };

  const renderTools = () => {
    const getB = () => builtRef.current;
    switch (spec.kind) {
      case 'surface':
        return (
          <>
            {spec.target !== 'rock' && (
              <button
                type="button"
                className={`ed-btn ed-btn-sm ${showWalls ? 'is-on' : ''}`}
                onClick={() => setShowWalls((v) => !v)}
              >
                Walls
              </button>
            )}
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => builtRef.current && frameCamera(builtRef.current.root, 'iso')}>
              Iso
            </button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => builtRef.current && frameCamera(builtRef.current.root, 'top')}>
              Top
            </button>
          </>
        );

      case 'shape':
        return (
          <>
            <button
              type="button"
              className={`ed-btn ed-btn-sm ${showWalls ? 'is-on' : ''}`}
              onClick={() => setShowWalls((v) => !v)}
            >
              Walls
            </button>
            <button
              type="button"
              className="ed-btn ed-btn-sm"
              onClick={() => onOpts({ shapeVariant: (opts.shapeVariant + 1) % 4 })}
            >
              Var {opts.shapeVariant + 1}
            </button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => builtRef.current && frameCamera(builtRef.current.root, 'iso')}>
              Iso
            </button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => builtRef.current && frameCamera(builtRef.current.root, 'top')}>
              Top
            </button>
          </>
        );

      case 'door':
        if (spec.preset === 'wood') {
          return (
            <button type="button" className={`ed-btn ed-btn-sm ${doorOpen ? 'is-on' : ''}`} onClick={() => { const n = !doorOpen; setDoorOpen(n); getB()?.door?.setOpen(n); }}>
              {doorOpen ? 'Close' : 'Open'}
            </button>
          );
        }
        if (spec.preset === 'secret') {
          return (
            <>
              <button type="button" className={`ed-btn ed-btn-sm ${doorOpen ? 'is-on' : ''}`} onClick={() => { const n = !doorOpen; setDoorOpen(n); getB()?.door?.setOpen(n); }}>
                {doorOpen ? 'Close' : 'Open'}
              </button>
              <button
                type="button"
                className="ed-btn ed-btn-sm"
                onClick={() => setSecretHint((h) => (h === 'none' ? 'cracks' : h === 'cracks' ? 'draught' : 'none'))}
              >
                Hint: {secretHint}
              </button>
            </>
          );
        }
        if (spec.preset === 'portcullis') {
          return (
            <>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => { setDoorOpen(true); void getB()?.portcullis?.raise(); }}>Raise</button>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => { setDoorOpen(false); void getB()?.portcullis?.lower(); }}>Lower</button>
            </>
          );
        }
        if (spec.preset === 'locked') {
          return (
            <>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => void getB()?.workedDoor?.unlock?.()}>Unlock</button>
              <button type="button" className={`ed-btn ed-btn-sm ${doorOpen ? 'is-on' : ''}`} onClick={() => { const n = !doorOpen; setDoorOpen(n); getB()?.door?.setOpen(n); }}>
                {doorOpen ? 'Close' : 'Open'}
              </button>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => void getB()?.workedDoor?.bash?.()}>Bash</button>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => void getB()?.workedDoor?.smash?.()}>Break</button>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => setRebuildKey((k) => k + 1)}>Reset</button>
              {KEY_COLORS.map((kc) => (
                <button key={kc} type="button" className={`ed-btn ed-btn-sm ${opts.doorLock === kc ? 'is-on' : ''}`} onClick={() => onOpts({ doorLock: kc })}>
                  {kc}
                </button>
              ))}
            </>
          );
        }
        if (spec.preset === 'stuck') {
          return (
            <>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => void getB()?.workedDoor?.bash?.()}>Bash</button>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => void getB()?.workedDoor?.smash?.()}>Break</button>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => setRebuildKey((k) => k + 1)}>Reset</button>
            </>
          );
        }
        if (spec.preset === 'runeSecret') {
          return (
            <button type="button" className={`ed-btn ed-btn-sm ${doorOpen ? 'is-on' : ''}`} onClick={() => { const n = !doorOpen; setDoorOpen(n); getB()?.door?.setOpen(n); }}>
              {doorOpen ? 'Close' : 'Open'}
            </button>
          );
        }
        if (spec.preset === 'rune') {
          return (
            <>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => void getB()?.workedDoor?.unseal?.()}>Unseal</button>
              <button
                type="button"
                className="ed-btn ed-btn-sm"
                onClick={() => {
                  const next = (runeIdx + 1) % RUNE_COLORS.length;
                  setRuneIdx(next);
                  getB()?.workedDoor?.sync({ open: false, found: true } as never, RUNE_COLORS[next]);
                }}
              >
                Pair Color
              </button>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => setRebuildKey((k) => k + 1)}>Reset</button>
            </>
          );
        }
        return (
          <button
            type="button"
            className={`ed-btn ed-btn-sm ${doorOpen ? 'is-on' : ''}`}
            onClick={() => {
              const n = !doorOpen;
              setDoorOpen(n);
              getB()?.workedDoor?.sync({ open: n, found: n } as never);
            }}
          >
            {doorOpen ? 'Hide' : 'Reveal'}
          </button>
        );

      case 'monster':
        return (
          <>
            <button
              type="button"
              className={`ed-btn ed-btn-sm ${walking ? 'is-on' : ''}`}
              onClick={() => { const n = !walking; setWalking(n); getB()?.rig?.setMoving(n); }}
            >
              Walk
            </button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => playClip('attack')}>Atk</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => playClip('shoot')}>Shoot</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => playClip('cast')}>Cast</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => playClip('hit')}>Hit</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => playClip('death')}>Death</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => setRebuildKey((k) => k + 1)}>Reset</button>
            <button
              type="button"
              className={`ed-btn ed-btn-sm ${opts.monsterBoss ? 'is-on' : ''}`}
              onClick={() => onOpts({ monsterBoss: !opts.monsterBoss })}
            >
              Boss
            </button>
            <button
              type="button"
              className={`ed-btn ed-btn-sm ${ringOn ? 'is-on' : ''}`}
              onClick={() => { const n = !ringOn; setRingOn(n); getB()?.rig?.setHighlight(n ? 2 : 0); }}
            >
              Ring
            </button>
            <button
              type="button"
              className={`ed-btn ed-btn-sm ${auraTrait !== 'none' ? 'is-on' : ''}`}
              onClick={() => {
                const list: Array<EliteTrait | 'none'> = ['none', ...ELITE_TRAITS];
                setAuraTrait(list[(list.indexOf(auraTrait) + 1) % list.length]);
              }}
            >
              Aura: {auraTrait}
            </button>
          </>
        );

      case 'start':
        return (
          <>
            <button type="button" className={`ed-btn ed-btn-sm ${walking ? 'is-on' : ''}`} onClick={() => { const n = !walking; setWalking(n); getB()?.rig?.setMoving(n); }}>Walk</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => playClip('attack')}>Atk</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => playClip('shoot')}>Shoot</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => playClip('cast')}>Cast</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => playClip('hit')}>Hit</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => playClip('cheer')}>Cheer</button>
            <button type="button" className={`ed-btn ed-btn-sm ${ringOn ? 'is-on' : ''}`} onClick={() => { const n = !ringOn; setRingOn(n); getB()?.rig?.setHighlight(n ? 1 : 0); }}>Ring</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => setRebuildKey((k) => k + 1)}>Reset</button>
          </>
        );

      case 'companion':
        return (
          <>
            <button type="button" className={`ed-btn ed-btn-sm ${npcKind === 'companion' ? 'is-on' : ''}`} onClick={() => setNpcKind('companion')}>Odo</button>
            <button type="button" className={`ed-btn ed-btn-sm ${npcKind === 'captive' ? 'is-on' : ''}`} onClick={() => setNpcKind('captive')}>Captive</button>
            <button type="button" className={`ed-btn ed-btn-sm ${walking ? 'is-on' : ''}`} onClick={() => { const n = !walking; setWalking(n); getB()?.rig?.setMoving(n); }}>Walk</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => playClip('cheer')}>Cheer</button>
          </>
        );

      case 'chest':
        return (
          <>
            <button type="button" className={`ed-btn ed-btn-sm ${chestOpen ? 'is-on' : ''}`} onClick={() => { const n = !chestOpen; setChestOpen(n); getB()?.chest?.setOpen(n); }}>
              {chestOpen ? 'Close' : 'Open'}
            </button>
            {!spec.chestKind && (
              <button type="button" className={`ed-btn ed-btn-sm ${relicGlow ? 'is-on' : ''}`} onClick={() => setRelicGlow((v) => !v)}>
                Relic Glow
              </button>
            )}
          </>
        );

      case 'furniture':
        return (
          <>
            <button
              type="button"
              className="ed-btn ed-btn-sm"
              onClick={() =>
                onOpts({
                  furnitureW: opts.furnitureH,
                  furnitureH: opts.furnitureW,
                  furnitureRot: ((opts.furnitureRot + 1) % 4) as 0 | 1 | 2 | 3,
                })
              }
            >
              <EdIcon name="rotate" size={11} /> {opts.furnitureRot * 90}°
            </button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => setVariantSeed((s) => (s % 5) + 1)}>
              Var #{variantSeed}
            </button>
            {([[1, 1], [2, 1], [2, 2]] as const).map(([fw, fh]) => (
              <button
                key={`${fw}x${fh}`}
                type="button"
                className={`ed-btn ed-btn-sm ${opts.furnitureW === fw && opts.furnitureH === fh ? 'is-on' : ''}`}
                onClick={() => onOpts({ furnitureW: fw, furnitureH: fh })}
              >
                {fw}×{fh}
              </button>
            ))}
          </>
        );

      case 'prop':
        return spec.type === 'ward_altar' ? (
          <button type="button" className={`ed-btn ed-btn-sm ${altarSealed ? 'is-on' : ''}`} onClick={() => { const n = !altarSealed; setAltarSealed(n); getB()?.altar?.setSealed(n); }}>
            {altarSealed ? 'Unseal' : 'Seal Altar'}
          </button>
        ) : (
          <>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => void getB()?.shrine?.pray()}>Pray</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => setRebuildKey((k) => k + 1)}>Reset</button>
          </>
        );

      case 'piece':
        if (spec.type === 'barrel') {
          return (
            <>
              <button type="button" className={`ed-btn ed-btn-sm ${barrelLit ? 'is-on' : ''}`} onClick={() => { const n = !barrelLit; setBarrelLit(n); getB()?.barrel?.setLit(n); }}>Fuse</button>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => void getB()?.barrel?.explode()}>Explode</button>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => { setBarrelLit(false); getB()?.barrel?.reset(); }}>Reset</button>
            </>
          );
        }
        if (spec.type === 'chandelier') {
          return (
            <>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => void getB()?.chandelier?.fall()}>Fall</button>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => getB()?.chandelier?.reset()}>Reset</button>
            </>
          );
        }
        if (spec.type === 'lever') {
          return (
            <button type="button" className={`ed-btn ed-btn-sm ${leverOn ? 'is-on' : ''}`} onClick={() => { const n = !leverOn; setLeverOn(n); void getB()?.lever?.pull(n); }}>
              {leverOn ? 'Push Back' : 'Pull Lever'}
            </button>
          );
        }
        if (spec.type === 'statue') {
          return (
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => { const d = statueDirRef.current; statueDirRef.current = -d; void getB()?.statue?.slide(d * 0.45, 0); }}>
              Slide
            </button>
          );
        }
        if (spec.type === 'bridge') {
          return (
            <>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => void getB()?.bridge?.cut()}>Cut Rope</button>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => getB()?.bridge?.reset()}>Reset</button>
            </>
          );
        }
        if (spec.type === 'runestone') {
          return (
            <>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => void getB()?.sw?.work()}>Touch</button>
              <button
                type="button"
                className="ed-btn ed-btn-sm"
                onClick={() => {
                  const next = (runeIdx + 1) % RUNE_COLORS.length;
                  setRuneIdx(next);
                  getB()?.sw?.setColor(RUNE_COLORS[next]);
                }}
              >
                Color
              </button>
            </>
          );
        }
        return (
          <>
            <button type="button" className={`ed-btn ed-btn-sm ${sconceFound ? 'is-on' : ''}`} onClick={() => { const n = !sconceFound; setSconceFound(n); getB()?.sw?.setColor(n ? 'found' : ''); }}>Found</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => void getB()?.sw?.work()}>Pull</button>
          </>
        );

      case 'terrain':
        return ([1, 2, 3] as const).map((sz) => (
          <button key={sz} type="button" className={`ed-btn ed-btn-sm ${opts.brushSize === sz ? 'is-on' : ''}`} onClick={() => onOpts({ brushSize: sz })}>
            {sz}×{sz}
          </button>
        ));

      case 'key':
        return KEY_COLORS.map((kc) => (
          <button key={kc} type="button" className={`ed-btn ed-btn-sm ${opts.keyColor === kc ? 'is-on' : ''}`} onClick={() => onOpts({ keyColor: kc })}>
            {kc}
          </button>
        ));

      case 'exit':
        return (
          <>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => builtRef.current && frameCamera(builtRef.current.root, 'iso')}>Iso</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => builtRef.current && frameCamera(builtRef.current.root, 'top')}>Top</button>
          </>
        );

      case 'trap':
        return (
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => setRebuildKey((k) => k + 1)}>
            Reset View
          </button>
        );
    }
  };

  return (
    <div className={`ed-preview ${collapsed ? 'is-collapsed' : ''}`} aria-label={`${spec.title} 3D preview`}>
      {collapsed && (
        <div className="ed-preview-collapsed-bar">
          <span className="ed-preview-name">{spec.title}</span>
          <span className="ed-badge ed-badge-brass" style={{ height: 15, fontSize: 9, padding: '0 5px' }}>
            {spec.badge}
          </span>
          <span style={{ flex: 1 }} />
          <button
            type="button"
            className="ed-preview-ctrl"
            title="Expand 3D preview"
            aria-label="Expand 3D preview"
            onClick={() => setCollapsed(false)}
          >
            <EdIcon name="eye" size={11} />
          </button>
        </div>
      )}
      <div style={{ display: collapsed ? 'none' : undefined }}>
        <div ref={stageRef} className="ed-preview-stage">
          <canvas ref={canvasRef} className="ed-preview-canvas" />
          <div className="ed-preview-hud-left">
            <span className="ed-preview-name">{spec.title}</span>
            <span className="ed-badge ed-badge-brass" style={{ height: 15, fontSize: 9, padding: '0 5px' }}>
              {spec.badge}
            </span>
          </div>
          <div className="ed-preview-hud-right">
            <button
              type="button"
              className={`ed-preview-ctrl ${spin ? 'is-on' : ''}`}
              title="Toggle turntable spin"
              aria-label="Toggle turntable spin"
              onClick={() => setSpin((s) => !s)}
            >
              <EdIcon name="rotate" size={11} />
            </button>
            <button
              type="button"
              className="ed-preview-ctrl"
              title="Reset preview camera"
              aria-label="Reset preview camera"
              onClick={resetView}
            >
              <EdIcon name="fit" size={11} />
            </button>
            <button
              type="button"
              className="ed-preview-ctrl"
              title="Collapse 3D preview"
              aria-label="Collapse 3D preview"
              onClick={() => setCollapsed(true)}
            >
              <EdIcon name="close" size={10} />
            </button>
          </div>
          {(loading || error || webglFailed) && (
            <div className="ed-preview-overlay">{webglFailed ?? error ?? 'Loading model…'}</div>
          )}
        </div>
        <div className="ed-preview-tools">{renderTools()}</div>
      </div>
    </div>
  );
}
