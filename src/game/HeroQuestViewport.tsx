import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BOARD_COLS,
  BOARD_ROWS,
  ROOM_RECTS,
  getRoomAt,
} from './quests';
import {
  createBoardTexture,
  createContactShadowTexture,
  createWoodTableTexture,
} from './textures';
import {
  createChestModel,
  createCompanionModel,
  createDoorModel,
  createFurnitureModel,
  createHeroModel,
  createMonsterModel,
  createPitTrapModel,
} from './models';
import {
  ActionMode,
  CameraPreset,
  Chest,
  Companion,
  Door,
  Furniture,
  Hero,
  Monster,
  Trap,
} from './types';

export interface ViewportProps {
  questId: string;
  stairway: { x: number; y: number };
  heroes: Hero[];
  activeHeroId: string;
  monsters: Monster[];
  doors: Door[];
  chests: Chest[];
  furniture: Furniture[];
  traps: Trap[];
  companion: Companion | null;
  revealedRooms: number[];
  reachablePaths: Map<string, Array<{ x: number; y: number }>>;
  actionMode: ActionMode;
  validAttackTargetIds: string[];
  validSpellTargetIds: string[];
  validDoorIds: string[];
  cameraPreset: CameraPreset;
  cameraNonce: number;
  onTileClick: (x: number, y: number) => void;
  onDoorClick: (doorId: string) => void;
  onMonsterClick: (monsterId: string) => void;
  onHeroClick: (heroId: string) => void;
  onChestClick: (chestId: string) => void;
  onUserOrbit?: () => void;
}

function tileToWorld(gx: number, gy: number): { x: number; z: number } {
  return {
    x: gx - (BOARD_COLS - 1) / 2,
    z: gy - (BOARD_ROWS - 1) / 2,
  };
}

function worldToTile(wx: number, wz: number): { x: number; y: number } | null {
  const gx = Math.round(wx + (BOARD_COLS - 1) / 2);
  const gy = Math.round(wz + (BOARD_ROWS - 1) / 2);
  if (gx < 0 || gx >= BOARD_COLS || gy < 0 || gy >= BOARD_ROWS) return null;
  return { x: gx, y: gy };
}

// Pre-allocated math helpers outside render loop
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();

