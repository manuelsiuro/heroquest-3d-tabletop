// Dev preview of the title screen's 3D scene behind a stand-in menu (dashboard: /dev/#/title).
// Console: window.camOverride = { pos: [x,y,z], target: [x,y,z] } replaces the scripted camera.
import { panel, query, readout } from './kit/page';
import '@fontsource/cinzel/700.css';
import * as THREE from 'three';
import { createTitleScene } from '../src/render/title';
import { qualitySelect, startQuality } from './stage';

declare global {
  interface Window {
    camOverride?: { pos: [number, number, number]; target: [number, number, number] };
  }
}

const origLookAt = THREE.Object3D.prototype.lookAt;
THREE.Object3D.prototype.lookAt = function (this: THREE.Object3D, ...args: unknown[]) {
  const o = window.camOverride;
  if (o && this instanceof THREE.PerspectiveCamera) {
    this.position.set(...o.pos);
    return origLookAt.call(this, ...o.target);
  }
  return (origLookAt as (...a: unknown[]) => void).apply(this, args);
} as typeof origLookAt;

let quality = startQuality('high');
let reducedMotion = query.flag('rm');
const canvas = document.getElementById('c') as HTMLCanvasElement;
let scene = createTitleScene(canvas, { reducedMotion, quality });
window.addEventListener('resize', () => scene.resize());
function recreate(q = quality, rm = reducedMotion) {
  quality = q;
  reducedMotion = rm;
  scene.dispose();
  scene = createTitleScene(canvas, { reducedMotion: rm, quality: q });
  Object.assign(window, { scene });
}
Object.assign(window, { scene, recreate });

const ui = panel('Title scene');
const render = ui.section('Render');
qualitySelect(render, quality, (q) => recreate(q));
render.switch('Reduced motion', reducedMotion, (on) => {
  query.set('rm', on);
  recreate(quality, on);
});
render.switch('Stand-in menu', true, (on) => (document.querySelector<HTMLElement>('.menu')!.hidden = !on));

const info = readout();
let frames = 0;
let last = performance.now();
const loop = () => {
  frames++;
  const now = performance.now();
  if (now - last > 1000) {
    info(`${quality} · ${Math.round((frames * 1000) / (now - last))} fps`);
    frames = 0;
    last = now;
  }
  requestAnimationFrame(loop);
};
loop();
