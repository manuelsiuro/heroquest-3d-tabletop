// The room pieces of 0.8 on the board: powder barrels, chandeliers, levers, warden statues and
// rope bridges (GameState.pieces), the bones a fallen skeleton leaves (GameState.bones) and the
// ritual circles under chanting cultists. Built from the state at load, kept in step by `sync`
// and played by the animator through the methods below. Nothing here is picked: the board's
// ground-plane pick finds the tile under a piece, so tall parts never steal another tile's tap.

import * as THREE from 'three';
import type { Board } from '../../engine/board';
import { TOOL_TYPES, type GameState, type PieceState, type PieceType, type ToolType } from '../../engine/types';
import { ownModel } from '../../content/scenery';
import { createScenery } from '../models/scenery';
import { createBarrel, type BarrelProp } from '../models/barrel';
import { createBonePile, type BonePileProp } from '../models/bonePile';
import { createBridge, type BridgeProp, type Crossing } from '../models/bridge';
import { createChandelier, type ChandelierProp } from '../models/chandelier';
import { createLever, type LeverProp } from '../models/lever';
import { createRitualCircle, type RitualCircleProp } from '../models/ritualCircle';
import { createStatue, type StatueProp } from '../models/statue';
import type { Quality, SceneHost } from '../types';
import { Tasks } from '../tasks';
import { tileToWorld, tileYaw } from './tiles';
import { decal, decalMaterial, scorchTex, type SetPiece, type Tile } from '../models/pieceKit';
import { createRunestone, createSconce, runeColor, type SwitchPiece } from '../models/doorworks';
import { EDGE_WALL } from '../../engine/board';
import { DX, DY } from '../../engine/types';

/** What the pieces need from the scene that owns them. */
type PieceHost = Pick<SceneHost, 'fx' | 'addLight' | 'removeLight' | 'shake' | 'reduced' | 'explored' | 'facing'>;

interface Entry {
  type: PieceType;
  prop: SetPiece;
  tiles: number[];
  x: number;
  y: number;
  /** Barrel blown, chandelier fallen, bridge cut. */
  spent: boolean;
  /** An animation of its own is running: sync leaves it alone. */
  busy: boolean;
  /** Its light is in the scene's pool. */
  lit: boolean;
}

interface Circle {
  prop: RitualCircleProp;
  tile: number;
  busy: boolean;
}

/** The scorch a blown barrel leaves (built when a quest loads with the barrel already gone). */
function scorchMark(): SetPiece {
  const root = new THREE.Group();
  root.name = 'scorch';
  const mat = decalMaterial(scorchTex(), '#ffffff', false, 0.85);
  root.add(decal(1.1, mat, 0.004, 1));
  return { root, update() {}, dispose: () => mat.dispose() };
}

/** Runs a set piece's update for `sec` seconds at once (a state reached without watching it). */
function fastForward(p: SetPiece, sec: number) {
  for (let t = 0; t < sec; t += 0.05) p.update(0.05, t);
}

interface PieceKind {
  /** Builds the prop as the state has it (`spent`: blown, fallen or cut already; `tiles`: when it spans more than its own). */
  build(p: PieceState, q: Quality, tile: number, boardW: number, crossing: (tiles: number[]) => Crossing): { prop: SetPiece; spent: boolean; tiles?: number[] };
  /** Turns its face into the room, takes a scattered turn, or is laid out from the board's origin (a bridge). */
  place: 'room' | 'scatter' | 'origin';
  /** Its light is in the pool from the start (a chandelier's candles; a barrel lights only while it blows). */
  lit?: boolean;
}

/** A tool of the room can be shown worked (its lid open) or not. */
type ToolProp = SetPiece & { worked?(on: boolean): void };

/** A tool of the room: its model, open (its lid, its door, its wheel) once it was worked; an oil jar poured out is gone. */
const TOOL_PIECE: PieceKind = {
  place: 'room',
  lit: true,
  build: (p, q) => {
    const made = createScenery(ownModel(p.type as ToolType), q) ?? createLever(q);
    if ('setOpen' in made) made.setOpen(Boolean(p.on));
    const prop: SetPiece = { root: made.root, light: made.light, update: (dt, t) => made.update?.(dt, t), dispose: () => made.dispose() };
    prop.root.visible = !p.gone;
    return { prop: Object.assign(prop, { worked: (on: boolean) => 'setOpen' in made && made.setOpen(on) }), spent: Boolean(p.gone) };
  },
};

