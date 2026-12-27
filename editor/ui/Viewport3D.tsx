// Live 3D Tabletop Viewport wrapping the game's REAL Three.js World class.

import type { FolkId } from '../../src/content/world/folk';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { XRay } from '../../src/dev/xray';
import { buildBoard, furnitureTiles } from '../../src/engine/board';
import { createGame, freshParty } from '../../src/engine/state';
import { HERO_ORDER, type GameState, type QuestDef } from '../../src/engine/types';
import { visibleOf } from '../../src/engine/queries';
import { loadFigures, gameFigures } from '../../src/render/models';
import { World, type CameraView } from '../../src/render/scene/world';
import type { Quality } from '../../src/render/types';
import { fillStarts, mapSize } from '../core/grid';
import { tilesOf } from '../core/objects';
import { tileToWorld } from '../../src/render/scene/tiles';
import { FOLK_CATALOG, TRADER_CATALOG } from '../core/catalog';
import { folkLabel } from '../core/talks';
import { asWritten } from '../core/cast';
import type { Selection } from '../core/types';
import type { ScenarioChapter } from '../../src/scenario/pack';
import { registerEditorQuest, type RegisteredQuest } from '../runtime/questRegistry';
import { EdIcon } from './icons';

export interface Viewport3DHandle {
  focusTile(x: number, y: number): void;
  wholeMap(): void;
  pan(right: number, forward: number): void;
  rotate(angle: number): void;
  zoom(factor: number): void;
}

interface Viewport3DProps {
  chapter: ScenarioChapter;
  /** The game to show, as its seed draws it; null for the foes as they were placed. */
  castSeed: number | null;
  selection: Selection | null;
  quality: Quality;
  workLight: boolean;
  showFog: boolean;
  onQuality(q: Quality): void;
  onWorkLight(v: boolean): void;
  onShowFog(v: boolean): void;
  onPickTile(sel: Selection, tile: [number, number]): void;
}

