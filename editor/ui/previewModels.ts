// Builds what the model preview shows: the game's own figures, pieces and floors, on one tile.

import * as THREE from 'three';
import { shapeMask } from '../../src/content/delve/roomShapes';
import { folkFigure } from '../../src/content/world/folk';
import type { Biome } from '../../src/engine/types';
import { atlas, floorSet, rockMaterial, wallSet, waterMaterial } from '../../src/render/scene/environ';
import { BIOME_DEFS, ROOM_THEMES, floorKindOf, wallScaleOf, wallStyleOf, type RoomTheme } from '../../src/render/biomes';
import { wallMaterial } from '../../src/render/materials';
import { createCaptiveRig, createCompanionRig, createFolkRig, createHeroRig, createMonsterRig, createTraderRig, loadFigures, monsterFigures } from '../../src/render/models';
import { createChestKind } from '../../src/render/models/treasure';
import { createKey, createRunestone, createSconce, createSecretSign, createWorkedDoor, type SwitchPiece, type WorkedDoor } from '../../src/render/models/doorworks';
import { createFurniture } from '../../src/render/models/furniture';
import { createScenery, loadScenery } from '../../src/render/models/scenery';
import { createLookDoor } from '../../src/render/models/sceneryDoors';
import { createPortcullis, createShrine, type PortcullisProp, type ShrineProp } from '../../src/render/models/furnishPieces';
import { BOARD_RENDER_ORDER } from '../../src/render/models/kit';
import { createAltar, createChest, createDoor, createStairs, createTrap } from '../../src/render/models/props';
import { createBarrel, type BarrelProp } from '../../src/render/models/barrel';
import { createBridge, type BridgeProp } from '../../src/render/models/bridge';
import { createChandelier, type ChandelierProp } from '../../src/render/models/chandelier';
import { createLever, type LeverProp } from '../../src/render/models/lever';
import { createStatue, type StatueProp } from '../../src/render/models/statue';
import { building, BUILDING_MATS } from '../../src/render/models/buildings';
import { createWaymark } from '../../src/render/models/waymark';
import { createTerrainLayer } from '../../src/render/models/terrainTiles';
import { WALL_HEIGHT, WALL_THICKNESS, type AltarProp, type ChestProp, type DoorProp, type Prop, type Quality, type Rig } from '../../src/render/types';
import { placeOf } from '../core/looks';
import { ownModel } from '../../src/content/scenery';
import { isOpenAir, type PreviewSpec } from '../runtime/previewCatalog';

/** A model on show, and the parts the preview's buttons work. */
export interface BuiltPreview extends Prop {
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
}

/** What the preview's own buttons change in the model. */
export interface PreviewLook {
  quality: Quality;
  variant: number;
  npc: 'companion' | 'captive';
  relicGlow: boolean;
  secretHint: 'none' | 'cracks' | 'draught';
  walls: boolean;
}

type Owned = Array<{ dispose(): void }>;

/** One group holding the props, with whatever else was made for them. */
function group(props: Prop[], handles: Partial<BuiltPreview> = {}, root = new THREE.Group(), owned: Owned = []): BuiltPreview {
  for (const p of props) root.add(p.root);
  return {
    light: props.find((p) => p.light)?.light,
    ...handles,
    root,
    update: (dt, t) => props.forEach((p) => p.update?.(dt, t)),
    dispose() {
      [...props, ...owned].forEach((o) => o.dispose());
      root.removeFromParent();
    },
  };
}

async function figure(id: ReturnType<typeof monsterFigures>[number], create: () => Rig): Promise<BuiltPreview> {
  await loadFigures([id]);
  const rig = create();
  const root = new THREE.Group();
  root.add(rig.root);
  return {
    root,
    rig,
    update: (dt, t) => rig.update(dt, t),
    dispose() {
      rig.root.removeFromParent();
      rig.dispose();
      root.removeFromParent();
    },
  };
}

function mesh(parent: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): void {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
}

/** A stone wall to hang a sconce on, or with the gap a door stands in. */
function addWallFrame(parent: THREE.Group, withGap: boolean, owned: Owned): void {
  for (const [x0, x1] of withGap ? [[-1.12, -0.46], [0.46, 1.12]] : [[-0.95, 0.95]]) {
    const geo = new THREE.BoxGeometry(x1 - x0, WALL_HEIGHT, WALL_THICKNESS);
    owned.push(geo);
    mesh(parent, geo, wallMaterial(), (x0 + x1) / 2, WALL_HEIGHT / 2, 0);
  }
}

