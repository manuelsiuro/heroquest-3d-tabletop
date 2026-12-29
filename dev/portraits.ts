// The heroes' faces for the menus and the board's marks, rendered from their models: the picture made now beside
// the one the game shows (public/portraits). Save them when a model changes.
import { readout } from './kit/page';
import * as THREE from 'three';
import { HEROES } from '../src/content/heroes';
import { HERO_ORDER, type HeroClass } from '../src/engine/types';
import { portraitUrl } from '../src/lib/portraitUrl';
import { createHeroRig, loadFigures } from '../src/render/models';

const SIZE = 192;
const say = readout();
say('Rendering the heroes…');

const canvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(SIZE, SIZE, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
const key = new THREE.DirectionalLight(0xffd2a0, 3.2);
key.position.set(1.5, 2.5, 2.5);
const rim = new THREE.DirectionalLight(0x7fa8ff, 2.2);
rim.position.set(-2, 1.5, -2);
scene.add(key, rim, new THREE.HemisphereLight(0x9a8570, 0x1a1418, 1.1));

function render(cls: HeroClass): Promise<Blob> {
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
  scene.remove(rig.root, fill);
  rig.dispose();
  return new Promise((done) => canvas.toBlob((b) => done(b!), 'image/webp', 0.92));
}

await loadFigures(HERO_ORDER);
const made = new Map<HeroClass, Blob>();
for (const cls of HERO_ORDER) {
  const blob = await render(cls);
  made.set(cls, blob);
  const now = URL.createObjectURL(blob);
  const fig = document.createElement('figure');
  fig.innerHTML = `<div><img src="${now}" alt="now"><img src="${portraitUrl(cls)}" alt="in the game"></div><figcaption>${cls} (${Math.round(blob.size / 1024)} KB): now, in the game</figcaption>`;
  document.getElementById('heads')!.append(fig);
}
const save = document.getElementById('save') as HTMLButtonElement;
save.disabled = false;
save.onclick = async () => {
  for (const [cls, body] of made) {
    const res = await fetch(`/__dev/portrait/${cls}`, { method: 'PUT', body });
    if (!res.ok) return say(`${cls} was not saved: ${await res.text()}`);
  }
  say('Saved in public/portraits/. Reload to see them on the right.');
};
say('Ready.');
document.body.dataset.ready = 'yes';
