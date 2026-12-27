// Names floating over the traders and villagers, to find them at a glance.

import * as THREE from 'three';
import type { FolkId } from '../../../src/content/world/folk';
import { buildBoard } from '../../../src/engine/board';
import type { QuestDef } from '../../../src/engine/types';
import { tileToWorld } from '../../../src/render/scene/tiles';
import { FOLK_CATALOG, TRADER_CATALOG } from '../../core/catalog';

export function nameLabels(q: QuestDef, who: (folk: FolkId) => string): THREE.Group {
  const root = new THREE.Group();
  const b = buildBoard(q);
  const add = (x: number, y: number, label: string, color: string) => {
    const sprite = nameSprite(label, color);
    sprite.position.copy(tileToWorld(b, x, y)).y += 1.55;
    root.add(sprite);
  };
  for (const { x, y, trader } of q.traders ?? []) add(x, y, TRADER_CATALOG[trader].label, TRADER_CATALOG[trader].color);
  for (const { x, y, id } of q.folk ?? []) add(x, y, who(id), FOLK_CATALOG[id].color);
  return root;
}

function nameSprite(label: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(18, 15, 12, 0.85)';
  ctx.beginPath();
  ctx.roundRect(4, 4, 248, 56, 14);
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.font = '600 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 34, 236);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false }));
  sprite.scale.set(1.2, 0.3, 1);
  sprite.renderOrder = 999;
  // a click goes through to the tile
  sprite.raycast = () => {};
  return sprite;
}

export function disposeLabels(root: THREE.Group) {
  root.removeFromParent();
  for (const s of root.children as THREE.Sprite[]) {
    s.material.map?.dispose();
    s.material.dispose();
  }
}
