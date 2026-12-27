// Keeps the preview's stage and the model on it: built again whenever something it is made of changes.

import { useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { EliteTrait } from '../../src/engine/types';
import type { Quality } from '../../src/render/types';
import { previewSpecKey, type PreviewSpec } from '../runtime/previewCatalog';
import { buildPreview, type BuiltPreview, type PreviewLook } from './previewModels';
import { createPreviewStage, type PreviewStage, type StageMotion } from './previewStage';

/** What the buttons have done to the model on show. */
interface Handled {
  /** Its one part that has two states: a door open, a fuse lit, a lever pulled… */
  on: boolean;
  walking: boolean;
  ring: boolean;
  /** Index of the rune colour it was given. */
  rune: number;
}
const UNTOUCHED: Handled = { on: false, walking: false, ring: false, rune: 0 };

type Look = Omit<PreviewLook, 'quality'>;
const FIRST_LOOK: Look = { variant: 1, npc: 'companion', relicGlow: false, secretHint: 'none', walls: true };

/** Doors and wall sconces are looked at from the front. */
const homeView = (spec: PreviewSpec) => (spec.kind === 'door' || (spec.kind === 'piece' && spec.type === 'sconce') ? 'front' : 'iso');

export interface ModelPreview {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  /** The element the picture fills. */
  boxRef: RefObject<HTMLDivElement | null>;
  /** What stands over the picture: a fault, or that the model is on its way. */
  notice: string | null;
  /** The model on show, or null while it loads. */
  built(): BuiltPreview | null;
  frame(view?: 'iso' | 'top'): void;
  rebuild(): void;
  look: Look;
  setLook: Dispatch<SetStateAction<Look>>;
  handled: Handled;
  handle(patch: Partial<Handled>): void;
  aura: EliteTrait | null;
  setAura(trait: EliteTrait | null): void;
}

export function useModelPreview(spec: PreviewSpec, quality: Quality, cacheEpoch: number, motion: Readonly<StageMotion>): ModelPreview {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<PreviewStage | null>(null);
  // Rewritten in place: the stage reads it at every frame
  const motionRef = useRef<StageMotion>({ ...motion });
  Object.assign(motionRef.current, motion);

  const [webglFailed, setWebglFailed] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rebuilds, setRebuilds] = useState(0);
  const [look, setLook] = useState(FIRST_LOOK);
  const [handled, setHandled] = useState(UNTOUCHED);
  const [aura, setAura] = useState<EliteTrait | null>(null);

  const specKey = previewSpecKey(spec);

  useEffect(() => {
    if (!canvasRef.current || !boxRef.current) return;
    try {
      stageRef.current = createPreviewStage(canvasRef.current, boxRef.current, motionRef.current);
    } catch (err) {
      setWebglFailed(err instanceof Error ? err.message : 'WebGL unavailable');
    }
    return () => {
      stageRef.current?.dispose();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let stale = false;
    setError(null);
    setLoading(true);
    // A new model stands as it was made, whatever was done to the one before
    setHandled(UNTOUCHED);

    const mount = (b: BuiltPreview) => {
      if (stale) {
        b.dispose();
        return;
      }
      stage.show(b, `${specKey}:${look.variant}:${look.npc}`, homeView(spec));
      setLoading(false);
    };
    const fail = (e: unknown) => {
      if (stale) return;
      setError(e instanceof Error ? e.message : 'Preview unavailable');
      setLoading(false);
    };
    try {
      const built = buildPreview(spec, { ...look, quality });
      if (built instanceof Promise) built.then(mount).catch(fail);
      else mount(built);
    } catch (e) {
      fail(e);
    }
    return () => {
      stale = true;
      stage.clear();
    };
    // spec is made anew at each render: specKey says when it is another one.
    // cacheEpoch: the materials the model shares with the views were disposed of
  }, [specKey, quality, look, cacheEpoch, rebuilds]);

  // After the model's own effect, and again once a figure has come from its file
  useEffect(() => {
    if (spec.kind !== 'monster') return;
    stageRef.current?.setAura(aura, quality);
    return () => stageRef.current?.setAura(null, quality);
  }, [aura, spec.kind, specKey, quality, loading]);

  return {
    canvasRef,
    boxRef,
    notice: webglFailed ?? error ?? (loading ? 'Loading model…' : null),
    built: () => stageRef.current?.shown ?? null,
    frame: (view) => stageRef.current?.frame(view ?? homeView(spec)),
    rebuild: () => setRebuilds((n) => n + 1),
    look,
    setLook,
    handled,
    handle: (patch) => setHandled((h) => ({ ...h, ...patch })),
    aura,
    setAura,
  };
}
