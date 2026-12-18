// Keys lying on the floor of a Deep Vaults floor (GameState.keys): a small glowing key in its
// colour on each, shown once its tile is explored. Kept in step by `sync`; the animator plays
// a key picked up (it rises and fades) and a key dropped (it falls and bounces).

import * as THREE from 'three';
import type { Board } from '../../engine/board';
import type { GameState, KeyColor } from '../../engine/types';
import type { Quality } from '../types';
import { Tasks } from '../tasks';
import { createKey } from '../models/doorworks';
import type { SetPiece } from '../models/pieceKit';
import { tileToWorld } from './tiles';

interface KeyMark {
  key: KeyColor;
  prop: SetPiece;
  tile: number;
  busy: boolean;
}

export class KeyMarks {
  readonly root = new THREE.Group();
  private marks = new Map<string, KeyMark>();
  private tasks = new Tasks();

  constructor(
    private b: Board,
    private quality: Quality,
    private explored: (i: number) => boolean,
  ) {
    this.root.name = 'keys';
  }

  private add(key: KeyColor, x: number, y: number): KeyMark {
    const prop = createKey(key, this.quality);
    prop.root.position.copy(tileToWorld(this.b, x, y));
    prop.root.rotation.y = ((x * 7 + y * 13) % 10) * 0.6;
    this.root.add(prop.root);
    const m: KeyMark = { key, prop, tile: y * this.b.w + x, busy: false };
    this.marks.set(`${key}@${x},${y}`, m);
    return m;
  }

  private drop(id: string) {
    const m = this.marks.get(id);
    if (!m) return;
    m.prop.dispose();
    m.prop.root.removeFromParent();
    this.marks.delete(id);
  }

  /** Makes the keys lying about match the state (no animation). */
  sync(s: GameState) {
    const keep = new Set<string>();
    for (const k of s.keys ?? []) {
      const id = `${k.key}@${k.x},${k.y}`;
      keep.add(id);
      if (!this.marks.has(id)) this.add(k.key, k.x, k.y);
    }
    for (const [id, m] of this.marks) if (!keep.has(id) && !m.busy) this.drop(id);
    this.gate();
  }

  /** Only keys on explored ground show. */
  gate() {
    for (const m of this.marks.values()) m.prop.root.visible = m.busy || this.explored(m.tile);
  }

  /** A hero picks up the key at (x, y): it rises, turning, and fades. */
  take(key: KeyColor, x: number, y: number): Promise<void> {
    const id = `${key}@${x},${y}`;
    const m = this.marks.get(id) ?? this.add(key, x, y);
    m.busy = true;
    m.prop.root.visible = true;
    const y0 = m.prop.root.position.y;
    return this.tasks
      .play(0.5, (k) => {
        m.prop.root.position.y = y0 + k * 0.6;
        m.prop.root.scale.setScalar(1 - k * 0.8);
      })
      .then(() => this.drop(id));
  }

  /** A key falls to (x, y) (its carrier fell): it drops in and bounces once. */
  fall(key: KeyColor, x: number, y: number): Promise<void> {
    const id = `${key}@${x},${y}`;
    const m = this.marks.get(id) ?? this.add(key, x, y);
    m.busy = true;
    m.prop.root.visible = true;
    const y0 = tileToWorld(this.b, x, y).y;
    return this.tasks
      .play(0.45, (k) => {
        const h = k < 0.6 ? (1 - k / 0.6) ** 2 * 0.7 : Math.sin(((k - 0.6) / 0.4) * Math.PI) * 0.06;
        m.prop.root.position.y = y0 + h;
      })
      .then(() => {
        m.busy = false;
        this.gate();
      });
  }

  update(dt: number, t: number) {
    this.tasks.tick(dt);
    for (const m of this.marks.values()) if (m.prop.root.visible) m.prop.update(dt, t);
  }

  dispose() {
    this.tasks.cancel();
    for (const id of [...this.marks.keys()]) this.drop(id);
  }
}