/** Every piece type: a new one fails to compile until it is here. */
const PIECES: { [T in PieceType]: PieceKind } = {
  barrel: {
    place: 'scatter',
    build: (p, q) => (p.gone ? { prop: scorchMark(), spent: true } : { prop: createBarrel(q), spent: false }),
  },
  chandelier: {
    place: 'scatter',
    lit: true,
    build: (p, q) => {
      const c = createChandelier(q);
      if (p.gone) {
        void c.fall();
        fastForward(c, 2.2);
      }
      return { prop: c, spent: Boolean(p.gone) };
    },
  },
  lever: {
    place: 'room',
    build: (p, q) => {
      const l = createLever(q);
      l.setOn(Boolean(p.on));
      return { prop: l, spent: false };
    },
  },
  statue: { place: 'room', build: (_p, q) => ({ prop: createStatue(q), spent: false }) },
  bridge: {
    place: 'origin',
    build: (p, q, tile, w, crossing) => {
      const tiles = p.tiles?.length ? p.tiles.slice() : [tile];
      const grid: Tile[] = tiles.map((i) => [i % w, Math.floor(i / w)]);
      const br = createBridge(grid, q, crossing(tiles));
      if (p.gone) {
        void br.cut();
        fastForward(br, 1.9);
      }
      return { prop: br, spent: Boolean(p.gone), tiles };
    },
  },
  // the Deep Vaults' switches of rune-sealed doors (a sconce hangs on its tile's wall: see build)
  runestone: { place: 'room', build: (p, q) => ({ prop: switchOf(createRunestone(q), p), spent: false }) },
  sconce: { place: 'room', build: (p, q) => ({ prop: switchOf(createSconce(q), p), spent: false }) },
  ...(Object.fromEntries(TOOL_TYPES.map((t) => [t, TOOL_PIECE])) as Record<ToolType, PieceKind>),
};

function switchOf(sw: SwitchPiece, p: PieceState): SwitchPiece {
  sw.setUsed(Boolean(p.on));
  return sw;
}

export class PieceLayer {
  readonly root = new THREE.Group();
  private entries = new Map<string, Entry>();
  private bones = new Map<string, { prop: BonePileProp; tile: number; busy: boolean }>();
  private circles = new Map<string, Circle>();
  /** Circles breaking or flaring out: played to the end, then dropped. */
  private dying: Circle[] = [];
  private tasks = new Tasks();

  constructor(
    private b: Board,
    private quality: Quality,
    private host: PieceHost,
    /** Whether a tile is a pit, bridged or not, as the quest began. */
    private chasm: (i: number) => boolean,
  ) {
    this.root.name = 'pieces';
  }

  private at(x: number, y: number) {
    return tileToWorld(this.b, x, y);
  }

  private tile(x: number, y: number) {
    return y * this.b.w + x;
  }

  /** Like World.tween: a near-zero length runs `fn(1)` at once. */
  private tween(dur: number, fn: (k: number) => void): Promise<void> {
    if (dur <= 0.011) {
      fn(1);
      return Promise.resolve();
    }
    return this.tasks.play(dur, (k) => void fn(k));
  }

  // ---------------------------------------------------------------- building