/** Floor slabs with the game's own stones: their tops at `top`, centred on (ox, oy). */
function addFloor(parent: THREE.Group, biome: Biome, theme: RoomTheme, tiles: Array<[number, number]>, ox: number, oy: number, top: number, thick: number, owned: Owned, kind = floorKindOf(theme, biome)): THREE.InstancedMesh {
  const set = floorSet(kind, 256);
  const mat = atlas(set.material.clone(), 2);
  const geo = new THREE.BoxGeometry(0.99, thick, 0.99);
  const floor = new THREE.InstancedMesh(geo, mat, tiles.length);
  owned.push(mat, geo, floor);
  const cells = new Float32Array(tiles.length * 2);
  const at = new THREE.Object3D();
  const tint = new THREE.Color();
  const [r, g, b] = BIOME_DEFS[biome].floor;
  tiles.forEach(([x, y], i) => {
    at.position.set(x - ox, top - thick / 2, y - oy);
    at.rotation.set(0, set.turn ? ((x * 5 + y * 3) & 3) * (Math.PI / 2) : 0, 0);
    at.updateMatrix();
    floor.setMatrixAt(i, at.matrix);
    const cell = set.checker ? ((x + y) & 1) * 2 + (x & 1) : (x + y * 3) & 3;
    cells[i * 2] = cell % 2;
    cells[i * 2 + 1] = 1 - Math.floor(cell / 2);
    const tone = 0.94 + (i % 3) * 0.05;
    floor.setColorAt(i, tint.setRGB(r * tone, g * tone, b * tone));
  });
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
  floor.castShadow = floor.receiveShadow = true;
  parent.add(floor);
  return floor;
}

function addWater(parent: THREE.Group, w: number, h: number, y: number, owned: Owned): void {
  const geo = new THREE.PlaneGeometry(w, h);
  geo.rotateX(-Math.PI / 2);
  owned.push(geo);
  const water = new THREE.Mesh(geo, waterMaterial());
  water.position.y = y;
  parent.add(water);
}

function rockPreview(biome: Biome): BuiltPreview {
  const root = new THREE.Group();
  const owned: Owned = [];
  const def = BIOME_DEFS[biome];
  const rock = rockMaterial(def.rock, def.rockGlow);
  for (const [x, z, w, h, d] of [[-0.44, -0.44, 0.88, 0.72, 0.88], [0.44, -0.42, 0.82, 0.56, 0.82], [-0.4, 0.44, 0.8, 0.48, 0.8], [0.42, 0.4, 0.84, 0.8, 0.84]]) {
    const geo = new THREE.BoxGeometry(w, h, d);
    owned.push(geo);
    mesh(root, geo, rock, x, h / 2, z);
  }
  const base = new THREE.BoxGeometry(1.78, 0.08, 1.78);
  const baseMat = new THREE.MeshStandardMaterial({ color: def.trim, roughness: 0.9 });
  owned.push(base, baseMat);
  mesh(root, base, baseMat, 0, 0.04, 0);
  return group([], {}, root, owned);
}

/** Four floor tiles of a room or corridor, and its walls on two sides. */
function surfacePreview(biome: Biome, theme: RoomTheme, walls: boolean, path = false): BuiltPreview {
  const root = new THREE.Group();
  const owned: Owned = [];
  const def = BIOME_DEFS[biome];
  addFloor(root, biome, theme, [[0, 0], [1, 0], [0, 1], [1, 1]], 0.5, 0.5, 0.1, 0.1, owned, path ? def.open?.trail : undefined);
  if (ROOM_THEMES[theme].water) addWater(root, 1.96, 1.96, 0.118, owned);
  if (walls) {
    const h = WALL_HEIGHT * wallScaleOf(biome);
    const wall = wallSet(wallStyleOf(theme, biome), def.stone, 256);
    const cap = new THREE.MeshStandardMaterial({ color: def.trim, roughness: 0.85 });
    const north = new THREE.BoxGeometry(2 + WALL_THICKNESS, h, WALL_THICKNESS);
    const west = new THREE.BoxGeometry(WALL_THICKNESS, h, 2);
    const northCap = new THREE.BoxGeometry(2 + WALL_THICKNESS + 0.03, 0.05, WALL_THICKNESS + 0.03);
    const westCap = new THREE.BoxGeometry(WALL_THICKNESS + 0.03, 0.05, 2 + 0.03);
    owned.push(cap, north, west, northCap, westCap);
    mesh(root, north, wall, 0, 0.1 + h / 2, -1);
    mesh(root, west, wall, -1, 0.1 + h / 2, 0);
    mesh(root, northCap, cap, 0, 0.12 + h, -1);
    mesh(root, westCap, cap, -1, 0.12 + h, 0);
  }
  // A warm light for forge rooms, so that the glowing joints show
  const light = theme === 'forge' || biome === 'forge' ? { position: new THREE.Vector3(0, 0.85, 0), color: 0xff8030, intensity: 1.2, flicker: 0.25 } : undefined;
  return group([], { light }, root, owned);
}

