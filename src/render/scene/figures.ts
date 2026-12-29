// The figures on the board (heroes, monsters, the companion): placing and fading them, the
// active hero's and the targets' highlights, an elite's aura and rim, a chanting cultist's red
// rim, ice and wards, and their moves (a step, a slide, a stumble, a fall, rising out of the
// floor). The World owns this layer and plays the moves the animator asks for.

import type { FolkId } from '../../content/world/folk';
import * as THREE from 'three';
import { HEROES } from '../../content/heroes';
import type { EliteTrait, GameState, HeroClass, MonsterState, TraderState } from '../../engine/types';
import { createMonsterRig, createTraderRig, createFolkRig } from '../models';
import { createEliteAura, type AuraProp } from '../models/eliteAura';
import type { SetPiece } from '../models/pieceKit';
import { boardOfState } from '../../engine/queries';
import { onGuard } from '../../engine/guard';
import { disposeGuardMark, guardSprite } from './guardMark';
import { createTraderStall } from '../models/traderStall';
import type { Quality, Rig, RigAnim, SceneHost } from '../types';
import { STRIKE_AT } from '../models/motion';
import { easeOutCubic, hashStr } from '../../lib/math';
import { disposeWeb, disposeWebCache, webMesh } from './webs';

export type FigureKey = string; // 'hero:<cls>' | 'monster:<id>' | 'companion' | 'trader:<id>' | 'folk:<id>'

/** What the figures need from the scene that owns them. */
export type FigureHost = Pick<SceneHost, 'fx' | 'shake' | 'reduced' | 'facing' | 'addLight'> & {
  /** World position of a tile's centre on the floor. */
  world(x: number, y: number): THREE.Vector3;
  tween(dur: number, fn: (k: number) => void): Promise<void>;
  /** Glide the camera to a tile. */
  focus(x: number, y: number): void;
  /** Glide the camera there if it is far from the view's centre. */
  keepInView(p: THREE.Vector3): void;
  /** A figure is moving to `to` (a big board brings a parked one back if `to` is near the view, see stream.ts). */
  moved?(root: THREE.Object3D, to: THREE.Vector3): void;
};

export interface Figure {
  rig: Rig;
  x: number;
  y: number;
  shown: boolean;
  fade: number;
  ice?: THREE.Mesh;
  ward?: THREE.Mesh;
  /** A hero on guard: the shield over their shoulder. */
  guard?: THREE.Sprite;
  /** A hero held by a gloom weaver's web. */
  web?: THREE.Group;
  /** An elite's trait: its aura at the base and a faint rim of its colour. */
  elite?: EliteTrait;
  aura?: AuraProp;
  /** A trader's rug, crate and candle. */
  stall?: SetPiece;
  /** A flare of the aura as the elite acts, decaying from 1. */
  flare?: number;
  /** A cultist chanting a ritual: a pulsing red rim. */
  chant?: boolean;
  /** Hero finished their turn this round (dimmed tint). */
  done?: boolean;
  /** Original scale of the rig root (for fade scaling without disturbing boss scale). */
  baseScale: number;
}

/** Each elite trait's colour (its rim on the figure and its flare). */
const ELITE_COLOR: Record<EliteTrait, string> = { burning: '#ff5a1a', armoured: '#7fa8ff', swift: '#bfffe8', vampiric: '#d01430' };
const AURA_BASE = 0.8;
/** The ring round a base: a foe's (a hero's is their own colour; everyone else on their side has a calm grey-green). */
const FOE_RING = '#e0321c';
const ALLY_RING = '#6fae8e';

const TMP = new THREE.Vector3();

export class FigureLayer {
  private figures = new Map<FigureKey, Figure>();
  private activeKey: FigureKey | null = null;
  /** The tier the quest's figures are made for: fixed at load, so a figure that joins after a
   *  mid-quest tier change needs no new shader. */
  rigQuality: Quality = 'high';
  /** The setting's stage light on the figures (see Rig.setStageLight). */
  stage: { fill: number; rim: THREE.ColorRepresentation; amount: number } = { fill: 0, rim: 0xffffff, amount: 0 };