  private build(p: PieceState): Entry {
    const tile = this.tile(p.x, p.y);
    const kind = PIECES[p.type];
    const { prop, spent, tiles = [tile] } = kind.build(p, this.quality, tile, this.b.w, this.crossing);
    if (kind.place === 'origin') prop.root.position.copy(this.at(0, 0));
    else {
      prop.root.position.copy(this.at(p.x, p.y));
      prop.root.rotation.y = kind.place === 'room' ? this.host.facing(p.x, p.y) : tileYaw(tile);
      // a sconce's back (local -Z) to the wall of its tile
      const wall = p.type === 'sconce' ? [0, 1, 2, 3].find((d) => this.b.edge[tile * 4 + d] === EDGE_WALL) : undefined;
      if (wall !== undefined) prop.root.rotation.y = Math.atan2(-DX[wall], -DY[wall]);
    }
    this.root.add(prop.root);
    const e: Entry = { type: p.type, prop, tiles, x: p.x, y: p.y, spent, busy: false, lit: false };
    if (kind.lit && prop.light) {
      this.host.addLight(prop.light, tile, prop.root);
      e.lit = true;
    }
    prop.root.visible = tiles.some((i) => this.host.explored(i));
    return e;
  }

  /** The way over a bridge's tiles: from firm ground to firm ground, else (both ways or neither) along the longer side. */
  private crossing = (tiles: number[]): Crossing => {
    const { w, h, region } = this.b;
    const own = new Set(tiles);
    const [xs, ys] = [tiles.map((i) => i % w), tiles.map((i) => Math.floor(i / w))];
    const span = (l: number[]) => Math.max(...l) - Math.min(...l);
    /** How many of the tiles beyond its ends along (dx, dy) are ground to stand on. */
    const firm = (dx: number, dy: number) =>
      tiles.filter((_, k) => {
        const [x, y] = [xs[k] + dx, ys[k] + dy];
        const i = y * w + x;
        return x >= 0 && y >= 0 && x < w && y < h && !own.has(i) && region[i] >= 0 && !this.chasm(i);
      }).length;
    // both ends of a row must stand on something: the worse end speaks for the way
    const x = Math.min(firm(1, 0), firm(-1, 0)) / (span(ys) + 1);
    const y = Math.min(firm(0, 1), firm(0, -1)) / (span(xs) + 1);
    return (x === y ? span(xs) >= span(ys) : x > y) ? 'x' : 'y';
  };

  /** The piece `id` if it is a `type` (and, with `fresh`, not spent yet). */
  private entryOf(id: string, type: PieceType, fresh = false): Entry | null {
    const e = this.entries.get(id);
    return e && e.type === type && !(fresh && e.spent) ? e : null;
  }

  private drop(id: string) {
    const e = this.entries.get(id);
    if (!e) return;
    if (e.lit && e.prop.light) this.host.removeLight(e.prop.light);
    e.prop.dispose();
    e.prop.root.removeFromParent();
    this.entries.delete(id);
  }

  // ---------------------------------------------------------------- state

  /** Makes every piece, bone pile and ritual circle match the state (no animation). */
  sync(s: GameState) {
    const seen = new Set<string>();
    for (const p of s.pieces) {
      seen.add(p.id);
      let e = this.entries.get(p.id);
      if (e?.busy) continue;
      if (p.type === 'statue' && p.gone) {
        // sunk into a chasm: the tile is rubble now
        this.drop(p.id);
        continue;
      }
      // a barrel or chandelier gone, or a bridge cut, without its event played: rebuild as it is now
      if (e && p.gone && !e.spent) {
        this.drop(p.id);
        e = undefined;
      }
      if (!e) {
        e = this.build(p);
        this.entries.set(p.id, e);
      }
      // a tool worked while nobody watched (a table that takes the game up again): its lid or wheel as it is now
      (e.prop as ToolProp).worked?.(Boolean(p.on));
      if (p.type === 'lever') {
        const l = e.prop as LeverProp;
        if (l.on !== Boolean(p.on)) l.setOn(Boolean(p.on));
      }
      if ((p.type === 'runestone' || p.type === 'sconce') && p.door) {
        // a rune stone glows in its seal's colour once both are seen; a sconce glints once found
        const sw = e.prop as SwitchPiece;
        sw.setUsed(Boolean(p.on));
        sw.setColor(p.type === 'sconce' ? (p.hidden ? '' : 'found') : runeColor(s, p.door, (i) => this.host.explored(i), this.b.w));
      }
      if (p.type === 'statue' && (e.x !== p.x || e.y !== p.y)) {
        e.x = p.x;
        e.y = p.y;
        e.tiles = [this.tile(p.x, p.y)];
        e.prop.root.position.copy(this.at(p.x, p.y));
      }
    }
    for (const id of [...this.entries.keys()]) if (!seen.has(id)) this.drop(id);

    // skeleton bones waiting to rise
    const bones = new Set<string>();
    for (const bn of s.bones) {
      bones.add(bn.id);
      if (!this.bones.has(bn.id)) this.addBones(bn.id, bn.x, bn.y, false);
    }
    for (const [id, bp] of this.bones) if (!bones.has(id) && !bp.busy) this.dropBones(id);

    // ritual circles under chanting cultists
    const rites = new Set<string>();
    for (const m of s.monsters) {
      if (!m.alive || m.ritual === undefined) continue;
      rites.add(m.id);
      const c = this.circles.get(m.id) ?? this.addCircle(m.id, m.x, m.y);
      if (!c.busy) {
        c.prop.root.position.copy(this.at(m.x, m.y));
        c.tile = this.tile(m.x, m.y);
        c.prop.progress(ritualProgress(s.round, m.ritual));
      }
    }
    for (const [id, c] of this.circles) if (!rites.has(id) && !c.busy) this.dropCircle(id);
    this.gate();
  }

