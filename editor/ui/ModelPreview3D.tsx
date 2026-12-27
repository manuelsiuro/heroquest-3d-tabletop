// Interactive 3D model preview widget pinned at the top of the left tool column.
// Renders the REAL game 3D asset (GLB figure rig, furniture, door, worked door, chest,
// trap, altar/shrine, room piece, terrain layer, key, stairs) with component-specific controls.

import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ELITE_TRAITS, KEY_COLORS, type EliteTrait } from '../../src/engine/types';
import { createEliteAura, type AuraProp } from '../../src/render/models/eliteAura';
import { BOARD_RENDER_ORDER } from '../../src/render/models/kit';
import type { Quality, RigAnim } from '../../src/render/types';
import type { ToolOptions } from '../core/types';
import { isOpenAir, previewSpecKey, type PreviewSpec } from '../runtime/previewCatalog';
import { EdIcon } from './icons';
import { buildPreview, type BuiltPreview } from './previewModels';

const RUNE_COLORS = ['#6fd3ff', '#c88cff', '#7dffb2', '#ffd36a'] as const;
const ELITE_TINT: Record<EliteTrait, string> = {
  burning: '#ff5a1a',
  armoured: '#7fa8ff',
  swift: '#bfffe8',
  vampiric: '#d01430',
};

/** Doors and wall sconces are looked at from the front. */
const isOnWall = (spec: PreviewSpec) => spec.kind === 'door' || (spec.kind === 'piece' && spec.type === 'sconce');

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
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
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

    cameraRef.current = camera;
    controlsRef.current = controls;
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
      cameraRef.current = null;
      controlsRef.current = null;
      holderRef.current = null;
      accentLightRef.current = null;
    };
  }, [disposeBuilt, buildStaticPedestal]);

  // Build the model again whenever something it is made of changes
  useEffect(() => {
    if (!holderRef.current || webglFailed) return;
    const ticket = ++ticketRef.current;
    disposeBuilt();
    setError(null);
    setLoading(true);

    const mount = (b: BuiltPreview) => {
      if (ticket !== ticketRef.current || !holderRef.current) {
        b.dispose();
        return;
      }
      builtRef.current = b;
      holderRef.current.add(b.root);
      const frameKey = `${specKey}:${variantSeed}:${npcKind}`;
      if (lastFramedKeyRef.current !== frameKey) {
        frameCamera(b.root, isOnWall(spec) ? 'front' : 'iso');
        lastFramedKeyRef.current = frameKey;
      }
      setLoading(false);
    };
    const fail = (e: unknown) => {
      if (ticket !== ticketRef.current) return;
      setError(e instanceof Error ? e.message : 'Preview unavailable');
      setLoading(false);
    };
    try {
      const built = buildPreview(spec, { quality, variant: variantSeed, npc: npcKind, relicGlow, secretHint, walls: showWalls });
      if (built instanceof Promise) built.then(mount).catch(fail);
      else mount(built);
    } catch (e) {
      fail(e);
    }
    return () => {
      ticketRef.current++;
      disposeBuilt();
    };
    // spec is made anew at each render: specKey says when it is another one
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
    if (builtRef.current) frameCamera(builtRef.current.root, isOnWall(spec) ? 'front' : 'iso');
  };

  const renderTools = () => {
    const getB = () => builtRef.current;
    switch (spec.kind) {
      case 'surface':
        return (
          <>
            {spec.target !== 'rock' && !isOpenAir(spec.biome) && (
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

      case 'folk':
        return (
          <>
            <button type="button" className={`ed-btn ed-btn-sm ${walking ? 'is-on' : ''}`} onClick={() => { const n = !walking; setWalking(n); getB()?.rig?.setMoving(n); }}>Walk</button>
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => playClip('cheer')}>Cheer</button>
          </>
        );

      case 'scenery':
        return (
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => setVariantSeed((s) => (s % 5) + 1)}>
            Var #{variantSeed}
          </button>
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
          <span className="ed-badge ed-badge-brass" style={{ height: '0.9375rem', fontSize: '0.5625rem', padding: '0 0.3125rem' }}>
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
            <span className="ed-badge ed-badge-brass" style={{ height: '0.9375rem', fontSize: '0.5625rem', padding: '0 0.3125rem' }}>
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
