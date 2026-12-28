// The pictures on a gallery page's cards: each packed model drawn once, by a small second renderer, when its card
// comes into view.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { h } from './dom';

export interface Sitter {
  root: THREE.Object3D;
  /** What the picture frames (default: the model's own box). */
  box?: THREE.Box3;
  dispose(): void;
}

const FOV = 26;

/** Pictures of the models `make` builds, turned by `yaw` and seen from `rise` (0: level) above. */
export function thumbnails(make: (id: string) => Promise<Sitter>, yaw: (id: string) => number, rise = 0.24) {
  const drawn = new Map<string, Promise<string>>();
  let line: Promise<unknown> = Promise.resolve();
  let studio: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null;
  const open = () => {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(336, 336, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    const scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight('#ffe2bc', 2.6);
    key.position.set(2, 4, 4);
    const rim = new THREE.DirectionalLight('#ff9a5a', 1.6);
    rim.position.set(-3, 3, -3);
    scene.add(key, rim);
    return { renderer, scene, camera: new THREE.PerspectiveCamera(FOV, 1, 0.01, 50) };
  };
  const draw = async (id: string) => {
    studio ??= open();
    const { renderer, scene, camera } = studio;
    const s = await make(id);
    s.root.rotation.y = yaw(id);
    scene.add(s.root);
    s.root.updateMatrixWorld(true);
    const box = s.box ?? new THREE.Box3().setFromObject(s.root);
    const c = box.getCenter(new THREE.Vector3());
    const d = (box.getSize(new THREE.Vector3()).length() / 2 / Math.sin(((FOV / 2) * Math.PI) / 180)) * 0.93;
    camera.position.set(c.x, c.y + d * rise, c.z + d * Math.sqrt(1 - rise * rise));
    camera.lookAt(c);
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL('image/webp', 0.85);
    s.dispose();
    return url;
  };
  const seen = new IntersectionObserver((list) => {
    for (const { isIntersecting, target } of list) {
      if (!isIntersecting) continue;
      seen.unobserve(target);
      const id = (target as HTMLElement).dataset.entry!;
      let p = drawn.get(id);
      if (!p) {
        p = line.then(() => draw(id));
        line = p.catch(() => undefined);
        drawn.set(id, p);
      }
      p.then(
        (src) => target.replaceChildren(h('img', { src, alt: '' })),
        () => (target.textContent = 'Model missing')
      );
    }
  });
  /** The picture of `id` on its card. */
  return (id: string) => {
    const pic = h('div', { class: 'cat-pic', dataset: { entry: id } }, '…');
    seen.observe(pic);
    return pic;
  };
}