  constructor(
    private level: THREE.Group,
    private host: FigureHost,
  ) {}

  get(key: FigureKey): Figure | undefined {
    return this.figures.get(key);
  }

  /** The active hero's figure (null: none). */
  active(): Figure | null {
    return (this.activeKey && this.figures.get(this.activeKey)) || null;
  }

  add(key: FigureKey, rig: Rig, x: number, y: number, shown: boolean) {
    rig.root.position.copy(this.host.world(x, y));
    rig.root.visible = shown;
    rig.root.traverse((o) => (o.userData.figure = key));
    // its parts are its own, never drawn as a big board's batched props (see batch.ts)
    rig.root.userData.noBatch = true;
    rig.setStageLight?.(this.stage.fill, this.stage.rim, this.stage.amount);
    const hero = key.startsWith('hero:') ? HEROES[key.slice(5) as HeroClass] : undefined;
    rig.setSide?.(key.startsWith('monster:') ? 'foe' : 'friend', key.startsWith('monster:') ? FOE_RING : (hero?.color ?? ALLY_RING));
    this.level.add(rig.root);
    this.figures.set(key, { rig, x, y, shown, fade: shown ? 1 : 0, baseScale: rig.root.scale.x || 1 });
    // face the nearest open direction
    rig.root.rotation.y = this.host.facing(x, y);
  }

  addMonster(m: MonsterState, shown: boolean) {
    if (this.figures.has(`monster:${m.id}`)) return;
    const rig = createMonsterRig(m.type, {
      seed: hashStr(m.id),
      quality: this.rigQuality,
      boss: m.boss,
      reducedMotion: this.host.reduced(),
    });
    this.add(`monster:${m.id}`, rig, m.x, m.y, shown);
    this.setElite(`monster:${m.id}`, m.elite);
  }

  /** A trader on the map, on their rug, turned to the room; hidden until their tile is seen. */
  addTrader(t: TraderState, tile: number, facing: number) {
    const key = `trader:${t.id}`;
    const rig = createTraderRig(t.trader, { seed: hashStr(t.id + t.trader), quality: this.rigQuality, reducedMotion: this.host.reduced() });
    this.add(key, rig, t.x, t.y, false);
    rig.root.rotation.y = facing;
    const f = this.figures.get(key)!;
    f.stall = createTraderStall(t.trader, this.rigQuality);
    rig.root.add(f.stall.root);
    if (f.stall.light) this.host.addLight(f.stall.light, tile, rig.root);
  }

  /** One of the vale's people, where they stand all quest long. */
  addFolk(id: FolkId, x: number, y: number, facing: number) {
    const rig = createFolkRig(id, { seed: hashStr(id), quality: this.rigQuality, reducedMotion: this.host.reduced() });
    this.add(`folk:${id}`, rig, x, y, false);
    rig.root.rotation.y = facing;
  }

  /** An elite's aura at its base and a faint rim of its trait's colour (undefined: none). */
  setElite(key: FigureKey, trait: EliteTrait | undefined) {
    const f = this.figures.get(key);
    if (!f || f.elite === trait) return;
    if (f.aura) {
      f.aura.dispose();
      f.aura = undefined;
    }
    f.elite = trait;
    if (trait) {
      f.aura = createEliteAura(trait, this.rigQuality, 0.34);
      f.aura.setStrength(AURA_BASE);
      f.rig.root.add(f.aura.root);
    }
    if (!f.chant) f.rig.setTint?.(trait ? ELITE_COLOR[trait] : null, 0.22);
  }

  /** An elite acts: its aura flares and a ring of its colour runs out at its feet. */
  eliteFlare(key: FigureKey) {
    const f = this.figures.get(key);
    if (!f?.elite || !f.shown) return;
    f.flare = 1;
    f.rig.pulse?.(ELITE_COLOR[f.elite], 0.6);
    this.host.fx.eliteFlare(f.rig.root.position, ELITE_COLOR[f.elite]);
  }

