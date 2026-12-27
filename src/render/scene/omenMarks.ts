// A boss's announced move on the board: its tiles hatched like a warning painted on the floor
// (pattern as well as colour), and over the boss the move's name with the Body it must still lose
// for the move to break. A boss that shakes holds off says so there too. The rules know the
// tiles (engine/traits/omens.ts); this layer only draws them.

import * as THREE from 'three';
import { moveKey } from '../../content/bosses';
import { monsterVisible, steady, visibleOf } from '../../engine/queries';
import { omens, omenTiles } from '../../engine/traits/omens';
import type { GameState } from '../../engine/types';
import { t } from '../../i18n';
import { ownTex } from '../models/kitCache';
import type { Figure } from './figures';

export interface OmenSign {
  id: string;
  /** The tiles the move falls on. */
  tiles: number[];
  /** It falls at the end of this round. */
  now: boolean;
  /** The move's name and the Body to take before it breaks. */
  move?: { name: string; left: number };
  /** It resists holds for now. */
  steady: boolean;
}

/** What there is to mark for each boss the company sees (the tiles it has explored). */
export function omenSigns(s: GameState): OmenSign[] {
  const vis = visibleOf(s);
  const plotting: OmenSign[] = omens(s).map((m) => ({
    id: m.id,
    tiles: omenTiles(s, m).filter((i) => s.explored[i] === 1),
    now: m.omen!.due <= s.round,
    move: { name: t(moveKey(m)!), left: m.omen!.left },
    steady: steady(s, m),
  }));
  const braced = s.monsters.filter((m) => m.alive && !m.omen && steady(s, m) && monsterVisible(s, vis, m)).map((m) => ({ id: m.id, tiles: [], now: false, steady: true }));
  return [...plotting, ...braced];
}

const NOW = new THREE.Color('#ff3b52');
const LATER = new THREE.Color('#ffa63b');
const RESIST = '#a9e4ff';

/** Slanted bars in a broken frame (white on clear). */
const hatchTex = () =>
  ownTex('omen:hatch', 128, (c, s) => {
    const m = 7;
    c.beginPath();
    c.rect(m, m, s - 2 * m, s - 2 * m);
    c.fillStyle = 'rgba(255,255,255,0.22)';
    c.fill();
    c.save();
    c.clip();
    c.strokeStyle = 'rgba(255,255,255,0.8)';
    c.lineWidth = 9;
    for (let k = -s; k < s; k += 26) {
      c.beginPath();
      c.moveTo(k, s);
      c.lineTo(k + s, 0);
      c.stroke();
    }
    c.restore();
    c.strokeStyle = '#fff';
    c.lineWidth = 8;
    c.strokeRect(m, m, s - 2 * m, s - 2 * m);
  });

const W = 512;
const H = 160;
/** How wide a sign stands, in tiles: its words must read on a phone. */
const SIGN = 2.4;

function heart(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  g.moveTo(x, y + r);
  g.bezierCurveTo(x - 1.6 * r, y - 0.1 * r, x - 0.8 * r, y - 1.2 * r, x, y - 0.35 * r);
  g.bezierCurveTo(x + 0.8 * r, y - 1.2 * r, x + 1.6 * r, y - 0.1 * r, x, y + r);
}

function paint(sign: OmenSign): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const line = (text: string, y: number, size: number, color: string, x = W / 2) => {
    g.font = `700 ${size}px Cinzel, Georgia, serif`;
    g.lineWidth = 11;
    g.strokeStyle = 'rgba(10,6,4,0.92)';
    g.strokeText(text, x, y, W - 16);
    g.fillStyle = color;
    g.fillText(text, x, y, W - 16);
  };
  const { move } = sign;
  if (move) {
    line(move.name, 44, 44, '#ffd7c2');
    const x = W / 2 + (sign.steady ? -170 : -18);
    heart(g, x, 104, 20);
    g.lineWidth = 9;
    g.strokeStyle = 'rgba(10,6,4,0.92)';
    g.stroke();
    g.fillStyle = '#ff5a4a';
    g.fill();
    // a crack through it: what breaks the move
    g.beginPath();
    g.moveTo(x + 3, 92);
    g.lineTo(x - 5, 102);
    g.lineTo(x + 4, 108);
    g.lineTo(x - 1, 121);
    g.lineWidth = 4;
    g.stroke();
    line(String(move.left), 106, 42, '#fff1dc', x + 40);
  }
  if (sign.steady) line(t('omen.steadyShort'), move ? 106 : 120, move ? 32 : 44, RESIST, move ? W / 2 + 60 : W / 2);
  return canvas;
}

