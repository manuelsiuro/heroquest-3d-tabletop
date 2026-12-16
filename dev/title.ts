import * as THREE from 'three';
import { createTitleScene } from '../src/render/title';

// debug: window.camOverride = { pos: [x,y,z], target: [x,y,z] } replaces the scripted camera
const origLookAt = THREE.Object3D.prototype.lookAt;
THREE.Object3D.prototype.lookAt = function (this: THREE.Object3D, ...args: unknown[]) {
  const o = (window as unknown as { camOverride?: { pos: number[]; target: number[] } }).camOverride;
  if (o && this instanceof THREE.PerspectiveCamera) {
    this.position.set(o.pos[0], o.pos[1], o.pos[2]);
    return origLookAt.call(this, o.target[0], o.target[1], o.target[2]);
  }
  return (origLookAt as (...a: unknown[]) => void).apply(this, args);
} as typeof origLookAt;

const params = new URLSearchParams(location.search);
const quality = (params.get('q') as 'low' | 'medium' | 'high') ?? 'high';
const canvas = document.getElementById('c') as HTMLCanvasElement;
let scene = createTitleScene(canvas, { reducedMotion: params.has('rm'), quality });
window.addEventListener('resize', () => scene.resize());
Object.assign(window, {
  scene,
  recreate(q: 'low' | 'medium' | 'high', rm = false) {
    scene.dispose();
    scene = createTitleScene(canvas, { reducedMotion: rm, quality: q });
    Object.assign(window, { scene });
  },
});
let frames = 0;
let last = performance.now();
const fps = document.getElementById('fps')!;
const loop = () => {
  frames++;
  const now = performance.now();
  if (now - last > 1000) {
    fps.textContent = `${quality} ${Math.round((frames * 1000) / (now - last))} fps`;
    frames = 0;
    last = now;
  }
  requestAnimationFrame(loop);
};
loop();
