// What the two galleries (catalogue.ts, scenery.ts) share: a filter over the cards, the keys that go from one
// model to the next, and what a model weighs.
import * as THREE from 'three';
import { h } from './dom';

/** A select that narrows the cards; its first line, the label, is no filter at all. */
export function choice(label: string, options: Array<[value: string, text: string]>, value: string, pick: (value: string) => void) {
  const sel = h('select', { class: 'select', 'aria-label': label });
  sel.add(new Option(label, ''));
  for (const [v, t] of options) sel.add(new Option(t, v, false, v === value));
  sel.onchange = () => pick(sel.value);
  return sel;
}

/** The arrows go to the next model and the one before, Escape back to the cards; not while something is written. */
export function galleryKeys(on: { open(): boolean; step(d: number): void; back(): void }) {
  addEventListener('keydown', (e) => {
    if (!on.open() || (e.target as HTMLElement).matches('input, textarea, select')) return;
    if (e.key === 'ArrowRight') on.step(1);
    else if (e.key === 'ArrowLeft') on.step(-1);
    else if (e.key === 'Escape') on.back();
  });
}

/** The triangles and draw calls of a model, without its flames and shadows. */
export function count(root: THREE.Object3D) {
  let tris = 0;
  let draws = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !(m.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
    draws++;
    tris += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
  });
  return { tris, draws };
}

/** The size of a file, filled in when it is known. */
export function fileSize(url: string, most: number) {
  const dd = h('dd', null, '…');
  void fetch(url)
    .then((r) => r.blob())
    .then((b) => (dd.textContent = `${Math.round(b.size / 1024)} KB of ${most / 1024}`));
  return dd;
}