  isElite(key: FigureKey) {
    return Boolean(this.figures.get(key)?.elite);
  }

  /** A cultist's chant: a pulsing red rim while its ritual runs. */
  setChant(key: FigureKey, on: boolean) {
    const f = this.figures.get(key);
    if (!f || Boolean(f.chant) === on) return;
    f.chant = on;
    if (!on) f.rig.setTint?.(f.elite ? ELITE_COLOR[f.elite] : null, 0.22);
  }

  has(key: FigureKey) {
    return this.figures.has(key);
  }

  tileOf(key: FigureKey): [number, number] | null {
    const f = this.figures.get(key);
    return f ? [f.x, f.y] : null;
  }

  /** Chest-height world point of a figure (or a tile). */
  chest(keyOrTile: FigureKey | [number, number]): THREE.Vector3 {
    if (Array.isArray(keyOrTile)) return this.host.world(keyOrTile[0], keyOrTile[1]).setY(0.5);
    const f = this.figures.get(keyOrTile);
    if (!f) return new THREE.Vector3();
    return f.rig.root.position.clone().setY(Math.max(0.35, f.rig.height * 0.6));
  }

  head(key: FigureKey): THREE.Vector3 {
    const f = this.figures.get(key);
    if (!f) return new THREE.Vector3();
    return f.rig.root.position.clone().setY(f.rig.height + 0.15);
  }

  setShown(key: FigureKey, shown: boolean) {
    const f = this.figures.get(key);
    if (!f || f.shown === shown) return;
    f.shown = shown;
    if (shown) f.rig.root.visible = true;
  }

  /** A hero lies where they fell until somebody helps them up. */
  setDown(key: FigureKey, down: boolean) {
    const f = this.figures.get(key);
    if (down) this.setGuard(key, false);
    f?.rig.setDown?.(down);
    if (f && down) f.rig.setHighlight(0);
  }

  face(key: FigureKey, x: number, y: number) {
    const f = this.figures.get(key);
    if (!f) return;
    const p = this.host.world(x, y);
    const dx = p.x - f.rig.root.position.x;
    const dz = p.z - f.rig.root.position.z;
    if (Math.abs(dx) + Math.abs(dz) < 0.01) return;
    const target = Math.atan2(dx, dz);
    const from = f.rig.root.rotation.y;
    const diff = Math.atan2(Math.sin(target - from), Math.cos(target - from));
    void this.host.tween(this.host.reduced() ? 0.01 : 0.16, (k) => (f.rig.root.rotation.y = from + diff * k));
  }

  /** Walks one tile (with turn and bob). */
  async stepTo(key: FigureKey, x: number, y: number, dur: number) {
    const f = this.figures.get(key);
    if (!f) return;
    this.face(key, x, y);
    const from = f.rig.root.position.clone();
    const to = this.host.world(x, y);
    f.x = x;
    f.y = y;
    this.host.moved?.(f.rig.root, to);
    f.rig.setMoving(true);
    await this.host.tween(dur, (k) => f.rig.root.position.lerpVectors(from, to, k));
    if (key === this.activeKey || key.startsWith('hero:')) this.host.keepInView(to);
  }

  stopMoving(key: FigureKey) {
    this.figures.get(key)?.rig.setMoving(false);
  }

  /** Sliding push (gale) without a walk cycle. */
  async slide(key: FigureKey, x: number, y: number, dur: number) {
    const f = this.figures.get(key);
    if (!f) return;
    // thrown or dragged off the tile they guarded
    this.setGuard(key, false);
    const from = f.rig.root.position.clone();
    const to = this.host.world(x, y);
    f.x = x;
    f.y = y;
    this.host.moved?.(f.rig.root, to);
    await this.host.tween(dur, (k) => f.rig.root.position.lerpVectors(from, to, 1 - (1 - k) * (1 - k)));
  }

  anim(key: FigureKey, a: RigAnim): number {
    const f = this.figures.get(key);
    if (!f) return 0;
    if (a === 'death') {
      // the aura and the chant die with the figure
      f.aura?.setStrength(0);
      f.chant = false;
      f.flare = 0;
    }
    return f.rig.play(a);
  }