/** A whole room of the shape tool, made small. */
function shapePreview(spec: Extract<PreviewSpec, { kind: 'shape' }>, walls: boolean): BuiltPreview {
  const { biome, theme, w, h } = spec;
  const root = new THREE.Group();
  const owned: Owned = [];
  const mask = shapeMask(spec.shape, w, h, spec.variant);
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  const tiles: Array<[number, number]> = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) tiles.push([x, y]);
  const ox = (w - 1) / 2;
  const oy = (h - 1) / 2;
  if (tiles.length) {
    addFloor(root, biome, theme, tiles, ox, oy, 0.12, 0.12, owned);
    if (ROOM_THEMES[theme].water) addWater(root, w, h, 0.135, owned);
    if (walls) {
      const mat = wallSet(wallStyleOf(theme, biome), BIOME_DEFS[biome].stone, 256);
      const high = WALL_HEIGHT * wallScaleOf(biome);
      const alongX = new THREE.BoxGeometry(1.04, high, 0.12);
      const alongZ = new THREE.BoxGeometry(0.12, high, 1.04);
      owned.push(alongX, alongZ);
      for (const [x, y] of tiles)
        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]])
          if (!on(x + dx, y + dy)) mesh(root, dx ? alongZ : alongX, mat, x - ox + dx / 2, 0.12 + high / 2, y - oy + dy / 2);
    }
  }
  root.scale.setScalar(Math.min(0.42, 2.15 / Math.max(w, h, 1)));
  return group([], {}, root, owned);
}

function doorPreview({ preset, lock, look }: Extract<PreviewSpec, { kind: 'door' }>, { quality, secretHint }: PreviewLook): BuiltPreview {
  const root = new THREE.Group();
  const owned: Owned = [];
  // Between two walls: a secret slab alone would flicker against nothing
  addWallFrame(root, true, owned);
  if (preset === 'portcullis') {
    const portcullis = createPortcullis(quality);
    return group([portcullis], { portcullis }, root, owned);
  }
  const kind = {
    lock: preset === 'locked' ? lock : undefined,
    stuck: preset === 'stuck' || undefined,
    rune: preset === 'rune' || preset === 'runeSecret' || undefined,
    secret: preset === 'secret' || preset === 'illusory' || preset === 'runeSecret',
    illusory: preset === 'illusory' || undefined,
  };
  const workedDoor = createLookDoor(kind, look, quality) ?? (preset === 'wood' || preset === 'secret' ? null : createWorkedDoor(kind, quality));
  // As in the game's furnish.ts: a secret rune door has no worked model and looks like any secret door
  const door = workedDoor ?? createDoor(preset !== 'wood', quality);
  const signs = preset === 'secret' && secretHint !== 'none' ? [createSecretSign(secretHint, quality)] : [];
  return group([door, ...signs], { door, workedDoor: workedDoor ?? undefined }, root, owned);
}

function terrainPreview(spec: Extract<PreviewSpec, { kind: 'terrain' }>, quality: Quality): BuiltPreview {
  const root = new THREE.Group();
  const owned: Owned = [];
  const size = spec.brushSize;
  const half = Math.floor((size - 1) / 2);
  const tiles = Array.from({ length: size * size }, (_, i): [number, number] => [(i % size) - half, Math.floor(i / size) - half]);
  if (spec.type !== 'chasm') addFloor(root, spec.biome, 'hall', tiles, 0, 0, 0, 0.08, owned).renderOrder = BOARD_RENDER_ORDER;
  root.scale.setScalar([1, 0.92, 0.72][size - 1]);
  return group([createTerrainLayer(spec.type, tiles, quality)], {}, root, owned);
}

function piecePreview(type: Extract<PreviewSpec, { kind: 'piece' }>['type'], quality: Quality): BuiltPreview {
  switch (type) {
    case 'barrel': {
      const barrel = createBarrel(quality);
      return group([barrel], { barrel });
    }
    case 'chandelier': {
      const chandelier = createChandelier(quality);
      return group([chandelier], { chandelier });
    }
    case 'lever': {
      const lever = createLever(quality);
      return group([lever], { lever });
    }
    case 'statue': {
      const statue = createStatue(quality);
      return group([statue], { statue });
    }
    case 'bridge': {
      const bridge = createBridge([[-1, 0], [0, 0], [1, 0]], quality);
      bridge.root.scale.setScalar(0.78);
      return group([bridge], { bridge });
    }
    case 'runestone': {
      const sw = createRunestone(quality);
      return group([sw], { sw });
    }
    case 'sconce': {
      const root = new THREE.Group();
      const owned: Owned = [];
      addWallFrame(root, false, owned);
      const sw = createSconce(quality);
      // The game hangs it on the wall behind its tile: bring that wall to the middle
      sw.root.position.set(0, 0, 0.5);
      return group([sw], { sw }, root, owned);
    }
    default:
      return group([createScenery(ownModel(type), quality) ?? createLever(quality)]);
  }
}