  /** Only what stands on explored ground shows. */
  gate() {
    const ex = (i: number) => this.host.explored(i);
    for (const e of this.entries.values()) e.prop.root.visible = (e.busy || e.tiles.some(ex)) && !(e.type === 'oil_jar' && e.spent);
    for (const bp of this.bones.values()) bp.prop.root.visible = bp.busy || ex(bp.tile);
    for (const c of this.circles.values()) c.prop.root.visible = c.busy || ex(c.tile);
  }

  // ---------------------------------------------------------------- events

  /** A rune stone or a sconce is worked (its door opens elsewhere: the furnishings play that). */
  workSwitch(id: string): Promise<void> {
    const e = this.entries.get(id);
    if (!e || (e.type !== 'runestone' && e.type !== 'sconce')) return Promise.resolve();
    e.busy = true;
    e.prop.root.visible = true;
    return (e.prop as SwitchPiece).work().then(() => {
      e.busy = false;
    });
  }

  /** A barrel's fuse and blast; resolves at the blast (the fire and smoke play on). */
  explode(id: string): Promise<void> {
    const e = this.entryOf(id, 'barrel', true);
    if (!e) return Promise.resolve();
    const barrel = e.prop as BarrelProp;
    e.spent = true;
    e.busy = true;
    e.prop.root.visible = true;
    this.host.addLight(barrel.light, e.tiles[0], barrel.root);
    e.lit = true;
    let blast!: () => void;
    const boom = new Promise<void>((r) => (blast = r));
    void barrel
      .explode(() => blast())
      .then(() => {
        e.busy = false;
        if (e.lit) this.host.removeLight(barrel.light);
        e.lit = false;
      });
    return boom;
  }

  /** The chandelier's chain lets go; resolves when the ring hits the floor (the crash plays on). */
  dropChandelier(id: string): Promise<void> {
    const e = this.entryOf(id, 'chandelier', true);
    if (!e) return Promise.resolve();
    e.spent = true;
    e.busy = true;
    e.prop.root.visible = true;
    void (e.prop as ChandelierProp).fall().then(() => (e.busy = false));
    // the fall from the hanging height to the floor (see createChandelier)
    return this.tween(Math.sqrt((2 * 0.92) / 14), () => {});
  }

  /** Where a piece stands (a bridge: its middle tile). */
  where(id: string): [number, number] | null {
    const e = this.entries.get(id);
    if (!e) return null;
    if (e.type !== 'bridge') return [e.x, e.y];
    const i = e.tiles[Math.floor(e.tiles.length / 2)];
    return [i % this.b.w, Math.floor(i / this.b.w)];
  }

  /** A tool is worked: what opens on it opens; a jar poured out is gone. */
  workTool(id: string) {
    const e = this.entries.get(id);
    if (!e) return;
    if (e.type === 'oil_jar') {
      e.spent = true;
      this.gate();
    } else if (e.type !== 'ladder') (e.prop as ToolProp).worked?.(true);
  }

