// Live 3D Tabletop Viewport wrapping the game's REAL Three.js World class.

import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createGame, freshParty } from '../../src/engine/state';
import { HERO_ORDER } from '../../src/engine/types';
import { visibleOf } from '../../src/engine/queries';
import { loadFigures, questFigures } from '../../src/render/models';
import { World, type CameraView } from '../../src/render/scene/world';
import type { Quality } from '../../src/render/types';
import { mapSize } from '../core/grid';
import type { ScenarioChapter, Selection } from '../core/types';
import { registerEditorQuest } from '../runtime/questRegistry';
import { EdIcon } from './icons';

interface Viewport3DProps {
  chapter: ScenarioChapter;
  quality: Quality;
  workLight: boolean;
  showFog: boolean;
  onQuality(q: Quality): void;
  onWorkLight(v: boolean): void;
  onShowFog(v: boolean): void;
  onPickTile(sel: Selection, tile: [number, number]): void;
}

export function Viewport3D(props: Viewport3DProps) {
  const { chapter, quality, workLight, showFog } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  const workLightObj = useRef<THREE.HemisphereLight | null>(null);
  const buildTicket = useRef(0);
  const hasLoadedOnce = useRef(false);
  const lastQuestIdRef = useRef<string | null>(null);
  const [view, setView] = useState<CameraView>('iso');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState({ calls: 0, tris: 0, fps: 0 });
  const pickCbRef = useRef(props.onPickTile);
  pickCbRef.current = props.onPickTile;

  // Create World once per mount / quality change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let w: World;
    try {
      w = new World(canvas, {
        quality,
        reducedMotion: false,
        shake: false,
        onPick: (p, kind) => {
          if (kind !== 'click' || p.tile === null) return;
          const q = chapterRef.current.quest;
          const { w: mw } = mapSize(q);
          if (!mw) return;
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

    // Live frame & GPU stats loop (autoReset off so post-processing passes accumulate accurately)
    w.renderer.info.autoReset = false;
    let raf = 0;
    let last = performance.now();
    let fps = 60;
    let tick = 0;
    let gotFirst = false;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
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
      workLightObj.current = null;
      worldRef.current = null;
      w.dispose();
    };
  }, [quality]);

  const chapterRef = useRef(chapter);
  chapterRef.current = chapter;
  const workLightRef = useRef(workLight);
  workLightRef.current = workLight;

  // Toggle work light immediately
  useEffect(() => {
    if (workLightObj.current) workLightObj.current.intensity = workLight ? 2.2 : 0;
  }, [workLight]);

  const rebuild = useCallback(
    async (forceResetCamera = false) => {
      const w = worldRef.current;
      if (!w) return;
      const ticket = ++buildTicket.current;
      const cur = chapterRef.current;
      const q = cur.quest;

      if (!q.map.length || !q.map[0].length) {
        setError('Map is empty.');
        setLoading(false);
        return;
      }
      if (q.start.length < 4) {
        setError(`Place 4 hero start tiles to preview in 3D (${q.start.length}/4 placed).`);
        setLoading(false);
        return;
      }
      setError(null);
      if (!hasLoadedOnce.current) setLoading(true);

      const savedPos = w.camera.position.clone();
      const savedTarget = w.controls.target.clone();
      const keepCam = hasLoadedOnce.current && !forceResetCamera && lastQuestIdRef.current === q.id;

      const reg = registerEditorQuest(cur, `__ed_3d_${ticket}`);
      try {
        await loadFigures(questFigures(reg.quest, HERO_ORDER));
        if (ticket !== buildTicket.current || !worldRef.current) return;

        const party = freshParty();
        const s = createGame(reg.quest, party, 7);
        const { w: mw, h: mh } = mapSize(reg.quest);
        if (showFog) {
          w.load(s, visibleOf(s));
        } else {
          const all = new Uint8Array(mw * mh).fill(1);
          s.explored = Array.from(all);
          w.load(s, all);
        }
        w.controls.maxDistance = Math.max(40, Math.max(mw, mh) * 2.2);
        if (keepCam) {
          w.camera.position.copy(savedPos);
          w.controls.target.copy(savedTarget);
          w.controls.update();
        } else {
          w.setView(view);
        }
        hasLoadedOnce.current = true;
        lastQuestIdRef.current = q.id;
        setLoading(false);
      } catch (err) {
        if (ticket !== buildTicket.current) return;
        setError(err instanceof Error ? err.message : 'Failed to build 3D scene.');
        setLoading(false);
      } finally {
        reg.dispose();
      }
    },
    [showFog, view]
  );

  // Debounced rebuild whenever chapter changes
  useEffect(() => {
    const t = setTimeout(() => {
      void rebuild(false);
    }, 240);
    return () => clearTimeout(t);
  }, [chapter.quest, quality, showFog, rebuild]);

  const wholeMap = () => {
    const w = worldRef.current;
    if (!w) return;
    const { w: mw, h: mh } = mapSize(chapter.quest);
    w.focus((mw - 1) / 2, (mh - 1) / 2, true);
    const cam = w.camera;
    const fit = Math.max(mh, mw / Math.max(0.5, cam.aspect)) / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    cam.position.copy(w.controls.target).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(fit * 1.08, 0.34, 0)));
    w.controls.update();
  };

  const focusStart = () => {
    const w = worldRef.current;
    if (!w || !chapter.quest.start.length) return;
    const [sx, sy] = chapter.quest.start[0];
    w.focus(sx, sy, true);
    w.setView(view);
  };

  const setCamView = (v: CameraView) => {
    setView(v);
    worldRef.current?.setView(v);
  };

  return (
    <div className="ed-pane">
      <canvas ref={canvasRef} className="ed-pane-canvas" />

      {/* Floating 3D controls */}
      <div className="ed-float-bar" style={{ gap: 3, padding: 3, flexWrap: 'nowrap', overflowX: 'auto' }}>
        <div className="ed-segmented">
          {(['iso', 'table', 'top'] as CameraView[]).map((v) => (
            <button key={v} type="button" style={{ height: 22, padding: '0 6px', fontSize: 10.5 }} className={view === v ? 'is-active' : ''} onClick={() => setCamView(v)}>
              {v.toUpperCase()}
            </button>
          ))}
        </div>
        <button type="button" className="ed-btn ed-btn-sm" style={{ height: 24, padding: '0 6px' }} onClick={wholeMap} title="Frame entire map">
          <EdIcon name="fit" size={11} /> All
        </button>
        <button type="button" className="ed-btn ed-btn-sm" style={{ height: 24, padding: '0 6px' }} onClick={focusStart} title="Focus starting room">
          Start
        </button>
        <button
          type="button"
          style={{ height: 24, padding: '0 6px' }}
          className={`ed-btn ed-btn-sm ${workLight ? 'is-on' : ''}`}
          onClick={() => props.onWorkLight(!workLight)}
          title="Toggle even work light"
        >
          <EdIcon name="sun" size={11} />
        </button>
        <button
          type="button"
          style={{ height: 24, padding: '0 6px' }}
          className={`ed-btn ed-btn-sm ${showFog ? 'is-on' : ''}`}
          onClick={() => props.onShowFog(!showFog)}
          title="Toggle fog of war preview"
        >
          <EdIcon name="eye" size={11} />
        </button>
        <select
          className="ed-select"
          style={{ width: 62, minHeight: 24, padding: '2px 4px', fontSize: 10.5 }}
          value={quality}
          aria-label="3D Quality"
          onChange={(e) => props.onQuality(e.target.value as Quality)}
        >
          <option value="low">Low</option>
          <option value="medium">Med</option>
          <option value="high">High</option>
        </select>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" style={{ height: 24, width: 24 }} title="Rebuild 3D scene" onClick={() => void rebuild(false)}>
          <EdIcon name="refresh" size={11} />
        </button>
      </div>

      {/* Stats Pill */}
      <div className="ed-status-pill ed-status-pill-right">
        <span>{stats.fps} fps</span>
        <span>·</span>
        <span>{stats.calls} draws</span>
        <span>·</span>
        <span>{(stats.tris / 1000).toFixed(0)}k tris</span>
      </div>

      {(loading || error) && (
        <div className="ed-viewport-overlay">
          <div style={{ fontFamily: 'var(--ed-display)', fontSize: 14, color: error ? 'var(--ed-warn)' : 'var(--ed-brass)' }}>
            {error ? '3D Preview Paused' : 'Forging 3D Tabletop…'}
          </div>
          {error && <div style={{ maxWidth: 340, fontSize: 12 }}>{error}</div>}
          {error && (
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => void rebuild(true)}>
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
}
