// Hero portraits rendered once from the 3D models into data URLs, so the HUD
// and menus show the same miniatures the board does.

import * as THREE from 'three';
import { HERO_ORDER, HeroClass } from '../engine/types';
import { HEROES } from '../content/heroes';
import { createHeroRig, loadFigures } from './models';

const urls = new Map<HeroClass, string>();
const listeners = new Set<() => void>();
let started = false;

export const getPortrait = (cls: HeroClass) => urls.get(cls) ?? null;

export function onPortraits(f: () => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}

/** How often, and how long after, it tries again when a renderer or a model could not be had. */
const TRIES = 3;
const AGAIN_MS = 4000;

/** Renders the four portraits in the background (once per session). */
export function renderPortraits(tries = TRIES) {
  if (started) return;
  started = true;
  const run = async () => {
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      await loadFigures(HERO_ORDER);
      const size = 192;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setSize(size, size, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      const scene = new THREE.Scene();
      const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
      const key = new THREE.DirectionalLight(0xffd2a0, 3.2);
      key.position.set(1.5, 2.5, 2.5);
      const rim = new THREE.DirectionalLight(0x7fa8ff, 2.2);
      rim.position.set(-2, 1.5, -2);
      scene.add(key, rim, new THREE.HemisphereLight(0x9a8570, 0x1a1418, 1.1));
      for (const cls of HERO_ORDER) {
        const rig = createHeroRig(cls, { seed: 1, quality: 'high', reducedMotion: true });
        scene.add(rig.root);
        rig.update(0, 0);
        const head = rig.height;
        cam.position.set(0.32, head * 0.86, 1.25);
        cam.lookAt(0, head * 0.74, 0);
        const fill = new THREE.PointLight(new THREE.Color(HEROES[cls].color), 2.5, 4);
        fill.position.set(-0.6, head * 0.6, 0.8);
        scene.add(fill);
        renderer.render(scene, cam);
        urls.set(cls, canvas.toDataURL('image/png'));
        scene.remove(rig.root, fill);
        rig.dispose();
        listeners.forEach((f) => f());
        await new Promise((r) => setTimeout(r, 30));
      }
    } catch {
      // portraits are optional: crests stay for now
      started = false;
      if (tries > 1) setTimeout(() => renderPortraits(tries - 1), AGAIN_MS);
    } finally {
      renderer?.dispose();
      renderer?.forceContextLoss();
    }
  };
  const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback;
  if (idle) idle(() => void run());
  else setTimeout(() => void run(), 400);
}
