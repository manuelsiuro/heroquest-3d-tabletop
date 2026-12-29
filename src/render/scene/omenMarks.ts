// A boss's announced move on the board: its tiles hatched like a warning painted on the floor
// (pattern as well as colour), and over the boss the move's name with the Body it must still lose
// for the move to break. A boss that shakes holds off says so there too. The rules know the
// tiles (engine/traits/omens.ts); this layer only draws them.

import * as THREE from 'three';
import { moveKey } from '../../content/bosses';
import { monsterVisible, steady, visibleOf } from '../../engine/queries';
import { omenHavens, omens, omenTiles } from '../../engine/traits/omens';
import type { GameState } from '../../engine/types';
import { t } from '../../i18n';
import { ownTex } from '../models/kitCache';
import type { Figure } from './figures';

export interface OmenSign {
  id: string;
  /** The tiles the move falls on. */
  tiles: number[];
  /** The tiles a hero is safe on, for a move that falls on whoever left them. */
  havens: number[];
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
    havens: omenHavens(m).filter((i) => s.explored[i] === 1),
    now: m.omen!.due <= s.round,
    move: { name: t(moveKey(m)!), left: m.omen!.left },
    steady: steady(s, m),
  }));
  const braced = s.monsters.filter((m) => m.alive && !m.omen && steady(s, m) && monsterVisible(s, vis, m)).map((m) => ({ id: m.id, tiles: [], havens: [], now: false, steady: true }));
  return [...plotting, ...braced];
}

const NOW = new THREE.Color('#ff3b52');
const LATER = new THREE.Color('#ffa63b');
const HAVEN = new THREE.Color('#9fe8d0');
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
    // a dark bar under each bright one: it must read on ice, on sand and on white marble
    for (const [w, color] of [[15, 'rgba(0,0,0,0.42)'], [9, 'rgba(255,255,255,0.8)']] as const)
      for (let k = -s; k < s; k += 26) {
        c.strokeStyle = color;
        c.lineWidth = w;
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

/** Four quiet corners and a dot, nothing across them: stay here (white on clear). */
const havenTex = () =>
  ownTex('omen:haven', 128, (c, s) => {
    const [m, arm] = [13, 30];
    c.fillStyle = 'rgba(255,255,255,0.16)';
    c.beginPath();
    c.roundRect(m, m, s - 2 * m, s - 2 * m, 16);
    c.fill();
    c.lineCap = c.lineJoin = 'round';
    // a dark edge first: it must read on ice and on white marble
    for (const [w, color] of [[15, 'rgba(0,0,0,0.55)'], [8, '#fff']] as const) {
      c.lineWidth = w;
      c.strokeStyle = c.fillStyle = color;
      for (const [x, y, dx, dy] of [[m, m, 1, 1], [s - m, m, -1, 1], [m, s - m, 1, -1], [s - m, s - m, -1, -1]]) {
        c.beginPath();
        c.moveTo(x + dx * arm, y);
        c.lineTo(x, y);
        c.lineTo(x, y + dy * arm);
        c.stroke();
      }
      c.beginPath();
      c.arc(s / 2, s / 2, w / 2 + 3, 0, Math.PI * 2);
      c.fill();
    }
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
    const tiles = new Map<number, THREE.Color>();
    for (const sign of signs) for (const i of sign.tiles) if (tiles.get(i) !== NOW) tiles.set(i, sign.now ? NOW : LATER);
    for (const sign of signs) for (const i of sign.havens) if (!tiles.has(i)) tiles.set(i, HAVEN);
    this.floors = [...tiles].map(([i, color]) => {
      const f = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ map: color === HAVEN ? havenTex() : hatchTex(), color, transparent: true, depthWrite: false, toneMapped: false }));
      f.position.copy(this.at(i)).setY(0.045);
      // over embers and burning light, not under them
      f.renderOrder = 2;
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
    // (what is safe does not pulse)
    for (const f of this.floors) f.material.opacity = f.material.map === havenTex() ? 0.8 : beat;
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
