// The 3D view of the map being edited, with its bar: the stage itself is viewport/questStage.ts.

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type Ref } from 'react';
import type { CameraView } from '../../src/render/scene/world';
import type { Quality } from '../../src/render/types';
import { folkLabel } from '../core/talks';
import { EdIcon } from './icons';
import { playable, QuestStage, type StageHost, type StageStats } from './viewport/questStage';

export interface Viewport3DHandle {
  focusTile(x: number, y: number): void;
  wholeMap(): void;
}

interface Viewport3DProps extends Omit<StageHost, 'onHover' | 'onStats'> {
  ref?: Ref<Viewport3DHandle>;
  onQuality(q: Quality): void;
  onWorkLight(v: boolean): void;
  onShowFog(v: boolean): void;
}

/** A burst of edits builds the scene once. */
const REBUILD_MS = 240;

/** The stage, kept up with the chapter. */
function useQuestStage(props: Viewport3DProps, xray: boolean) {
  const { chapter, castSeed, selection, quality, workLight, showFog } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<QuestStage | null>(null);
  const [hoverText, setHoverText] = useState<string | null>(null);
  const [startNote, setStartNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<StageStats>({ calls: 0, tris: 0, fps: 0 });
  const live = useRef<StageHost>(null!);
  live.current = { ...props, onHover: setHoverText, onStats: setStats };

  const fail = useCallback((err: unknown, otherwise: string) => {
    setError(err instanceof Error ? err.message : otherwise);
    setLoading(false);
  }, []);

  // One for as long as the view is open: quality, light and fog change without another WebGL context
  useEffect(() => {
    if (!canvas.current) return;
    try {
      stage.current = new QuestStage(canvas.current, () => live.current);
    } catch (err) {
      return fail(err, 'WebGL initialization failed.');
    }
    return () => {
      stage.current?.dispose();
      stage.current = null;
    };
  }, [fail]);

  useEffect(() => stage.current?.setQuality(quality), [quality]);
  useEffect(() => stage.current?.setWorkLight(workLight), [workLight]);
  useEffect(() => stage.current?.setFog(showFog), [showFog]);
  useEffect(() => stage.current?.setXray(xray), [xray]);
  useEffect(() => stage.current?.highlight(), [selection, chapter.quest]);
  const names = (chapter.quest.folk ?? []).map((f) => folkLabel(chapter, f.id)).join('|');
  useEffect(() => stage.current?.rename(), [names]);

  const rebuild = useCallback(
    async (resetCamera = false) => {
      const now = stage.current;
      if (!now) return;
      const { quest } = live.current.chapter;
      try {
        const complete = playable(quest);
        setStartNote(quest.start.length < 4 ? `Temp starts (${quest.start.length}/4)` : null);
        setError(null);
        if (!now.loaded) setLoading(true);
        if (!(await now.load(complete, resetCamera))) return;
        setLoading(false);
        now.highlight();
      } catch (err) {
        now.abandon();
        fail(err, 'Failed to build 3D scene.');
      }
    },
    [fail]
  );
  useEffect(() => {
    const t = setTimeout(() => void rebuild(), REBUILD_MS);
    return () => clearTimeout(t);
  }, [chapter.quest, castSeed, rebuild]);

  return { canvas, stage, rebuild, hoverText, startNote, loading, error, stats };
}

const VIEWS: readonly CameraView[] = ['iso', 'table', 'top', 'hero'];
const SMALL: CSSProperties = { height: '1.5rem', padding: '0 0.375rem' };

export function Viewport3D(props: Viewport3DProps) {
  const { quality, workLight, showFog } = props;
  const [view, setView] = useState<CameraView | 'all'>('iso');
  const [xray, setXray] = useState(false);
  const { canvas, stage, rebuild, hoverText, startNote, loading, error, stats } = useQuestStage(props, xray);

  const wholeMap = useCallback(() => {
    if (!stage.current) return;
    stage.current.wholeMap();
    setView('all');
  }, [stage]);
  useImperativeHandle(props.ref, () => ({ focusTile: (x, y) => stage.current?.focusTile(x, y), wholeMap }), [stage, wholeMap]);

  return (
    <div className="ed-pane">
      <canvas ref={canvas} className="ed-pane-canvas" />

      <div className="ed-float-bar" style={{ gap: 3, padding: 3, flexWrap: 'wrap' }}>
        <div className="ed-segmented">
          {VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              style={{ height: '1.375rem', padding: '0 0.375rem', fontSize: '0.65625rem' }}
              className={view === v ? 'is-active' : ''}
              onClick={() => {
                setView(v);
                stage.current?.setView(v);
              }}
            >
              {v.toUpperCase()}
            </button>
          ))}
        </div>
        <button type="button" className={`ed-btn ed-btn-sm ${view === 'all' ? 'is-on' : ''}`} style={SMALL} onClick={wholeMap} title="Frame entire map">
          <EdIcon name="fit" size={11} /> All
        </button>
        <button type="button" className="ed-btn ed-btn-sm" style={SMALL} onClick={() => stage.current?.focusStart()} title="Focus starting room">
          Start
        </button>
        <button type="button" style={SMALL} className={`ed-btn ed-btn-sm ${workLight ? 'is-on' : ''}`} onClick={() => props.onWorkLight(!workLight)} title="Toggle even work light">
          <EdIcon name="sun" size={11} />
        </button>
        <button type="button" style={SMALL} className={`ed-btn ed-btn-sm ${showFog ? 'is-on' : ''}`} onClick={() => props.onShowFog(!showFog)} title="Toggle fog of war preview (instant)">
          <EdIcon name="eye" size={11} />
        </button>
        <button type="button" style={SMALL} className={`ed-btn ed-btn-sm ${xray ? 'is-on' : ''}`} onClick={() => setXray((v) => !v)} title="X-Ray hidden traps, secret doors, and chests">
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
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" style={{ height: '1.5rem', width: '1.5rem' }} title="Rebuild 3D scene" onClick={() => void rebuild()}>
          <EdIcon name="refresh" size={11} />
        </button>
      </div>

      {(hoverText || startNote) && (
        <div className="ed-status-pill" style={{ left: 10, bottom: 10 }}>
          {hoverText && <span className="ed-mono">{hoverText}</span>}
          {hoverText && startNote && <span>·</span>}
          {startNote && <span style={{ color: 'var(--ed-warn)' }}>{startNote}</span>}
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
}
