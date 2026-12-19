// What the procedural props share (props.ts, furniture.ts): a named root over an inner group that
// holds the kit parts, the flames lit on it, and the Prop that flickers them and disposes it all.

import * as THREE from 'three';
import type { Prop } from '../types';
import { createFlames, type FlameSet, type FlameSpec, type FlameStyle } from './flame';
import { instance, type PartDef } from './kit';

export interface Built {
  root: THREE.Group;
  inner: THREE.Group;
  flames: FlameSet[];
  owned: Array<{ dispose(): void }>;
}

export function shell(parts: PartDef[], name: string): Built {
  const root = new THREE.Group();
  root.name = name;
  const inner = new THREE.Group();
  root.add(inner);
  instance(parts, inner);
  return { root, inner, flames: [], owned: [] };
}

export function addFlames(b: Built, specs: FlameSpec[], style: FlameStyle = 'ember', parent: THREE.Object3D = b.inner) {
  if (!specs.length) return;
  const f = createFlames(specs, style);
  parent.add(f.object);
  b.flames.push(f);
}

export function finish(b: Built, extra?: (dt: number, t: number) => void): Prop {
  b.root.updateMatrixWorld(true);
  const hasUpdate = b.flames.length > 0 || !!extra;
  return {
    root: b.root,
    update: hasUpdate
      ? (dt: number, t: number) => {
          for (const f of b.flames) f.update(t);
          extra?.(dt, t);
        }
      : undefined,
    dispose() {
      b.flames.forEach((f) => f.dispose());
      b.owned.forEach((o) => o.dispose());
      b.root.removeFromParent();
    },
  };
}