/** A house or a stone as the open-air boards build it, made small if its plot is wide. */
function sceneryPreview(def: Extract<PreviewSpec, { kind: 'scenery' }>['def'], seed: number): BuiltPreview {
  const root = new THREE.Group();
  const { parts, lights } = building(def, seed);
  for (const [mat, geo] of parts) mesh(root, geo, BUILDING_MATS[mat](), 0, 0, 0);
  const size = Math.min(1, 2.4 / Math.max(def.w, def.h));
  root.scale.setScalar(size);
  const [l] = lights;
  const light = l && { position: new THREE.Vector3(l.x, l.y, l.z).multiplyScalar(size), color: l.color, intensity: l.intensity * 0.5, flicker: l.fire ? 0.3 : 0 };
  return group([], { light }, root, [...parts.values()]);
}

/** What `make` builds, once the scenery model `look` is there (none: at once). */
const withModel = (look: string | undefined, make: () => BuiltPreview): BuiltPreview | Promise<BuiltPreview> => (look ? loadScenery([look]).then(make) : make());

/** Figures and scenery come from files: only they are waited for. */
export function buildPreview(spec: PreviewSpec, look: PreviewLook): BuiltPreview | Promise<BuiltPreview> {
  const { quality } = look;
  switch (spec.kind) {
    case 'surface':
      // no walls stand about open ground
      return spec.target === 'rock' ? rockPreview(spec.biome) : surfacePreview(spec.biome, spec.target === 'room' ? spec.theme : 'corridor', look.walls && !isOpenAir(spec.biome), spec.target === 'path');
    case 'shape':
      return shapePreview(spec, look.walls);
    case 'door':
      return withModel(spec.look, () => doorPreview(spec, look));
    case 'monster':
      // Its own figure comes first; those of whatever it calls are not needed here
      return figure(monsterFigures(spec.type)[0], () => createMonsterRig(spec.type, { seed: look.variant, quality, boss: spec.boss }));
    case 'start':
      return figure(spec.hero, () => createHeroRig(spec.hero, { seed: 1, quality }));
    case 'trader':
      return figure(spec.trader, () => createTraderRig(spec.trader, { seed: 1, quality }));
    case 'folk':
      return figure(folkFigure(spec.folk), () => createFolkRig(spec.folk, { seed: 1, quality }));
    case 'scenery':
      return sceneryPreview(spec.def, look.variant);
    case 'companion':
      return figure(look.npc, () => (look.npc === 'captive' ? createCaptiveRig : createCompanionRig)({ seed: 1, quality }));
    case 'chest': {
      const chest = spec.chestKind ? createChestKind(spec.chestKind, quality) : createChest(look.relicGlow, quality);
      return group([chest], { chest });
    }
    case 'furniture': {
      // As in the game's furnish.ts: an odd turn swaps width and depth
      const odd = spec.rot % 2 === 1;
      return withModel(spec.look, () => {
        const f = createScenery(spec.look, quality) ?? createFurniture(spec.type, odd ? spec.h : spec.w, odd ? spec.w : spec.h, look.variant, quality);
        f.root.rotation.y = -spec.rot * (Math.PI / 2);
        return group([f]);
      });
    }
    case 'decor':
      return withModel(spec.look, () => {
        const root = new THREE.Group();
        const owned: Owned = [];
        const wall = placeOf(spec.look) === 'wall';
        if (wall) addWallFrame(root, false, owned);
        const piece = createScenery(spec.look, quality);
        // (the wall stands in the middle, its face half its thickness out)
        if (wall) piece?.root.position.set(0, 0, WALL_THICKNESS / 2);
        else if (piece) piece.root.rotation.y = -spec.rot * (Math.PI / 2);
        return group(piece ? [piece] : [], {}, root, owned);
      });
    case 'trap':
      return withModel(spec.look ?? ownModel(spec.type), () => group([createScenery(spec.look ?? ownModel(spec.type), quality) ?? createTrap(spec.type)]));
    case 'prop': {
      if (spec.type === 'ward_altar') {
        const altar = createAltar();
        return group([altar], { altar });
      }
      const shrine = createShrine(quality);
      return group([shrine], { shrine });
    }
    case 'terrain':
      return terrainPreview(spec, quality);
    case 'piece':
      return withModel(ownModel(spec.type), () => piecePreview(spec.type, quality));
    case 'key': {
      const key = createKey(spec.color, quality);
      key.root.scale.setScalar(1.85);
      key.root.position.y = 0.08;
      return group([key]);
    }
    case 'exit':
      return group([spec.open ? createWaymark() : createStairs()]);
  }
}