  pullLever(id: string, on: boolean): Promise<void> {
    const e = this.entryOf(id, 'lever');
    if (!e) return Promise.resolve();
    e.busy = true;
    return (e.prop as LeverProp).pull(on).then(() => {
      e.busy = false;
    });
  }

  /** A statue grinds one tile to (x, y); `filled`: then it topples into the chasm there and is gone. */
  async shove(id: string, x: number, y: number, filled: boolean): Promise<void> {
    const e = this.entryOf(id, 'statue');
    if (!e) return;
    const statue = e.prop as StatueProp;
    e.busy = true;
    // the slide runs in the statue's own (turned) frame
    const v = new THREE.Vector3(x - e.x, 0, y - e.y).applyAxisAngle(UP, -statue.root.rotation.y);
    await statue.slide(Math.round(v.x), Math.round(v.z));
    e.x = x;
    e.y = y;
    e.tiles = [this.tile(x, y)];
    statue.root.position.copy(this.at(x, y));
    if (!filled) {
      e.busy = false;
      return;
    }
    // over the edge: it tips forward and drops out of sight into the dark
    const r = statue.root;
    const reduced = this.host.reduced();
    // tipping forward: about the horizontal axis across the push (in the statue's frame)
    const ax = new THREE.Vector3(v.z, 0, -v.x).normalize();
    const q0 = r.quaternion.clone();
    const y0 = r.position.y;
    this.host.fx.burst('dust', this.at(x, y).setY(0.4));
    await this.tween(reduced ? 0.4 : 1.0, (k) => {
      const e2 = k * k;
      r.position.y = y0 - e2 * 2.4;
      if (!reduced) r.quaternion.copy(q0).multiply(TMPQ.setFromAxisAngle(ax, 0.9 * Math.min(1, k * 1.6)));
    });
    this.host.fx.burst('crash', this.at(x, y));
    this.host.shake(0.12);
    e.busy = false;
    this.drop(id);
  }

  /** The bridge's ropes are cut; resolves when its planks have fallen (the posts stay). */
  cut(id: string): Promise<void> {
    const e = this.entryOf(id, 'bridge', true);
    if (!e) return Promise.resolve();
    e.spent = true;
    e.busy = true;
    e.prop.root.visible = true;
    return (e.prop as BridgeProp).cut().then(() => {
      e.busy = false;
    });
  }

  // ---------------------------------------------------------------- bones

  /** A skeleton's bones lying on (x, y); `fresh`: it just fell there (dust). */
  addBones(id: string, x: number, y: number, fresh: boolean) {
    if (this.bones.has(id)) return;
    const prop = createBonePile(this.quality);
    prop.root.position.copy(this.at(x, y));
    prop.root.rotation.y = tileYaw(this.tile(x, y), 40503);
    this.root.add(prop.root);
    const tile = this.tile(x, y);
    this.bones.set(id, { prop, tile, busy: false });
    prop.root.visible = this.host.explored(tile);
    if (fresh) this.host.fx.burst('dust', this.at(x, y).setY(0.2));
  }

  hasBones(id: string) {
    return this.bones.has(id);
  }

  private dropBones(id: string) {
    const bp = this.bones.get(id);
    if (!bp) return;
    bp.prop.dispose();
    bp.prop.root.removeFromParent();
    this.bones.delete(id);
  }

  /** The bones stand up again; resolves as the frame flashes (show the figure then). */
  async rise(id: string): Promise<void> {
    const bp = this.bones.get(id);
    if (!bp) return;
    bp.busy = true;
    bp.prop.root.visible = true;
    await bp.prop.reassemble();
    this.dropBones(id);
  }

  /** A hero's heel on the bones: they shatter and are gone. */
  async crush(id: string): Promise<void> {
    const bp = this.bones.get(id);
    if (!bp) return;
    bp.busy = true;
    const r = bp.prop.root;
    this.host.fx.burst('bonebreak', r.position.clone().setY(0.1));
    await this.tween(this.host.reduced() ? 0.15 : 0.3, (k) => {
      r.scale.set(1 + 0.25 * k, Math.max(0.05, 1 - k), 1 + 0.25 * k);
    });
    this.dropBones(id);
  }