function computeSelectionHighlights(
  q: QuestDef,
  sel: Selection | null,
  hoverTile: number | null
): { hover: number | null; selected: number | null; tiles?: number[] } {
  const { w, h } = mapSize(q);
  if (!w || !h || !sel || sel.kind === 'none') return { hover: hoverTile, selected: null };
  const idx = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? y * w + x : null);

  switch (sel.kind) {
    case 'tile':
      return { hover: hoverTile, selected: idx(sel.x, sel.y) };
    case 'room': {
      try {
        const b = buildBoard(q);
        const rIdx = b.letters.indexOf(sel.letter);
        const tiles = rIdx >= 0 ? b.roomTiles[rIdx] : [];
        return { hover: hoverTile, selected: tiles[0] ?? null, tiles };
      } catch {
        return { hover: hoverTile, selected: null };
      }
    }
    case 'many':
    case 'area': {
      const at = sel.kind === 'many' ? sel.items.flatMap((r) => tilesOf(q, r)) : Array.from({ length: sel.w * sel.h }, (_, i): [number, number] => [sel.x + (i % sel.w), sel.y + Math.floor(i / sel.w)]);
      const tiles = at.flatMap(([x, y]) => idx(x, y) ?? []);
      return { hover: hoverTile, selected: tiles[0] ?? null, tiles };
    }
    case 'door': {
      const d = q.doors[sel.index];
      return { hover: hoverTile, selected: d ? idx(d.x, d.y) : null };
    }
    case 'monster': {
      const m = q.monsters[sel.index];
      return { hover: hoverTile, selected: m ? idx(m.x, m.y) : null };
    }
    case 'chest': {
      const c = q.chests[sel.index];
      return { hover: hoverTile, selected: c ? idx(c.x, c.y) : null };
    }
    case 'trader': {
      const t = q.traders?.[sel.index];
      return { hover: hoverTile, selected: t ? idx(t.x, t.y) : null };
    }
    case 'folk': {
      const f = q.folk?.[sel.index];
      return { hover: hoverTile, selected: f ? idx(f.x, f.y) : null };
    }
    case 'scenery': {
      const s = q.scenery?.[sel.index];
      if (!s) return { hover: hoverTile, selected: null };
      const tiles = furnitureTiles(s)
        .map(([tx, ty]) => idx(tx, ty))
        .filter((v): v is number => v !== null);
      return { hover: hoverTile, selected: idx(s.x, s.y), tiles };
    }
    case 'furniture': {
      const f = q.furniture[sel.index];
      if (!f) return { hover: hoverTile, selected: null };
      const tiles = furnitureTiles(f)
        .map(([tx, ty]) => idx(tx, ty))
        .filter((v): v is number => v !== null);
      return { hover: hoverTile, selected: idx(f.x, f.y), tiles };
    }
    case 'trap': {
      const t = q.traps[sel.index];
      return { hover: hoverTile, selected: t ? idx(t.x, t.y) : null };
    }
    case 'prop': {
      const p = q.props?.[sel.index];
      return { hover: hoverTile, selected: p ? idx(p.x, p.y) : null };
    }
    case 'piece': {
      const p = q.pieces?.[sel.index];
      if (!p) return { hover: hoverTile, selected: null };
      if (p.type === 'bridge') {
        const tiles = (p.tiles ?? [[p.x, p.y]])
          .map(([tx, ty]) => idx(tx, ty))
          .filter((v): v is number => v !== null);
        return { hover: hoverTile, selected: tiles[0] ?? null, tiles };
      }
      return { hover: hoverTile, selected: idx(p.x, p.y) };
    }
    case 'key': {
      const k = q.keys?.[sel.index];
      return { hover: hoverTile, selected: k ? idx(k.x, k.y) : null };
    }
    case 'start': {
      const st = q.start[sel.index];
      return { hover: hoverTile, selected: st ? idx(st[0], st[1]) : null };
    }
    case 'exit':
      return { hover: hoverTile, selected: q.exit ? idx(q.exit[0], q.exit[1]) : null };
    case 'companion':
      return { hover: hoverTile, selected: q.companion ? idx(q.companion.x, q.companion.y) : null };
    case 'sidequest': {
      const sq = q.sidequests?.[sel.index];
      return { hover: hoverTile, selected: sq ? idx(sq.x, sq.y) : null };
    }
    case 'trigger': {
      const tr = q.triggers?.[sel.index];
      if (!tr) return { hover: hoverTile, selected: null };
      const tiles = tr.spawn
        .map((sp) => idx(sp.x, sp.y))
        .filter((v): v is number => v !== null);
      return { hover: hoverTile, selected: tiles[0] ?? null, tiles };
    }
  }
}

/** Names floating over the traders and villagers, to find them at a glance. */
function nameLabels(q: QuestDef, who: (folk: FolkId) => string): THREE.Group {
  const root = new THREE.Group();
  const b = buildBoard(q);
  const named = [...(q.traders ?? []).map((t) => ({ x: t.x, y: t.y, ...TRADER_CATALOG[t.trader] })), ...(q.folk ?? []).map((f) => ({ x: f.x, y: f.y, color: FOLK_CATALOG[f.id].color, label: who(f.id) }))];
  for (const { x, y, label, color } of named) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(18, 15, 12, 0.85)';
    ctx.beginPath();
    ctx.roundRect(4, 4, 248, 56, 14);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.font = '600 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 34, 236);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false }));
    sprite.scale.set(1.2, 0.3, 1);
    sprite.renderOrder = 999;
    // a click goes through to the tile
    sprite.raycast = () => {};
    sprite.position.copy(tileToWorld(b, x, y)).y += 1.55;
    root.add(sprite);
  }
  return root;
}

function disposeLabels(root: THREE.Group) {
  root.removeFromParent();
  for (const s of root.children as THREE.Sprite[]) {
    s.material.map?.dispose();
    s.material.dispose();
  }
}