export function HeroQuestViewport(props: ViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const latestProps = useRef(props);
  latestProps.current = props;

  // Store scene entity maps inside a ref so state syncs never recreate WebGL
  const runtimeRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    shadowTex: THREE.Texture;
    boardMesh: THREE.Mesh;
    boardMat: THREE.MeshStandardMaterial;
    wallsGroup: THREE.Group;
    heroMeshes: Map<string, THREE.Group>;
    monsterMeshes: Map<string, THREE.Group>;
    doorMeshes: Map<string, { group: THREE.Group; leafPivot: THREE.Group }>;
    chestMeshes: Map<string, { group: THREE.Group; lidPivot: THREE.Group }>;
    furnitureMeshes: Map<string, THREE.Group>;
    trapMeshes: Map<string, THREE.Group>;
    companionMesh: THREE.Group | null;
    shroudMeshes: Map<number, THREE.Mesh>;
    reachInstanced: THREE.InstancedMesh;
    pathInstanced: THREE.InstancedMesh;
    targetRing: THREE.Mesh;
    activeHalo: THREE.Mesh;
    hoverTileMesh: THREE.Mesh;
    cameraTransition: {
      active: boolean;
      pos: THREE.Vector3;
      target: THREE.Vector3;
    };
    syncSceneData: () => void;
    applyCameraPreset: (preset: CameraPreset) => void;
    lastQuestId: string;
    hoveredTile: { x: number; y: number } | null;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Software WebGL detection
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is unavailable in this browser context.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL rendering context was paused.');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // 2. Scene, Camera, Environment, Fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d0c0b);
    scene.fog = new THREE.FogExp2(0x0d0c0b, 0.015);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.2,
      120
    );
    camera.position.set(-2, 16.5, 16.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 6;
    controls.maxDistance = 36;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.target.set(-1, 0, -1);
    controls.update();

    // 3. Three-point Warm/Cool Studio + Torch Lighting
    const hemi = new THREE.HemisphereLight(0x88a8d4, 0x2b1e14, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe6bd, 2.25);
    keyLight.position.set(11, 22, 13);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 52;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 13;
    keyLight.shadow.camera.bottom = -13;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x6b8cae, 0.85);
    rimLight.position.set(-14, 12, -14);
    scene.add(rimLight);

    // Subtle warm tabletop torch sconces (no shadow casting to stay <= 3 shadow casters)
    const torch1 = new THREE.PointLight(0xff9c4a, 1.4, 22, 1.5);
    torch1.position.set(-13.5, 3.2, -9.5);
    const torch2 = new THREE.PointLight(0xff9c4a, 1.4, 22, 1.5);
    torch2.position.set(13.5, 3.2, 9.5);
    scene.add(torch1, torch2);

    // 4. Wood Table & Game Board Slab
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const woodTex = createWoodTableTexture(maxAniso);
    const tableMesh = new THREE.Mesh(
      new THREE.BoxGeometry(38, 0.8, 28),
      new THREE.MeshStandardMaterial({
        map: woodTex,
        roughness: 0.48,
        metalness: 0.06,
      })
    );
    tableMesh.position.y = -0.82;
    tableMesh.receiveShadow = true;
    scene.add(tableMesh);

    const boardTex = createBoardTexture(latestProps.current.stairway, maxAniso);
    const boardMat = new THREE.MeshStandardMaterial({
      map: boardTex,
      roughness: 0.82,
      metalness: 0.04,
    });
    const boardFrameMat = new THREE.MeshStandardMaterial({
      color: 0x241911,
      roughness: 0.65,
      metalness: 0.12,
    });
    const boardGeo = new THREE.BoxGeometry(BOARD_COLS, 0.4, BOARD_ROWS);
    const boardMesh = new THREE.Mesh(boardGeo, [
      boardFrameMat,
      boardFrameMat,
      boardMat, // Top face (+Y)
      boardFrameMat,
      boardFrameMat,
      boardFrameMat,
    ]);
    boardMesh.position.y = -0.2;
    boardMesh.receiveShadow = true;
    boardMesh.castShadow = true;
    scene.add(boardMesh);

    // Brass trim border around the board
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xb08a4f,
      metalness: 0.78,
      roughness: 0.32,
    });
    const trimN = new THREE.Mesh(new THREE.BoxGeometry(BOARD_COLS + 0.32, 0.42, 0.16), trimMat);
    trimN.position.set(0, -0.2, -BOARD_ROWS / 2 - 0.08);
    const trimS = trimN.clone();
    trimS.position.z = BOARD_ROWS / 2 + 0.08;
    const trimW = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, BOARD_ROWS), trimMat);
    trimW.position.set(-BOARD_COLS / 2 - 0.08, -0.2, 0);
    const trimE = trimW.clone();
    trimE.position.x = BOARD_COLS / 2 + 0.08;
    scene.add(trimN, trimS, trimW, trimE);

    // Invisible ground raycast plane
    const rayPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(BOARD_COLS, BOARD_ROWS),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    rayPlane.rotation.x = -Math.PI / 2;
    rayPlane.position.y = 0.01;
    scene.add(rayPlane);

    const wallsGroup = new THREE.Group();
    scene.add(wallsGroup);

    // Shroud planes per room (Fog of War)
    const shroudMeshes = new Map<number, THREE.Mesh>();
    for (const r of ROOM_RECTS) {
      const rw = r.x2 - r.x1 + 1;
      const rd = r.y2 - r.y1 + 1;
      const cx = (r.x1 + r.x2) / 2 - (BOARD_COLS - 1) / 2;
      const cz = (r.y1 + r.y2) / 2 - (BOARD_ROWS - 1) / 2;
      const sGeo = new THREE.BoxGeometry(rw - 0.06, 0.08, rd - 0.06);
      const sMat = new THREE.MeshStandardMaterial({
        color: 0x151311,
        roughness: 0.94,
        metalness: 0.04,
        transparent: true,
        opacity: 0.88,
      });
      const sMesh = new THREE.Mesh(sGeo, sMat);
      sMesh.position.set(cx, 0.44, cz);
      sMesh.receiveShadow = true;
      scene.add(sMesh);
      shroudMeshes.set(r.id, sMesh);
    }

    // Highlight instanced meshes for reachable tiles & hover path
    const reachGeo = new THREE.PlaneGeometry(0.86, 0.86);
    reachGeo.rotateX(-Math.PI / 2);
    const reachMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const reachInstanced = new THREE.InstancedMesh(reachGeo, reachMat, BOARD_COLS * BOARD_ROWS);
    reachInstanced.count = 0;
    reachInstanced.frustumCulled = false;
    scene.add(reachInstanced);

    const pathGeo = new THREE.CircleGeometry(0.18, 16);
    pathGeo.rotateX(-Math.PI / 2);
    const pathMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const pathInstanced = new THREE.InstancedMesh(pathGeo, pathMat, 64);
    pathInstanced.count = 0;
    pathInstanced.frustumCulled = false;
    scene.add(pathInstanced);

    const activeHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.39, 0.48, 28),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      })
    );
    activeHalo.rotation.x = -Math.PI / 2;
    activeHalo.position.y = 0.025;
    scene.add(activeHalo);

    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.49, 28),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.position.y = 0.028;
    targetRing.visible = false;
    scene.add(targetRing);

    const hoverTileMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.36, 0.44, 4),
      new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      })
    );
    hoverTileMesh.rotation.x = -Math.PI / 2;
    hoverTileMesh.rotation.z = Math.PI / 4;
    hoverTileMesh.position.y = 0.024;
    hoverTileMesh.visible = false;
    scene.add(hoverTileMesh);

    const shadowTex = createContactShadowTexture();

    const heroMeshes = new Map<string, THREE.Group>();
    const monsterMeshes = new Map<string, THREE.Group>();
    const doorMeshes = new Map<string, { group: THREE.Group; leafPivot: THREE.Group }>();
    const chestMeshes = new Map<string, { group: THREE.Group; lidPivot: THREE.Group }>();
    const furnitureMeshes = new Map<string, THREE.Group>();
    const trapMeshes = new Map<string, THREE.Group>();

    const rebuildWalls = (doors: Door[]) => {
      while (wallsGroup.children.length > 0) {
        const c = wallsGroup.children[0] as THREE.Mesh;
        c.geometry?.dispose();
        wallsGroup.remove(c);
      }

      const wallMat = new THREE.MeshStandardMaterial({
        color: 0x625a50,
        roughness: 0.88,
        metalness: 0.05,
      });

      const segments: Array<{ x: number; z: number; rotY: number }> = [];
      const hasDoorAt = (x1: number, y1: number, x2: number, y2: number) =>
        doors.some(
          (d) =>
            (d.x1 === x1 && d.y1 === y1 && d.x2 === x2 && d.y2 === y2) ||
            (d.x1 === x2 && d.y1 === y2 && d.x2 === x1 && d.y2 === y1)
        );

      for (let y = 0; y < BOARD_ROWS; y++) {
        for (let x = 0; x < BOARD_COLS; x++) {
          const r1 = getRoomAt(x, y);
          // Check east neighbor
          if (x + 1 < BOARD_COLS) {
            const r2 = getRoomAt(x + 1, y);
            if (r1 !== r2 && !hasDoorAt(x, y, x + 1, y)) {
              const p1 = tileToWorld(x, y);
              segments.push({ x: p1.x + 0.5, z: p1.z, rotY: Math.PI / 2 });
            }
          }
          // Check south neighbor
          if (y + 1 < BOARD_ROWS) {
            const r2 = getRoomAt(x, y + 1);
            if (r1 !== r2 && !hasDoorAt(x, y, x, y + 1)) {
              const p1 = tileToWorld(x, y);
              segments.push({ x: p1.x, z: p1.z + 0.5, rotY: 0 });
            }
          }
        }
      }

      if (segments.length > 0) {
        const wallGeo = new THREE.BoxGeometry(1.04, 0.48, 0.11);
        const inst = new THREE.InstancedMesh(wallGeo, wallMat, segments.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        const dummy = new THREE.Object3D();
        segments.forEach((s, i) => {
          dummy.position.set(s.x, 0.24, s.z);
          dummy.rotation.set(0, s.rotY, 0);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        });
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        wallsGroup.add(inst);
      }
    };

    const cameraTransition = {
      active: false,
      pos: new THREE.Vector3(),
      target: new THREE.Vector3(),
    };

    const applyCameraPreset = (preset: CameraPreset) => {
      const p = latestProps.current;
      const activeHero = p.heroes.find((h) => h.id === p.activeHeroId) ?? p.heroes[0];
      if (preset === 'tabletop') {
        cameraTransition.pos.set(-1.5, 16.5, 16.5);
        cameraTransition.target.set(-0.5, 0, -0.5);
      } else if (preset === 'isometric') {
        cameraTransition.pos.set(14, 15, 14);
        cameraTransition.target.set(0, 0, 0);
      } else if (preset === 'topdown') {
        cameraTransition.pos.set(0, 23, 2.5);
        cameraTransition.target.set(0, 0, 0);
      } else if (preset === 'follow' && activeHero) {
        const w = tileToWorld(activeHero.x, activeHero.y);
        cameraTransition.pos.set(w.x - 1.5, 9.2, w.z + 8.5);
        cameraTransition.target.set(w.x, 0.3, w.z);
      }
      cameraTransition.active = true;
    };

    controls.addEventListener('start', () => {
      cameraTransition.active = false;
      latestProps.current.onUserOrbit?.();
    });

    const clearGroupMap = (map: Map<string, THREE.Group>) => {
      map.forEach((g) => scene.remove(g));
      map.clear();
    };

    const syncSceneData = () => {
      const p = latestProps.current;
      const rt = runtimeRef.current;
      if (!rt) return;

      // Full rebuild when quest changes
      if (rt.lastQuestId !== p.questId) {
        rt.lastQuestId = p.questId;
        clearGroupMap(heroMeshes);
        clearGroupMap(monsterMeshes);
        doorMeshes.forEach((d) => scene.remove(d.group));
        doorMeshes.clear();
        chestMeshes.forEach((c) => scene.remove(c.group));
        chestMeshes.clear();
        clearGroupMap(furnitureMeshes);
        clearGroupMap(trapMeshes);
        if (rt.companionMesh) {
          scene.remove(rt.companionMesh);
          rt.companionMesh = null;
        }

        // Update board stairway texture
        const nextTex = createBoardTexture(p.stairway, maxAniso);
        boardMat.map?.dispose();
        boardMat.map = nextTex;
        boardMat.needsUpdate = true;

        rebuildWalls(p.doors);
      }

      // Sync Heroes
      p.heroes.forEach((h) => {
        let g = heroMeshes.get(h.id);
        if (!g) {
          g = createHeroModel(h.heroClass, shadowTex);
          const pos = tileToWorld(h.x, h.y);
          g.position.set(pos.x, 0, pos.z);
          g.userData = { kind: 'hero', id: h.id };
          scene.add(g);
          heroMeshes.set(h.id, g);
        }
        g.visible = h.alive && !h.escaped;
      });

      // Sync Monsters
      p.monsters.forEach((m) => {
        let g = monsterMeshes.get(m.id);
        if (!g) {
          g = createMonsterModel(m.type, shadowTex);
          const pos = tileToWorld(m.x, m.y);
          g.position.set(pos.x, 0, pos.z);
          g.userData = { kind: 'monster', id: m.id };
          scene.add(g);
          monsterMeshes.set(m.id, g);
        }
        g.visible = m.alive && m.revealed;
      });

      // Sync Companion (Sir Ragnar)
      if (p.companion) {
        if (!rt.companionMesh) {
          const cm = createCompanionModel(shadowTex);
          const pos = tileToWorld(p.companion.x, p.companion.y);
          cm.position.set(pos.x, 0, pos.z);
          scene.add(cm);
          rt.companionMesh = cm;
        }
        rt.companionMesh.visible = p.companion.revealed && !p.companion.rescued;
      }

      // Sync Doors
      p.doors.forEach((d) => {
        let entry = doorMeshes.get(d.id);
        if (!entry) {
          entry = createDoorModel(d.isSecret);
          const p1 = tileToWorld(d.x1, d.y1);
          const p2 = tileToWorld(d.x2, d.y2);
          entry.group.position.set((p1.x + p2.x) / 2, 0, (p1.z + p2.z) / 2);
          if (d.x1 !== d.x2) {
            entry.group.rotation.y = Math.PI / 2;
          }
          entry.group.userData = { kind: 'door', id: d.id };
          entry.group.traverse((child) => {
            child.userData = { kind: 'door', id: d.id };
          });
          scene.add(entry.group);
          doorMeshes.set(d.id, entry);
        }
        entry.group.visible = !d.isSecret || Boolean(d.discovered);
      });

      // Sync Chests
      p.chests.forEach((c) => {
        let entry = chestMeshes.get(c.id);
        if (!entry) {
          entry = createChestModel();
          const pos = tileToWorld(c.x, c.y);
          entry.group.position.set(pos.x, 0, pos.z);
          entry.group.traverse((child) => {
            child.userData = { kind: 'chest', id: c.id };
          });
          scene.add(entry.group);
          chestMeshes.set(c.id, entry);
        }
        entry.group.visible = c.revealed;
      });

      // Sync Furniture
      p.furniture.forEach((f) => {
        let g = furnitureMeshes.get(f.id);
        if (!g) {
          g = createFurnitureModel(f.type, f.width, f.depth);
          const cx = f.x + (f.width - 1) / 2 - (BOARD_COLS - 1) / 2;
          const cz = f.y + (f.depth - 1) / 2 - (BOARD_ROWS - 1) / 2;
          g.position.set(cx, 0, cz);
          g.rotation.y = (f.rotation * Math.PI) / 2;
          scene.add(g);
          furnitureMeshes.set(f.id, g);
        }
        g.visible = f.revealed;
      });

      // Sync Traps
      p.traps.forEach((t) => {
        let g = trapMeshes.get(t.id);
        if (!g) {
          g = createPitTrapModel();
          const pos = tileToWorld(t.x, t.y);
          g.position.set(pos.x, 0, pos.z);
          scene.add(g);
          trapMeshes.set(t.id, g);
        }
        g.visible = t.discovered && !t.disarmed;
      });

      // Sync Reachable Movement Tiles
      const dummy = new THREE.Object3D();
      let idx = 0;
      if (p.actionMode === 'move' || p.actionMode === 'default') {
        p.reachablePaths.forEach((_path, key) => {
          const [gx, gy] = key.split(',').map(Number);
          const pos = tileToWorld(gx, gy);
          dummy.position.set(pos.x, 0.015, pos.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          reachInstanced.setMatrixAt(idx++, dummy.matrix);
        });
      }
      reachInstanced.count = idx;
      reachInstanced.instanceMatrix.needsUpdate = true;
    };

    runtimeRef.current = {
      scene,
      camera,
      renderer,
      controls,
      shadowTex,
      boardMesh,
      boardMat,
      wallsGroup,
      heroMeshes,
      monsterMeshes,
      doorMeshes,
      chestMeshes,
      furnitureMeshes,
      trapMeshes,
      companionMesh: null,
      shroudMeshes,
      reachInstanced,
      pathInstanced,
      targetRing,
      activeHalo,
      hoverTileMesh,
      cameraTransition,
      syncSceneData,
      applyCameraPreset,
      lastQuestId: '',
      hoveredTile: null,
    };

    syncSceneData();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 5. Raycasting for Hover & Click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastHoverTime = 0;

    const getHitEntity = (
      clientX: number,
      clientY: number
    ): { kind: string; id: string } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const candidates: THREE.Object3D[] = [];
      monsterMeshes.forEach((m) => {
        if (m.visible) candidates.push(m);
      });
      doorMeshes.forEach((d) => {
        if (d.group.visible) candidates.push(d.group);
      });
      chestMeshes.forEach((c) => {
        if (c.group.visible) candidates.push(c.group);
      });
      heroMeshes.forEach((h) => {
        if (h.visible) candidates.push(h);
      });

      const hits = raycaster.intersectObjects(candidates, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj) {
          if (obj.userData?.kind && obj.userData?.id) {
            return { kind: obj.userData.kind, id: obj.userData.id };
          }
          obj = obj.parent;
        }
      }
      return null;
    };

    const getHitTile = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(rayPlane, false);
      if (hits.length > 0) {
        return worldToTile(hits[0].point.x, hits[0].point.z);
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTime < 45) return;
      lastHoverTime = now;

      const rt = runtimeRef.current;
      if (!rt) return;
      const p = latestProps.current;

      const entity = getHitEntity(e.clientX, e.clientY);
      const tile = getHitTile(e.clientX, e.clientY);
      rt.hoveredTile = tile;

      if (tile) {
        const w = tileToWorld(tile.x, tile.y);
        hoverTileMesh.position.set(w.x, 0.024, w.z);
        hoverTileMesh.visible = true;
      } else {
        hoverTileMesh.visible = false;
      }

      // Show path preview when hovering reachable tile
      const dummy = new THREE.Object3D();
      if (tile && (p.actionMode === 'move' || p.actionMode === 'default')) {
        const path = p.reachablePaths.get(`${tile.x},${tile.y}`);
        if (path && path.length > 0) {
          path.forEach((step, idx) => {
            if (idx >= 64) return;
            const w = tileToWorld(step.x, step.y);
            dummy.position.set(w.x, 0.022, w.z);
            dummy.updateMatrix();
            pathInstanced.setMatrixAt(idx, dummy.matrix);
          });
          pathInstanced.count = Math.min(path.length, 64);
          pathInstanced.instanceMatrix.needsUpdate = true;
        } else {
          pathInstanced.count = 0;
        }
      } else {
        pathInstanced.count = 0;
      }

      // Highlight attack/spell target ring
      if (entity && entity.kind === 'monster') {
        const m = p.monsters.find((mm) => mm.id === entity.id);
        if (
          m &&
          (p.validAttackTargetIds.includes(m.id) || p.validSpellTargetIds.includes(m.id))
        ) {
          const w = tileToWorld(m.x, m.y);
          targetRing.position.set(w.x, 0.03, w.z);
          targetRing.visible = true;
          renderer.domElement.style.cursor = 'pointer';
          return;
        }
      }

      if (entity && entity.kind === 'door' && p.validDoorIds.includes(entity.id)) {
        targetRing.visible = false;
        renderer.domElement.style.cursor = 'pointer';
        return;
      }

      targetRing.visible = false;
      if (tile && p.reachablePaths.has(`${tile.x},${tile.y}`)) {
        renderer.domElement.style.cursor = 'pointer';
      } else if (entity) {
        renderer.domElement.style.cursor = 'pointer';
      } else {
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 7) return; // Ignore orbit drags

      const p = latestProps.current;
      const entity = getHitEntity(e.clientX, e.clientY);

      if (entity) {
        if (entity.kind === 'door') {
          p.onDoorClick(entity.id);
          return;
        }
        if (entity.kind === 'monster') {
          p.onMonsterClick(entity.id);
          return;
        }
        if (entity.kind === 'chest') {
          p.onChestClick(entity.id);
          return;
        }
        if (entity.kind === 'hero') {
          // If casting heal/buff spell, pass hero click
          if (p.actionMode === 'spell_target') {
            p.onHeroClick(entity.id);
            return;
          }
          p.onHeroClick(entity.id);
          return;
        }
      }

      const tile = getHitTile(e.clientX, e.clientY);
      if (tile) {
        p.onTileClick(tile.x, tile.y);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // 6. Resize Handler
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // 7. Animation Loop (with software-WebGL pacing via afterDraw)
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const p = latestProps.current;

      // Smoothly move Hero miniatures + subtle hop when traveling
      p.heroes.forEach((h) => {
        const g = heroMeshes.get(h.id);
        if (!g || !g.visible) return;
        const target = tileToWorld(h.x, h.y);
        const dx = target.x - g.position.x;
        const dz = target.z - g.position.z;
        const movingDist = Math.hypot(dx, dz);

        g.position.x = THREE.MathUtils.damp(g.position.x, target.x, 10, delta);
        g.position.z = THREE.MathUtils.damp(g.position.z, target.z, 10, delta);
        g.position.y = movingDist > 0.04 ? Math.abs(Math.sin(elapsed * 16)) * 0.22 : 0;

        if (movingDist > 0.05) {
          const targetRot = Math.atan2(dx, dz);
          g.rotation.y = targetRot;
        }
      });

      // Smoothly move Monster miniatures
      p.monsters.forEach((m) => {
        const g = monsterMeshes.get(m.id);
        if (!g || !g.visible) return;
        const target = tileToWorld(m.x, m.y);
        const dx = target.x - g.position.x;
        const dz = target.z - g.position.z;
        const movingDist = Math.hypot(dx, dz);

        g.position.x = THREE.MathUtils.damp(g.position.x, target.x, 9, delta);
        g.position.z = THREE.MathUtils.damp(g.position.z, target.z, 9, delta);
        g.position.y = movingDist > 0.04 ? Math.abs(Math.sin(elapsed * 14)) * 0.18 : 0;

        if (movingDist > 0.05) {
          g.rotation.y = Math.atan2(dx, dz);
        } else {
          // Face nearest alive hero gently
          const nearest = p.heroes.find((hh) => hh.alive && !hh.escaped);
          if (nearest) {
            const hw = tileToWorld(nearest.x, nearest.y);
            const angle = Math.atan2(hw.x - g.position.x, hw.z - g.position.z);
            g.rotation.y = angle;
          }
        }
      });

      // Active Hero halo position
      const activeHero = p.heroes.find((h) => h.id === p.activeHeroId && h.alive && !h.escaped);
      if (activeHero) {
        const ag = heroMeshes.get(activeHero.id);
        if (ag) {
          activeHalo.position.set(ag.position.x, 0.026, ag.position.z);
          activeHalo.visible = true;
          activeHalo.rotation.z = elapsed * 0.6;
        }
      } else {
        activeHalo.visible = false;
      }

      // Smoothly swing doors open
      p.doors.forEach((d) => {
        const entry = doorMeshes.get(d.id);
        if (!entry) return;
        const targetAngle = d.open ? -Math.PI * 0.48 : 0;
        entry.leafPivot.rotation.y = THREE.MathUtils.damp(
          entry.leafPivot.rotation.y,
          targetAngle,
          10,
          delta
        );
      });

      // Smoothly open chests
      p.chests.forEach((c) => {
        const entry = chestMeshes.get(c.id);
        if (!entry) return;
        const targetLid = c.opened ? -Math.PI * 0.55 : 0;
        entry.lidPivot.rotation.x = THREE.MathUtils.damp(
          entry.lidPivot.rotation.x,
          targetLid,
          10,
          delta
        );
      });

      // Smoothly fade Fog-of-War shrouds for revealed rooms
      shroudMeshes.forEach((mesh, roomId) => {
        const revealed = p.revealedRooms.includes(roomId);
        const mat = mesh.material as THREE.MeshStandardMaterial;
        const targetOpacity = revealed ? 0 : 0.88;
        mat.opacity = THREE.MathUtils.damp(mat.opacity, targetOpacity, 7, delta);
        mesh.position.y = THREE.MathUtils.damp(
          mesh.position.y,
          revealed ? 1.15 : 0.44,
          6,
          delta
        );
        mesh.visible = mat.opacity > 0.02;
      });

      // Torchlight warm flicker
      torch1.intensity = 1.35 + Math.sin(elapsed * 5.2) * 0.14;
      torch2.intensity = 1.35 + Math.cos(elapsed * 4.7) * 0.14;

      // Smooth camera preset transition
      if (cameraTransition.active) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraTransition.pos.x, 6, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraTransition.pos.y, 6, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraTransition.pos.z, 6, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, cameraTransition.target.x, 6, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, cameraTransition.target.y, 6, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, cameraTransition.target.z, 6, delta);

        _v3A.copy(camera.position).sub(cameraTransition.pos);
        _v3B.copy(controls.target).sub(cameraTransition.target);
        if (_v3A.lengthSq() < 0.005 && _v3B.lengthSq() < 0.005) {
          cameraTransition.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      boardTex.dispose();
      woodTex.dispose();
      shadowTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      runtimeRef.current = null;
    };
  }, []);

  // Sync game state changes to 3D meshes without recreating WebGL context
  useEffect(() => {
    runtimeRef.current?.syncSceneData();
  }, [
    props.questId,
    props.heroes,
    props.activeHeroId,
    props.monsters,
    props.doors,
    props.chests,
    props.furniture,
    props.traps,
    props.companion,
    props.revealedRooms,
    props.reachablePaths,
    props.actionMode,
  ]);

  // Apply camera preset transitions when user clicks a preset button
  useEffect(() => {
    if (props.cameraNonce > 0) {
      runtimeRef.current?.applyCameraPreset(props.cameraPreset);
    }
  }, [props.cameraPreset, props.cameraNonce]);

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" />
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#14110e] p-6">
          <div className="max-w-md border border-[#3d3428] bg-[#1c1814] p-6 text-center">
            <h2 className="font-display text-lg text-[#e5c99b]">3D Viewport Unavailable</h2>
            <p className="mt-2 text-sm text-[#b8ab99]">{webglError}</p>
          </div>
        </div>
      )}
    </div>
  );
}