  /** It gives up and sits down where it is: its aura and its chant go out, the figure stays. Seconds it takes. */
  sit(key: FigureKey): number {
    const f = this.figures.get(key);
    if (!f?.rig.sit) return 0;
    f.aura?.setStrength(0);
    f.chant = false;
    f.flare = 0;
    f.rig.setHighlight(0);
    return f.rig.sit();
  }

  /** When the blow of that animation lands, as a share of its length. */
  beat(key: FigureKey, a: RigAnim): number {
    return this.figures.get(key)?.rig.beat?.(a) ?? STRIKE_AT;
  }

  /** A blow from `from` pushes `key` back by `dist` tiles, or (`aside`) it steps out of the way; it settles by itself. */
  knock(key: FigureKey, from: FigureKey, dist: number, aside = false) {
    const f = this.figures.get(key);
    const by = this.figures.get(from);
    if (!f || !by || f === by) return;
    TMP.subVectors(f.rig.root.position, by.rig.root.position).setY(0);
    if (TMP.lengthSq() < 1e-4) return;
    TMP.normalize().multiplyScalar(dist);
    f.rig.knock?.(aside ? -TMP.z : TMP.x, aside ? TMP.x : TMP.z);
  }

  /** Removes a figure after its death animation finished. */
  remove(key: FigureKey) {
    const f = this.figures.get(key);
    if (!f) return;
    f.rig.root.removeFromParent();
    f.aura?.dispose();
    f.rig.dispose();
    f.ice?.geometry.dispose();
    f.ward?.geometry.dispose();
    f.guard?.material.dispose();
    if (f.web) disposeWeb(f.web);
    this.figures.delete(key);
  }

  /** Sinks a figure into the stairs. */
  async descend(key: FigureKey) {
    const f = this.figures.get(key);
    if (!f) return;
    const y0 = f.rig.root.position.y;
    await this.host.tween(0.6, (k) => {
      f.rig.root.position.y = y0 - k * 0.9;
      f.rig.root.scale.setScalar(1 - k * 0.3);
    });
    f.shown = false;
    f.rig.root.visible = false;
    f.rig.root.position.y = y0;
    f.rig.root.scale.setScalar(1);
  }

  async appear(key: FigureKey) {
    const f = this.figures.get(key);
    if (!f) return;
    f.shown = true;
    f.rig.root.visible = true;
    const y0 = f.rig.root.position.y;
    await this.host.tween(this.host.reduced() ? 0.01 : 0.45, (k) => {
      const e = easeOutCubic(k);
      f.rig.root.scale.setScalar(0.2 + 0.8 * e);
      f.rig.root.position.y = y0 + (1 - e) * 0.6;
    });
  }

  setFrozen(key: FigureKey, on: boolean) {
    const f = this.figures.get(key);
    if (!f) return;
    if (on && !f.ice) {
      const g = new THREE.IcosahedronGeometry(0.42, 0);
      g.scale(1, (f.rig.height + 0.1) / 0.84, 1);
      g.translate(0, (f.rig.height + 0.1) / 2, 0);
      f.ice = new THREE.Mesh(g, iceMaterial());
      f.rig.root.add(f.ice);
    } else if (!on && f.ice) {
      f.rig.root.remove(f.ice);
      f.ice.geometry.dispose();
      f.ice = undefined;
    }
  }

