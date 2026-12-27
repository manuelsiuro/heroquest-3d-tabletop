// The shield over a hero on guard: the same sign as the Guard button's, in a dark disc that reads on any floor.
// (planMarks.ts wears it on a foe's medallion when a guard will stop it.)

import * as THREE from 'three';

const SIZE = 64;
const COLOR = '#a8d4ff';

/** The shield on a 24-unit grid. */
const SHIELD = 'M12 3 L19.5 5.7 V11 C19.5 15.6 16.2 19 12 20.6 C7.8 19 4.5 15.6 4.5 11 V5.7 Z';

/** Draws the disc and its shield, `size` wide, from (x, y). */
export function paintShield(g: CanvasRenderingContext2D, x: number, y: number, size: number) {
  g.save();
  g.translate(x, y);
  g.scale(size / 24, size / 24);
  g.beginPath();
  g.arc(12, 12, 12, 0, Math.PI * 2);
  g.fillStyle = 'rgba(12,7,4,0.95)';
  g.fill();
  g.translate(2.4, 2.4);
  g.scale(0.8, 0.8);
  const p = new Path2D(SHIELD);
  g.fillStyle = '#23456e';
  g.fill(p);
  g.lineWidth = 2.6;
  g.lineJoin = 'round';
  g.strokeStyle = COLOR;
  g.stroke(p);
  g.restore();
}

let texture: THREE.CanvasTexture | null = null;

/** A shield to stand beside a figure's head; its material is the caller's to free. */
export function guardSprite(): THREE.Sprite {
  if (!texture) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    paintShield(canvas.getContext('2d')!, 0, 0, SIZE);
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  s.center.set(-0.2, 0.3);
  s.scale.setScalar(0.3);
  s.renderOrder = 8;
  s.userData.noAO = true;
  return s;
}

export function disposeGuardMark() {
  texture?.dispose();
  texture = null;
}