export class OmenMarks {
  readonly root = new THREE.Group();
  private geo = new THREE.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2);
  private floors: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private labels = new Map<string, { sprite: THREE.Sprite; key: string }>();
  private shown: readonly OmenSign[] = [];

  constructor(
    private figure: (id: string) => Figure | undefined,
    private at: (i: number) => THREE.Vector3
  ) {
    this.root.name = 'omens';
    this.root.userData.noAO = true;
  }

  /** Shows these signs and no other. */
  set(signs: readonly OmenSign[]) {
    this.shown = signs;
    for (const f of this.floors) {
      f.removeFromParent();
      f.material.dispose();
    }
    // (a tile two moves mark shows the sooner one)
    const tiles = new Map<number, boolean>();
    for (const sign of signs) for (const i of sign.tiles) tiles.set(i, tiles.get(i) || sign.now);
    this.floors = [...tiles].map(([i, now]) => {
      const f = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ map: hatchTex(), color: now ? NOW : LATER, transparent: true, depthWrite: false, toneMapped: false }));
      f.position.copy(this.at(i)).setY(0.045);
      f.renderOrder = 1;
      f.userData.noAO = true;
      this.root.add(f);
      return f;
    });
    const keep = new Set(signs.map((sign) => sign.id));
    for (const id of [...this.labels.keys()]) if (!keep.has(id)) this.unlabel(id);
    for (const sign of signs) {
      const key = JSON.stringify([sign.move, sign.steady]);
      if (this.labels.get(sign.id)?.key === key) continue;
      this.unlabel(sign.id);
      const map = new THREE.CanvasTexture(paint(sign));
      map.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
      sprite.renderOrder = 9;
      sprite.center.set(0.5, 0);
      sprite.userData.noAO = true;
      sprite.visible = false;
      this.root.add(sprite);
      this.labels.set(sign.id, { sprite, key });
    }
  }

  /** How high the sign over this figure stands (0: it has none in sight). */
  heightOver(id: string): number {
    return this.labels.get(id)?.sprite.visible ? (SIGN * H) / W : 0;
  }

  /** The move of this boss is over (it fell, or broke): its marks go before the state says so. */
  drop(id: string) {
    if (this.shown.some((sign) => sign.id === id)) this.set(this.shown.filter((sign) => sign.id !== id));
  }

  private unlabel(id: string) {
    const l = this.labels.get(id);
    if (!l) return;
    l.sprite.removeFromParent();
    l.sprite.material.map?.dispose();
    l.sprite.material.dispose();
    this.labels.delete(id);
  }

  update(time: number, reduced: boolean) {
    const beat = reduced ? 0.8 : 0.72 + 0.2 * Math.sin(time * 3.4);
    for (const f of this.floors) f.material.opacity = beat;
    for (const [id, { sprite }] of this.labels) {
      const f = this.figure(id);
      sprite.visible = Boolean(f?.shown && f.rig.root.visible);
      if (!f || !sprite.visible) continue;
      const p = f.rig.root.position;
      sprite.position.set(p.x, p.y + f.rig.height + 0.12, p.z);
      sprite.scale.set(SIGN, (SIGN * H) / W, 1);
    }
  }

  dispose() {
    this.set([]);
    this.geo.dispose();
    this.root.removeFromParent();
  }
}