  setWard(key: FigureKey, on: boolean) {
    const f = this.figures.get(key);
    if (!f) return;
    if (on && !f.ward) {
      const g = new THREE.SphereGeometry(0.55, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      f.ward = new THREE.Mesh(g, wardMaterial());
      f.rig.root.add(f.ward);
    } else if (!on && f.ward) {
      f.rig.root.remove(f.ward);
      f.ward.geometry.dispose();
      f.ward = undefined;
    }
  }

  /** A hero on guard holds their weapon ready, a shield over their shoulder. */
  setGuard(key: FigureKey, on: boolean) {
    const f = this.figures.get(key);
    if (!f || on === Boolean(f.guard)) return;
    f.rig.setGuard?.(on);
    if (on) {
      f.guard = guardSprite();
      f.guard.position.y = f.rig.height + 0.02;
      f.rig.root.add(f.guard);
    } else {
      f.guard!.removeFromParent();
      f.guard!.material.dispose();
      f.guard = undefined;
    }
  }

  /** A gloom weaver's web round a hero's legs, while it holds them. */
  setWebbed(key: FigureKey, on: boolean) {
    const f = this.figures.get(key);
    if (!f) return;
    if (on) this.setGuard(key, false);
    if (on && !f.web) {
      f.web = webMesh(f.rig.height);
      f.rig.root.add(f.web);
    } else if (!on && f.web) {
      f.web.removeFromParent();
      disposeWeb(f.web);
      f.web = undefined;
    }
  }

  setActive(key: FigureKey | null, focus = true) {
    if (this.activeKey && this.figures.has(this.activeKey)) this.figures.get(this.activeKey)!.rig.setHighlight(0);
    this.activeKey = key;
    const f = key ? this.figures.get(key) : null;
    if (f) {
      f.rig.setHighlight(1);
      if (focus) this.host.focus(f.x, f.y);
    }
  }

  setTargets(keys: FigureKey[]) {
    for (const [k, f] of this.figures) if (k !== this.activeKey) f.rig.setHighlight(keys.includes(k) ? 2 : 0);
  }

  private place(f: Figure, x: number, y: number) {
    if (f.x === x && f.y === y) return;
    f.x = x;
    f.y = y;
    f.rig.root.position.copy(this.host.world(x, y));
    this.host.moved?.(f.rig.root, f.rig.root.position);
  }

  /** The ground fell under a hero, who scrambles to (x, y): a stumbling hop and dust. */
  async tumble(key: FigureKey, x: number, y: number) {
    const f = this.figures.get(key);
    if (!f) return;
    const rm = this.host.reduced();
    const r = f.rig.root;
    const from = r.position.clone();
    const to = this.host.world(x, y);
    this.face(key, x, y);
    f.x = x;
    f.y = y;
    this.host.moved?.(r, to);
    this.host.fx.burst('dust', from.clone().setY(0.1));
    const hop = Math.min(1, 0.35 + from.distanceTo(to) * 0.2);
    await this.host.tween(rm ? 0.2 : 0.5, (k) => {
      r.position.lerpVectors(from, to, 1 - (1 - k) * (1 - k));
      if (!rm) {
        r.position.y = from.y + Math.sin(k * Math.PI) * 0.45 * hop;
        r.rotation.z = Math.sin(k * Math.PI) * 0.25;
      }
    });
    r.position.copy(to);
    r.rotation.z = 0;
    this.host.fx.burst('dust', to.clone().setY(0.1));
    this.anim(key, 'hit');
    this.host.shake(0.12);
    this.host.keepInView(to);
  }

  /** A monster pushed into a chasm drops out of sight (the death that follows plays no second animation). */
  async fall(key: FigureKey) {
    const f = this.figures.get(key);
    if (!f) return;
    const r = f.rig.root;
    const y0 = r.position.y;
    const rm = this.host.reduced();
    const tilt = hashStr(key) % 2 ? 0.7 : -0.7;
    this.host.fx.burst('dust', this.chest([f.x, f.y]));
    await this.host.tween(rm ? 0.35 : 0.9, (k) => {
      const e = k * k;
      r.position.y = y0 - e * 1.9;
      if (!rm) r.rotation.z = tilt * e;
      r.scale.setScalar(1 - 0.35 * k);
    });
    f.shown = false;
    f.fade = 0;
    r.visible = false;
  }

  /** A monster drops from above into a room (an ambush): a fall, a thud, dust. */
  async dropIn(key: FigureKey) {
    const f = this.figures.get(key);
    if (!f) return;
    if (this.host.reduced()) {
      await this.appear(key);
      return;
    }
    f.shown = true;
    f.fade = 1;
    const r = f.rig.root;
    r.visible = true;
    const y0 = r.position.y;
    await this.host.tween(0.42, (k) => (r.position.y = y0 + 2.6 * (1 - k * k)));
    r.position.y = y0;
    this.host.fx.burst('dust', this.chest([f.x, f.y]));
    this.host.fx.burst('door', this.chest([f.x, f.y]));
    this.host.shake(0.16);
    await this.host.tween(0.2, (k) => {
      const q = Math.sin(k * Math.PI);
      r.scale.set(1 + 0.12 * q, 1 - 0.16 * q, 1 + 0.12 * q);
    });
    r.scale.setScalar(1);
  }

  /** A figure stands up out of the floor (a skeleton the ritual summoned, or one risen from its bones). */
  async riseFromGround(key: FigureKey, depth = 0.9) {
    const f = this.figures.get(key);
    if (!f) return;
    f.shown = true;
    f.fade = 1;
    const r = f.rig.root;
    r.visible = true;
    const y0 = 0;
    this.host.fx.burst('dust', this.chest([f.x, f.y]));
    if (this.host.reduced()) {
      await this.appear(key);
      return;
    }
    await this.host.tween(0.75, (k) => {
      const e = easeOutCubic(k);
      r.position.y = y0 - depth * (1 - e);
      r.rotation.z = Math.sin(k * Math.PI * 3) * 0.06 * (1 - k);
    });
    r.position.y = y0;
    r.rotation.z = 0;
  }

  /** A red mist drawn out of `from` into the vampire `to`. Returns its length. */
  drain(from: FigureKey, to: FigureKey): number {
    this.figures.get(to)?.rig.pulse?.('#ff2030', 0.9);
    return this.host.fx.drain(this.chest(from), this.chest(to));
  }

  /**
   * The figure under a ray (each approximated as a sphere at chest height), how far along the ray,
   * and `edge`: how far from the middle of its body (1: at the rim of the sphere). */
  pick(ray: THREE.Ray): { key: FigureKey; f: Figure; along: number; edge: number } | null {
    let best: { key: FigureKey; f: Figure; along: number; edge: number } | null = null;
    for (const [k, f] of this.figures) {
      if (!f.shown || !f.rig.root.visible) continue;
      const c = TMP.copy(f.rig.root.position).setY(f.rig.height * 0.5);
      const r = Math.max(0.32, f.rig.height * 0.42);
      const d = ray.distanceSqToPoint(c);
      if (d < r * r) {
        const along = ray.origin.distanceTo(c);
        if (along < (best?.along ?? Infinity)) best = { key: k, f, along, edge: Math.sqrt(d) / r };
      }
    }
    return best;
  }

  /** The foe shown on tile (x, y), if any. */
  foeOn(x: number, y: number): { key: FigureKey; f: Figure; along: number; edge: number } | null {
    for (const [key, f] of this.figures) if (key.startsWith('monster:') && f.shown && f.rig.root.visible && f.x === x && f.y === y) return { key, f, along: Infinity, edge: 1 };
    return null;
  }

  /**
   * Makes the figures match the state: where they stand, who shows (`sees`: a monster in view;
   * `companionSeen`: the companion's tile in view or it is freed), wards, ice, elite traits,
   * chants and the active hero.
   */
  sync(s: GameState, sees: (m: MonsterState) => boolean, companionSeen: boolean) {
    for (const h of s.heroes) {
      const key = `hero:${h.id}`;
      const f = this.figures.get(key);
      if (!f) continue;
      this.place(f, h.x, h.y);
      const down = h.downed !== undefined;
      this.setShown(key, (h.alive || down) && !h.escaped);
      this.setDown(key, down);
      this.setWard(key, h.alive && (h.ward > 0 || h.veil));
      this.setGuard(key, onGuard(s, boardOfState(s), h));
      this.setWebbed(key, h.alive && h.webbed !== undefined && h.webbed >= s.round);
      const isDone = s.phase === 'heroes' && h.turn.done;
      if (f.done !== isDone) {
        f.done = isDone;
        f.rig.setTint?.(isDone ? '#2f3542' : null, isDone ? 0.42 : 0);
      }
    }
    for (const m of s.monsters) {
      const key = `monster:${m.id}`;
      if (!m.alive) {
        if (this.figures.has(key) && !this.figures.get(key)!.shown) this.remove(key);
        continue;
      }
      if (!this.figures.has(key)) this.addMonster(m, false);
      const f = this.figures.get(key)!;
      this.place(f, m.x, m.y);
      this.setShown(key, sees(m));
      this.setFrozen(key, m.frozen);
      this.setElite(key, m.elite);
      this.setChant(key, m.ritual !== undefined);
    }
    if (s.companion && this.figures.has('companion')) {
      const c = s.companion;
      const f = this.figures.get('companion')!;
      this.place(f, c.x, c.y);
      this.setShown('companion', !c.escaped && companionSeen);
    }
    this.setActive(s.phase === 'heroes' ? `hero:${s.active}` : null, false);
  }

  /** Per frame: figures fade in and out, idle, and elites' auras and chanting rims breathe. */
  update(dt: number, time: number, reduced: boolean) {
    for (const f of this.figures.values()) {
      const prevFade = f.fade;
      if (f.shown) {
        f.fade = Math.min(1, f.fade + dt * 4);
        f.rig.root.visible = true;
      } else {
        f.fade = Math.max(0, f.fade - dt * 4);
        if (f.fade === 0) f.rig.root.visible = false;
      }
      if (f.fade !== prevFade) {
        const e = reduced ? f.fade : easeOutCubic(f.fade);
        f.rig.root.scale.setScalar(f.baseScale * (0.82 + 0.18 * e));
      }
      // a figure parked far from the view (a big board, see stream.ts) does not animate
      if (f.rig.root.visible && !f.rig.root.userData.parked) f.rig.update(dt, time);
      if (f.aura && f.rig.root.visible) {
        if (f.flare) {
          f.flare = Math.max(0, f.flare - dt * 1.6);
          f.aura.setStrength(AURA_BASE + (1 - AURA_BASE) * f.flare + 0.4 * f.flare);
        }
        f.aura.update(dt, time);
      }
      if (f.stall && f.rig.root.visible) f.stall.update(dt, time);
      // a chanting cultist's rim breathes red
      if (f.chant && f.rig.root.visible) f.rig.setTint?.('#ff3a1a', reduced ? 0.45 : 0.4 + 0.3 * Math.sin(time * 5.5));
    }
  }

  setReducedMotion(v: boolean) {
    for (const f of this.figures.values()) f.rig.setReducedMotion(v);
  }

  /** Removes every figure (a new quest). */
  clear() {
    for (const f of this.figures.values()) {
      f.aura?.dispose();
      f.stall?.dispose();
      f.rig.dispose();
      f.ice?.geometry.dispose();
      f.ward?.geometry.dispose();
      f.guard?.material.dispose();
      if (f.web) disposeWeb(f.web);
    }
    this.figures.clear();
  }
}

/** The ice and ward materials outlive one quest; free them with the World. */
export function disposeFigureCaches() {
  ice?.dispose();
  ward?.dispose();
  ice = null;
  ward = null;
  disposeWebCache();
  disposeGuardMark();
}

let ice: THREE.MeshPhysicalMaterial | null = null;
function iceMaterial() {
  ice ??= new THREE.MeshPhysicalMaterial({
    color: 0xbfe6ff,
    roughness: 0.15,
    transmission: 0.6,
    thickness: 0.3,
    transparent: true,
    opacity: 0.55,
    emissive: new THREE.Color(0x3a7bd5),
    emissiveIntensity: 0.4,
    flatShading: true,
  });
  return ice;
}

let ward: THREE.MeshBasicMaterial | null = null;
function wardMaterial() {
  ward ??= new THREE.MeshBasicMaterial({
    color: 0x7fb8ff,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return ward;
}