export const Viewport3D = forwardRef<Viewport3DHandle, Viewport3DProps>(function Viewport3D(props, ref) {
  const { chapter, castSeed, selection, quality, workLight, showFog } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  const xrayRef = useRef<XRay | null>(null);
  const workLightObj = useRef<THREE.HemisphereLight | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const labelsRef = useRef<THREE.Group | null>(null);
  const activeRegRef = useRef<RegisteredQuest | null>(null);
  const hoverTileRef = useRef<number | null>(null);
  const buildTicket = useRef(0);
  const hasLoadedOnce = useRef(false);
  const lastQuestIdRef = useRef<string | null>(null);
  const lastSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });

  const [view, setView] = useState<CameraView | 'all'>('iso');
  const [xrayOn, setXrayOn] = useState(false);
  const [tempStartNote, setTempStartNote] = useState<string | null>(null);
  const [hoverText, setHoverText] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState({ calls: 0, tris: 0, fps: 0 });

  const chapterRef = useRef(chapter);
  chapterRef.current = chapter;
  const castSeedRef = useRef(castSeed);
  castSeedRef.current = castSeed;
  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const workLightRef = useRef(workLight);
  workLightRef.current = workLight;
  const showFogRef = useRef(showFog);
  showFogRef.current = showFog;
  const viewRef = useRef<CameraView>('iso');
  const xrayOnRef = useRef(xrayOn);
  xrayOnRef.current = xrayOn;
  const qualityRef = useRef(quality);
  qualityRef.current = quality;
  const pickCbRef = useRef(props.onPickTile);
  pickCbRef.current = props.onPickTile;

  const syncHighlights = useCallback(() => {
    const w = worldRef.current;
    if (!w || !hasLoadedOnce.current) return;
    w.setHighlights(computeSelectionHighlights(chapterRef.current.quest, selectionRef.current, hoverTileRef.current));
  }, []);

  const wholeMap = useCallback(() => {
    const w = worldRef.current;
    if (!w) return;
    const { w: mw, h: mh } = mapSize(chapterRef.current.quest);
    if (!mw || !mh) return;
    w.focus((mw - 1) / 2, (mh - 1) / 2, true);
    const cam = w.camera;
    const fit = Math.max(mh, mw / Math.max(0.5, cam.aspect)) / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const dist = fit * 1.1;
    w.controls.maxDistance = Math.max(w.controls.maxDistance, dist + 6);
    cam.position.copy(w.controls.target).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(dist, 0.34, 0)));
    w.controls.update();
    setView('all');
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      focusTile: (x: number, y: number) => {
        worldRef.current?.focus(x, y, false);
      },
      wholeMap,
      pan: (right: number, forward: number) => worldRef.current?.pan(right, forward),
      rotate: (angle: number) => worldRef.current?.rotate(angle),
      zoom: (factor: number) => worldRef.current?.zoom(factor),
    }),
    [wholeMap]
  );

  // Create World ONCE per mount (quality & fog update live without tearing down WebGL)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let w: World;
    try {
      w = new World(canvas, {
        quality: qualityRef.current,
        reducedMotion: false,
        shake: false,
        onPick: (p, kind) => {
          const q = chapterRef.current.quest;
          const { w: mw } = mapSize(q);
          if (!mw) return;

          if (kind === 'hover') {
            if (p.tile !== hoverTileRef.current) {
              hoverTileRef.current = p.tile;
              if (p.tile === null) {
                setHoverText(null);
              } else {
                const hx = p.tile % mw;
                const hy = Math.floor(p.tile / mw);
                setHoverText(`${p.door ? `${p.door} · ` : ''}${hx},${hy}`);
              }
              syncHighlights();
            }
            return;
          }

          // Click picking: doors first, then figures, then ground tile
          if (p.door && /^d\d+$/.test(p.door)) {
            const dIdx = Number(p.door.slice(1)) - 1;
            const door = q.doors[dIdx];
            if (door) {
              pickCbRef.current({ kind: 'door', index: dIdx }, [door.x, door.y]);
              return;
            }
          }
          if (p.figure) {
            if (p.figure === 'companion' && q.companion) {
              pickCbRef.current({ kind: 'companion' }, [q.companion.x, q.companion.y]);
              return;
            }
            if (p.figure.startsWith('monster:')) {
              // by its tile: a cast may hold fewer monsters than the quest, under other numbers
              const m = stateRef.current?.monsters.find((o) => `monster:${o.id}` === p.figure);
              const mIdx = m ? q.monsters.findIndex((o) => o.x === m.x && o.y === m.y) : -1;
              if (m && mIdx >= 0) {
                pickCbRef.current({ kind: 'monster', index: mIdx }, [m.x, m.y]);
                return;
              }
            }
            if (p.figure.startsWith('hero:')) {
              const cls = p.figure.slice('hero:'.length);
              const hIdx = HERO_ORDER.indexOf(cls as (typeof HERO_ORDER)[number]);
              if (hIdx >= 0 && q.start[hIdx]) {
                pickCbRef.current({ kind: 'start', index: hIdx }, q.start[hIdx]);
                return;
              }
            }
          }
          if (p.tile === null) return;
          const x = p.tile % mw;
          const y = Math.floor(p.tile / mw);
          pickCbRef.current({ kind: 'tile', x, y }, [x, y]);
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'WebGL initialization failed.');
      setLoading(false);
      return;
    }
    w.controls.maxDistance = 85;
    const hl = new THREE.HemisphereLight('#fff1dc', '#3a3430', workLightRef.current ? 2.2 : 0);
    w.scene.add(hl);
    workLightObj.current = hl;
    worldRef.current = w;
    hasLoadedOnce.current = false;

    w.renderer.info.autoReset = false;
    let raf = 0;
    let last = performance.now();
    let fps = 60;
    let tick = 0;
    let gotFirst = false;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      const dt = Math.max(1, now - last);
      last = now;
      fps += (1000 / dt - fps) * 0.08;
      if (!worldRef.current) return;
      const r = worldRef.current.renderer.info.render;
      const calls = r.calls;
      const tris = r.triangles;
      worldRef.current.renderer.info.reset();
      if ((calls > 0 && !gotFirst) || ++tick % 20 === 0) {
        if (calls > 0) gotFirst = true;
        setStats({ calls, tris, fps: Math.round(fps) });
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      xrayRef.current?.dispose();
      xrayRef.current = null;
      workLightObj.current = null;
      if (labelsRef.current) disposeLabels(labelsRef.current);
      labelsRef.current = null;
      worldRef.current = null;
      stateRef.current = null;
      activeRegRef.current?.dispose();
      activeRegRef.current = null;
      w.dispose();
    };
  }, [syncHighlights]);

  // Live quality toggle (preserves camera and WebGL context)
  useEffect(() => {
    worldRef.current?.setQuality(quality);
  }, [quality]);

  // Live work light toggle
  useEffect(() => {
    if (workLightObj.current) workLightObj.current.intensity = workLight ? 2.2 : 0;
  }, [workLight]);

  // Live Fog of War toggle (zero-rebuild)
  useEffect(() => {
    worldRef.current?.setReveal(!showFog);
  }, [showFog]);

  // Live X-Ray toggle
  useEffect(() => {
    const w = worldRef.current;
    if (!w) return;
    if (xrayOn) {
      if (!xrayRef.current) xrayRef.current = new XRay(w);
      if (stateRef.current) xrayRef.current.update(stateRef.current);
    } else if (xrayRef.current) {
      xrayRef.current.dispose();
      xrayRef.current = null;
    }
  }, [xrayOn]);

  // Sync selection highlight whenever selection changes
  useEffect(() => {
    syncHighlights();
  }, [selection, chapter.quest, syncHighlights]);

  const rebuild = useCallback(async (forceResetCamera = false) => {
    const w = worldRef.current;
    if (!w) return;
    const ticket = ++buildTicket.current;
    const cur = chapterRef.current;
    const q = cur.quest;

    if (!q.map.length || !q.map[0]?.length) {
      setError('Map is empty.');
      setLoading(false);
      return;
    }
    // (every villager is shown, those who only come later too)
    const previewQuest = fillStarts(q.folk?.some((f) => f.when) ? { ...q, folk: q.folk.map(({ when: _, ...f }) => f) } : q); // the engine needs four heroes
    if (previewQuest.start.length < 4) {
      setError(`Place floor tiles or 4 hero start tiles to preview in 3D (${q.start.length}/4 placed).`);
      setLoading(false);
      return;
    }
    setTempStartNote(q.start.length < 4 ? `Temp starts (${q.start.length}/4)` : null);
    setError(null);
    if (!hasLoadedOnce.current) setLoading(true);

    const { w: mw, h: mh } = mapSize(previewQuest);
    const savedPos = w.camera.position.clone();
    const savedTarget = w.controls.target.clone();
    const keepCam = hasLoadedOnce.current && !forceResetCamera && lastQuestIdRef.current === q.id;
    // Compensate for board-centering shift when map dimensions change across edits
    const shiftX = (lastSizeRef.current.w - mw) / 2;
    const shiftZ = (lastSizeRef.current.h - mh) / 2;

    const seed = castSeedRef.current;
    const reg = registerEditorQuest({ ...cur, quest: seed === null ? asWritten(previewQuest) : previewQuest });
    let regAdopted = false;
    try {
      const s = createGame(reg.quest, freshParty(), seed ?? 7);
      await loadFigures(gameFigures(s));
      if (ticket !== buildTicket.current || !worldRef.current) return;

      const vis = visibleOf(s);
      w.load(s, vis);
      w.setReveal(!showFogRef.current);
      activeRegRef.current?.dispose();
      activeRegRef.current = reg;
      regAdopted = true;
      stateRef.current = s;
      if (labelsRef.current) disposeLabels(labelsRef.current);
      w.scene.add((labelsRef.current = nameLabels(reg.quest, (id) => folkLabel(chapterRef.current, id))));
      if (xrayOnRef.current) {
        if (!xrayRef.current) xrayRef.current = new XRay(w);
        xrayRef.current.update(s);
      }

      w.controls.maxDistance = Math.max(40, Math.max(mw, mh) * 2.2);
      if (keepCam) {
        w.camera.position.copy(savedPos).add(new THREE.Vector3(shiftX, 0, shiftZ));
        w.controls.target.copy(savedTarget).add(new THREE.Vector3(shiftX, 0, shiftZ));
        w.controls.update();
      } else {
        w.setView(viewRef.current);
      }
      hasLoadedOnce.current = true;
      lastQuestIdRef.current = q.id;
      lastSizeRef.current = { w: mw, h: mh };
      setLoading(false);
      syncHighlights();
    } catch (err) {
      if (ticket !== buildTicket.current) return;
      setError(err instanceof Error ? err.message : 'Failed to build 3D scene.');
      setLoading(false);
    } finally {
      if (!regAdopted) reg.dispose();
    }
  }, [syncHighlights]);

  // Debounced rebuild whenever quest data changes (NOT view, fog, or quality!)
  useEffect(() => {
    const t = setTimeout(() => {
      void rebuild(false);
    }, 240);
    return () => clearTimeout(t);
  }, [chapter.quest, castSeed, rebuild]);

  // a villager renamed: only the names are drawn again
  const names = (chapter.quest.folk ?? []).map((f) => folkLabel(chapter, f.id)).join('|');
  useEffect(() => {
    const w = worldRef.current;
    if (!w || !labelsRef.current) return;
    disposeLabels(labelsRef.current);
    w.scene.add((labelsRef.current = nameLabels(chapterRef.current.quest, (id) => folkLabel(chapterRef.current, id))));
  }, [names]);

  const focusStart = () => {
    const w = worldRef.current;
    if (!w || !chapter.quest.start.length) return;
    const [sx, sy] = chapter.quest.start[0];
    w.focus(sx, sy, true);
    w.setView(viewRef.current);
  };

  const setCamView = (v: CameraView) => {
    viewRef.current = v;
    setView(v);
    worldRef.current?.setView(v);
  };

  return (
    <div className="ed-pane">
      <canvas ref={canvasRef} className="ed-pane-canvas" />

      {/* Floating 3D controls */}
      <div className="ed-float-bar" style={{ gap: 3, padding: 3, flexWrap: 'wrap' }}>
        <div className="ed-segmented">
          {(['iso', 'table', 'top', 'hero'] as CameraView[]).map((v) => (
            <button key={v} type="button" style={{ height: '1.375rem', padding: '0 0.375rem', fontSize: '0.65625rem' }} className={view === v ? 'is-active' : ''} onClick={() => setCamView(v)}>
              {v.toUpperCase()}
            </button>
          ))}
        </div>
        <button type="button" className={`ed-btn ed-btn-sm ${view === 'all' ? 'is-on' : ''}`} style={{ height: '1.5rem', padding: '0 0.375rem' }} onClick={wholeMap} title="Frame entire map">
          <EdIcon name="fit" size={11} /> All
        </button>
        <button type="button" className="ed-btn ed-btn-sm" style={{ height: '1.5rem', padding: '0 0.375rem' }} onClick={focusStart} title="Focus starting room">
          Start
        </button>
        <button
          type="button"
          style={{ height: '1.5rem', padding: '0 0.375rem' }}
          className={`ed-btn ed-btn-sm ${workLight ? 'is-on' : ''}`}
          onClick={() => props.onWorkLight(!workLight)}
          title="Toggle even work light"
        >
          <EdIcon name="sun" size={11} />
        </button>
        <button
          type="button"
          style={{ height: '1.5rem', padding: '0 0.375rem' }}
          className={`ed-btn ed-btn-sm ${showFog ? 'is-on' : ''}`}
          onClick={() => props.onShowFog(!showFog)}
          title="Toggle fog of war preview (instant)"
        >
          <EdIcon name="eye" size={11} />
        </button>
        <button
          type="button"
          style={{ height: '1.5rem', padding: '0 0.375rem' }}
          className={`ed-btn ed-btn-sm ${xrayOn ? 'is-on' : ''}`}
          onClick={() => setXrayOn((v) => !v)}
          title="X-Ray hidden traps, secret doors, and chests"
        >
          X-Ray
        </button>
        <select
          className="ed-select"
          style={{ width: '3.625rem', minHeight: '1.5rem', padding: '2px 0.25rem', fontSize: '0.65625rem' }}
          value={quality}
          aria-label="3D Quality"
          onChange={(e) => props.onQuality(e.target.value as Quality)}
        >
          <option value="low">Low</option>
          <option value="medium">Med</option>
          <option value="high">High</option>
        </select>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" style={{ height: '1.5rem', width: '1.5rem' }} title="Rebuild 3D scene" onClick={() => void rebuild(false)}>
          <EdIcon name="refresh" size={11} />
        </button>
      </div>

      {/* Bottom pills */}
      {(hoverText || tempStartNote) && (
        <div className="ed-status-pill" style={{ left: 10, bottom: 10 }}>
          {hoverText && <span className="ed-mono">{hoverText}</span>}
          {hoverText && tempStartNote && <span>·</span>}
          {tempStartNote && <span style={{ color: 'var(--ed-warn)' }}>{tempStartNote}</span>}
        </div>
      )}
      <div className="ed-status-pill ed-status-pill-right">
        <span>{stats.fps} fps</span>
        <span>·</span>
        <span>{stats.calls} draws</span>
        <span>·</span>
        <span>{(stats.tris / 1000).toFixed(0)}k tris</span>
      </div>

      {(loading || error) && (
        <div className="ed-viewport-overlay">
          <div style={{ fontFamily: 'var(--ed-display)', fontSize: '0.875rem', color: error ? 'var(--ed-warn)' : 'var(--ed-brass)' }}>
            {error ? '3D Preview Paused' : 'Forging 3D Tabletop…'}
          </div>
          {error && <div style={{ maxWidth: '21.25rem', fontSize: '0.75rem' }}>{error}</div>}
          {error && (
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => void rebuild(true)}>
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
});
