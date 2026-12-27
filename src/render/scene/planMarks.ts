// What the foes in sight mean to do, over their heads on the heroes' turn: a small medallion with
// the face of the hero they are after, ringed in that hero's colour, and the sign of the act (a
// blade, an arrow, a star for a move of its own, a flame for a rite, a link for one held fast).
// The plans come from the rules (engine/ai.ts foePlans); this layer only draws them.

import * as THREE from 'three';
import { HEROES } from '../../content/heroes';
import type { FoePlan } from '../../engine/ai';
import type { HeroClass } from '../../engine/types';
import { getPortrait } from '../portraits';
import type { Figure } from './figures';

type Sign = Exclude<FoePlan['kind'], 'approach' | 'omen'>;

const SIZE = 128;
const SIGN_COLOR: Record<Sign, string> = { strike: '#ff6a4a', shoot: '#ffc05a', power: '#ff9ad8', ritual: '#ff4a2a', held: '#9fe0ff' };

/** Each sign's strokes on a 24-unit grid. */
const SIGN: Record<Sign, string> = {
  strike: 'M5 19 L18 6 M18 6 L19.5 4.5 M4.5 13.5 L10.5 19.5 M7.5 16.5 L4 20',
  shoot: 'M4 20 L19 5 M19 5 L12.5 5.6 M19 5 L18.4 11.5 M4 20 L4.6 16 M4 20 L8 19.4',
  power: 'M12 3 L14.4 9.6 L21 12 L14.4 14.4 L12 21 L9.6 14.4 L3 12 L9.6 9.6 Z',
  ritual: 'M12 3 C15 8 18 10 18 14.5 C18 18.5 15.3 21 12 21 C8.7 21 6 18.5 6 14.5 C6 11.5 8 10 9 8 C9.8 10 10.8 11 11.6 11.2 C10.8 8 11 5.5 12 3 Z',
  held: 'M9.5 14.5 L14.5 9.5 M11 7.5 L13.5 5 A3.6 3.6 0 0 1 18.8 10.3 L16.3 12.8 M13 16.5 L10.5 19 A3.6 3.6 0 0 1 5.2 13.7 L7.7 11.2',
};

function paint(g: CanvasRenderingContext2D, sign: Sign, hero: HeroClass | undefined, face: CanvasImageSource | null) {
  g.clearRect(0, 0, SIZE, SIZE);
  const c = SIZE / 2;
  const r = 46;
  const rim = hero ? HEROES[hero].color : SIGN_COLOR[sign];
  g.save();
  g.beginPath();
  g.arc(c, c, r, 0, Math.PI * 2);
  g.fillStyle = '#140d09';
  g.fill();
  g.clip();
  if (hero && face) g.drawImage(face, c - r, c - r, r * 2, r * 2);
  g.restore();
  g.lineWidth = 13;
  g.strokeStyle = 'rgba(8,5,3,0.9)';
  g.beginPath();
  g.arc(c, c, r + 3, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 7;
  g.strokeStyle = rim;
  g.stroke();
  // the sign: alone in the middle, or on the medallion's shoulder beside a face
  const size = hero ? 58 : 78;
  const [x, y] = hero ? [SIZE - size, SIZE - size] : [c - size / 2, c - size / 2];
  if (hero) {
    g.beginPath();
    g.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    g.fillStyle = 'rgba(12,7,4,0.95)';
    g.fill();
  }
  g.save();
  g.translate(x + size * 0.12, y + size * 0.12);
  g.scale((size * 0.76) / 24, (size * 0.76) / 24);
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 3;
  g.strokeStyle = SIGN_COLOR[sign];
  const p = new Path2D(SIGN[sign]);
  if (sign === 'power' || sign === 'ritual') {
    g.fillStyle = SIGN_COLOR[sign];
    g.fill(p);
  }
  g.stroke(p);
  g.restore();
}

interface Mark {
  sprite: THREE.Sprite;
  key: string;
}

export class PlanMarks {
  readonly root = new THREE.Group();
  private marks = new Map<string, Mark>();
  private textures = new Map<string, THREE.CanvasTexture>();

  constructor(private figure: (id: string) => Figure | undefined) {
    this.root.name = 'plans';
    this.root.userData.noAO = true;
  }

  private texture(sign: Sign, hero: HeroClass | undefined): THREE.CanvasTexture {
    const face = hero ? getPortrait(hero) : null;
    const key = `${sign}|${hero ?? ''}|${face ? 1 : 0}`;
    const had = this.textures.get(key);
    if (had) return had;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const g = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    paint(g, sign, hero, null);
    if (face) {
      const img = new Image();
      img.onload = () => {
        paint(g, sign, hero, img);
        tex.needsUpdate = true;
      };
      img.src = face;
    }
    this.textures.set(key, tex);
    return tex;
  }

  /** Shows these plans and no other (none: an empty list). */
  set(plans: readonly FoePlan[]) {
    const keep = new Set<string>();
    for (const p of plans) {
      // (an announced move has marks of its own: omenMarks.ts)
      if (p.kind === 'approach' || p.kind === 'omen') continue;
      keep.add(p.id);
      const key = `${p.kind}|${p.hero ?? ''}`;
      const m = this.marks.get(p.id);
      if (m?.key === key) continue;
      if (m) {
        m.key = key;
        m.sprite.material.map = this.texture(p.kind, p.hero);
        continue;
      }
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture(p.kind, p.hero), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
      // beside the head, not on it: over it, the medallion hides the foe's face and the hero behind
      sprite.center.set(-0.12, 0.3);
      sprite.renderOrder = 8;
      sprite.userData.noAO = true;
      sprite.visible = false;
      this.root.add(sprite);
      this.marks.set(p.id, { sprite, key });
    }
    for (const [id, m] of this.marks) if (!keep.has(id)) this.drop(id, m);
  }

  private drop(id: string, m: Mark) {
    m.sprite.removeFromParent();
    m.sprite.material.dispose();
    this.marks.delete(id);
  }

  update(time: number, reduced: boolean) {
    let k = 0;
    for (const [id, m] of this.marks) {
      const f = this.figure(id);
      m.sprite.visible = Boolean(f?.shown && f.rig.root.visible);
      if (!f || !m.sprite.visible) continue;
      const p = f.rig.root.position;
      const bob = reduced ? 0 : Math.sin(time * 2.2 + k++) * 0.025;
      m.sprite.position.set(p.x, p.y + f.rig.height + 0.02 + bob, p.z);
      m.sprite.scale.setScalar(0.42);
    }
  }

  dispose() {
    for (const [id, m] of this.marks) this.drop(id, m);
    for (const t of this.textures.values()) t.dispose();
    this.textures.clear();
    this.root.removeFromParent();
  }
}