  // ---------------------------------------------------------------- rituals

  private addCircle(id: string, x: number, y: number): Circle {
    const prop = createRitualCircle(this.quality);
    prop.root.position.copy(this.at(x, y));
    this.root.add(prop.root);
    const tile = this.tile(x, y);
    this.host.addLight(prop.light, tile, prop.root);
    const c: Circle = { prop, tile, busy: false };
    this.circles.set(id, c);
    prop.root.visible = this.host.explored(tile);
    return c;
  }

  private dropCircle(id: string) {
    const c = this.circles.get(id);
    if (!c) return;
    this.circles.delete(id);
    this.disposeCircle(c);
  }

  private disposeCircle(c: Circle) {
    this.host.removeLight(c.prop.light);
    c.prop.dispose();
    c.prop.root.removeFromParent();
  }

  /** A cultist begins a ritual on (x, y): the circle kindles under it. */
  ritualBegin(id: string, x: number, y: number) {
    const c = this.circles.get(id) ?? this.addCircle(id, x, y);
    c.prop.root.visible = true;
    c.prop.progress(0.4);
    this.host.fx.burst('embers', this.at(x, y));
  }

  /** The circle's brightness (0..1) as the ritual nears completion. */
  ritualProgress(id: string, p: number) {
    this.circles.get(id)?.prop.progress(p);
  }

  /** The ritual completes: the circle blazes up, then burns out. Resolves at the flare's height. */
  async ritualDone(id: string): Promise<void> {
    const c = this.circles.get(id);
    if (!c) return;
    this.circles.delete(id);
    this.dying.push(c);
    c.busy = true;
    c.prop.progress(1);
    const at = c.prop.root.position.clone().setY(0.3);
    await this.tween(this.host.reduced() ? 0.2 : 0.45, () => {});
    this.host.fx.burst('ritual', at);
    this.host.shake(0.08);
    // the spent circle fades out as the rite's power leaves it
    void c.prop.break().then(() => this.retire(c));
  }

  /** The ritual is broken: the circle cracks and gutters out. */
  ritualBroken(id: string): Promise<void> {
    const c = this.circles.get(id);
    if (!c) return Promise.resolve();
    this.circles.delete(id);
    this.dying.push(c);
    c.busy = true;
    return c.prop.break().then(() => this.retire(c));
  }

  private retire(c: Circle) {
    // the scorched ring lingers a moment, then sinks away
    const r = c.prop.root;
    void this.tween(1.2, (k) => (r.position.y = -0.02 * k)).then(() => {
      this.dying = this.dying.filter((d) => d !== c);
      this.disposeCircle(c);
    });
  }

  // ---------------------------------------------------------------- frame

  update(dt: number, time: number) {
    this.tasks.tick(dt);
    for (const e of this.entries.values()) if (e.prop.root.visible || e.busy) e.prop.update(dt, time);
    for (const bp of this.bones.values()) if (bp.prop.root.visible || bp.busy) bp.prop.update(dt, time);
    for (const c of this.circles.values()) c.prop.update(dt, time);
    for (const c of this.dying) c.prop.update(dt, time);
  }

  setQuality(q: Quality) {
    // new pieces use the new tier; built ones keep theirs (no rebuild mid-quest)
    this.quality = q;
  }

  dispose() {
    this.tasks.cancel();
    for (const id of [...this.entries.keys()]) this.drop(id);
    for (const id of [...this.bones.keys()]) this.dropBones(id);
    for (const id of [...this.circles.keys()]) this.dropCircle(id);
    for (const c of this.dying) this.disposeCircle(c);
    this.dying = [];
    this.root.removeFromParent();
  }
}

/** A ritual glows brighter the nearer it is to completing (it completes on the cultist's next turn). */
export function ritualProgress(round: number, began: number): number {
  return round > began ? 0.8 : 0.4;
}

const UP = new THREE.Vector3(0, 1, 0);
const TMPQ = new THREE.Quaternion();
