// One figure on a turning stand, alone in its canvas: the journal's page of a creature.

import * as THREE from 'three';
import type { MonsterType } from '../engine/types';
import { createMonsterRig, loadFigures, loadQuestFigures, monsterFigure, releaseFigures } from './models';
import type { Rig } from './types';

export interface FigureStand {
  /** Shows a creature (null: nobody). Rejects if its model cannot be fetched. */
  show(type: MonsterType | null): Promise<void>;
  /** Turns the stand by hand, in radians. */
  turn(by: number): void;
  /** A swing, as in a fight. */
  strike(): void;
  resize(): void;
  dispose(): void;
}

export function createFigureStand(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }): FigureStand {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
  const key = new THREE.DirectionalLight(0xffc890, 3.4);
  key.position.set(1.8, 2.8, 2.6);
  const rim = new THREE.DirectionalLight(0x7fa8ff, 2.6);
  rim.position.set(-2.2, 1.8, -2.4);
  const ember = new THREE.PointLight(0xff7a30, 3, 5);
  ember.position.set(-0.9, 0.25, 1.1);
  scene.add(key, rim, ember, new THREE.HemisphereLight(0x9a8570, 0x1a1418, 1));

  const stand = new THREE.Group();
  scene.add(stand);
  let rig: Rig | null = null;
  let wanted = 0;
  let angle = -0.35;
  let spin = 0;
  let last = 0;
  let frame = 0;
  let live = true;

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  const frameFigure = (height: number) => {
    // the whole figure and its base, with room for a raised arm
    const tall = Math.max(0.9, height * 1.15);
    const far = tall / 2 / Math.tan(((cam.fov / 2) * Math.PI) / 180) / Math.min(1, cam.aspect) + 0.75;
    cam.position.set(0, tall * 0.62 + 0.18, far);
    cam.lookAt(0, tall * 0.44, 0);
  };
  const clear = () => {
    if (!rig) return;
    stand.remove(rig.root);
    rig.dispose();
    rig = null;
  };
  const loop = (now: number) => {
    if (!live) return;
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!opts.reducedMotion) angle += dt * (0.35 + spin);
    spin *= 0.94;
    stand.rotation.y = angle;
    rig?.update(dt, now / 1000);
    renderer.render(scene, cam);
  };
  resize();
  frame = requestAnimationFrame(loop);

  return {
    async show(type) {
      const mine = ++wanted;
      if (!type) {
        clear();
        return;
      }
      await loadFigures([monsterFigure(type)]);
      if (!live || mine !== wanted) return;
      clear();
      // the creature shown before is let go: a phone cannot hold them all
      void loadQuestFigures([monsterFigure(type)]);
      rig = createMonsterRig(type, { seed: 1, quality: 'high', reducedMotion: opts.reducedMotion });
      stand.add(rig.root);
      resize();
      frameFigure(rig.height);
    },
    turn(by) {
      angle += by;
    },
    strike() {
      rig?.play('attack');
    },
    resize() {
      resize();
      if (rig) frameFigure(rig.height);
    },
    dispose() {
      live = false;
      cancelAnimationFrame(frame);
      clear();
      releaseFigures();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
