// What the event handlers share while one batch of engine events plays: the World, the hooks,
// the shadow state advanced event by event (through MIRROR, mirror.ts), a few flags one event
// leaves for a later one, and small helpers. Each domain file (combat, explore, …) handles its
// events through it.

import * as THREE from 'three';
import { cloneState } from '../../engine/clone';
import type { Board } from '../../engine/board';
import { computeVisible } from '../../engine/los';
import { HERO_ORDER, type Actor, type GameEvent, type GameState, type HeroClass } from '../../engine/types';
import { boardOfState, monsterById, monsterVisible } from '../../engine/queries';
import { questById } from '../../content/quests';
import { captiveKey } from '../../content/sidequests';
import type { FigureKey, World } from '../scene/world';
import type { RigAnim } from '../types';
import type { DieSpec } from '../dice3d';
import { t } from '../../i18n';
import { mirrorEvent } from './mirror';
import type { FindId } from '../../content/finds/finds';
import type { UseStep } from '../../content/finds/powers';
import type { FindLook } from '../fx/findLooks';

export type DiceRequest = DieSpec[];

/** The dice that counted in a roll (indices into the request) and what the attack came to. */
export interface DiceHighlight {
  hits: number[];
  blocks: number[];
  damage?: number;
  crit?: boolean;
}

export interface AnimHooks {
  sound(name: string): void;
  /** Rolls the 3D dice; resolves when they settle. `highlight` marks counted dice. */
  dice(req: DiceRequest, highlight?: DiceHighlight): Promise<void>;
  banner(text: string, tone: 'info' | 'danger' | 'victory'): Promise<void>;
  /** Called as each event starts playing (chronicle, coach). */
  event?(e: GameEvent): void;
}

export interface AnimOptions {
  fast: boolean;
  reducedMotion: boolean;
}

/** Plays one kind of event. It may await; `cx.i` is the event's index (a handler may move it on). */
export type Handler<K extends GameEvent['t']> = (e: Extract<GameEvent, { t: K }>, cx: AnimCtx) => void | Promise<void>;
/** One handler per engine event: a new event type fails to compile until it has one. */
export type Handlers = { [K in GameEvent['t']]: Handler<K> };

export interface AnimCtx {
  world: World;
  hooks: AnimHooks;
  o: AnimOptions;
  /** The state after the batch. */
  next: GameState;
  /** A copy of the state before the batch, advanced event by event (`mirror`). */
  sh: GameState;
  b: Board;
  explored: Uint8Array;
  events: GameEvent[];
  /** Index of the event playing. */
  i: number;
  speed: number;
  /** Seconds per walked tile. */
  stepDur: number;
  /** The company walks together: all at once, quicker, with no banners between the rounds. */
  travelling: boolean;
  /** Monsters that fell into a chasm: their death plays no second animation. */
  fallen: Set<string>;
  /** Tiles cracked by the collapse, this batch or before (their fall plays as slabs dropping away). */
  prevCracks: Set<number>;
  /** An ember scroll just burnt: the next spell attack plays its own bolt (no cast event comes before it). */
  scrollBolt: boolean;
  /** The find being used, until the batch ends (`step`: the step under way; `bolt`: its attack is still to draw its missile). */
  using: { id: FindId; hero: FigureKey; target: FigureKey | null; tile: [number, number] | null; look: FindLook; step: UseStep | null; bolt: boolean } | null;
  /** A room's ambush was announced: the monster that follows drops in from above. */
  ambushRoom: boolean;
  /** Stones just fell: the rubble they leave settles quietly (the crash was the sound). */
  masonryFell: boolean;
  /** The hero the last monster blow landed on (a vampiric elite drinks from them). */
  lastWounded: FigureKey | null;
  /** Where the last chain lightning struck since its cast: its next attack is the jump from there. */
  chainFrom: THREE.Vector3 | null;
  /** Waits `s` seconds, shortened in fast mode. */
  pause(s: number): Promise<void>;
  /** Recomputes sight on the shadow state: fog, explored tiles, which monsters show. */
  refreshVision(): Uint8Array;
  /**
   * Advances the shadow state by the event (its MIRROR entry), where the handler shows the change.
   * Once per event: a second call does nothing, and the animator mirrors any event left when its
   * handler ends.
   */
  mirror(e: GameEvent): void;
  /**
   * Plays a figure's blow, shot or cast and waits until it lands (its own model's time), or `lead`
   * of the clip before that. Returns the seconds left until it lands.
   */
  strike(key: FigureKey, anim: RigAnim, lead?: number): Promise<number>;
  /** The active hero turns to a piece and works it (a pull, a push, a cut, a shot). */
  heroWorks(tile: [number, number] | null, shotAt?: number): Promise<void>;
  /** Float texts stacked over one figure in this batch rise from a little higher each time. */
  nameAt(key: string, row: number): THREE.Vector3;
  /** A hero's kill streak: embers swirl round them and the count rises over their head. */
  killStreak(by: HeroClass | undefined, n: number | undefined): void;
  /** Board tile indices as [x, y]. */
  tilesXY(tiles: number[]): Array<[number, number]>;
}

/** How long before its blow would land a thrown thing leaves the hand, as a share of the clip. */
export const LET_GO = 0.06;

export const keyOf = (a: Actor): FigureKey =>
  a.kind === 'hero' ? `hero:${a.id}` : a.kind === 'monster' ? `monster:${a.id}` : 'companion';

/** The figure of a cast's target id: heroes are keyed by their class, every other id is a monster's. */
export const figureOf = (id: string): FigureKey => ((HERO_ORDER as readonly string[]).includes(id) ? `hero:${id}` : `monster:${id}`);

/** Float-text colours. */
/** A delve floor's captive by name, translated now ("Corwen Hale"; "the captive" on a floor without one). */
export const captiveT = (questId: string): string => t(captiveKey(questById(questId)));

export const TEXT = {
  damage: '#ff5a4a',
  heal: '#8fe39a',
  gold: '#ffd27a',
  item: '#ffe2a0',
  nothing: '#c8c0b0',
  alert: '#ff6a4a',
  blocked: '#b9d3ff',
  crit: '#ffd04a',
  streak: '#ff9a3a',
  buff: '#cfe3ff',
  resisted: '#cfc4ff',
  cleave: '#ffb347',
  tide: '#ff8a5a',
  bloodstone: '#ff6a7a',
  drain: '#ff5a6a',
  sigil: '#cfe4ff',
  web: '#e8e4dc',
  chill: '#9fe6ff',
  xp: '#e9d27a',
} as const;

export function createCtx(world: World, prev: GameState, next: GameState, events: GameEvent[], hooks: AnimHooks, o: AnimOptions): AnimCtx {
  const b = boardOfState(prev);
  // a hand copy: structuredClone costs several times more on a big floor (one entry a tile)
  const sh: GameState = cloneState(prev);
  const speed = o.fast ? 0.55 : 1;
  const travelling = events.some((e) => e.t === 'travel');
  const explored = Uint8Array.from(sh.explored);
  const pause = (s: number) => world.wait(s * speed);
  const nameAt = (key: string, row: number) => world.head(key).add(new THREE.Vector3(0, row * 0.42, 0));
  const strike: AnimCtx['strike'] = async (key, anim, lead = 0) => {
    const at = world.beat(key, anim);
    const d = world.anim(key, anim);
    const early = Math.min(lead, at);
    await pause(d * (at - early));
    return d * early;
  };
  const mirrored = new Set<GameEvent>();
  return {
    world,
    hooks,
    o,
    next,
    sh,
    b,
    explored,
    events,
    i: 0,
    speed,
    stepDur: (travelling ? 0.11 : o.reducedMotion ? 0.12 : 0.2) * speed,
    travelling,
    fallen: new Set<string>(),
    prevCracks: new Set<number>(prev.cracks),
    scrollBolt: false,
    using: null,
    ambushRoom: false,
    masonryFell: false,
    lastWounded: null,
    chainFrom: null,
    pause,
    nameAt,
    strike,
    async heroWorks(tile, shotAt) {
      const shot = shotAt !== undefined;
      if (sh.phase !== 'heroes' || !tile) return;
      const hero = `hero:${sh.active}`;
      const at = world.tileOf(hero);
      if (!at) return;
      world.face(hero, tile[0], tile[1]);
      const far = Math.max(Math.abs(at[0] - tile[0]), Math.abs(at[1] - tile[1])) > 1;
      await strike(hero, shot && far ? 'shoot' : 'attack');
      if (shot && far) {
        hooks.sound('bow');
        const flight = world.fx.bolt('arrow', world.chest(hero), world.chest(tile).setY(shotAt));
        await pause(flight * 0.9);
      } else {
        const w = sh.heroes.find((hh) => hh.id === sh.active)?.equipment.weapon;
        const cls = w === 'war_axe' ? 'heavy' : w === 'staff' ? 'blunt' : w === 'short_sword' || w === 'broadsword' ? 'blade' : sh.active === 'runesmith' ? 'heavy' : sh.active === 'arcanist' ? 'blunt' : 'blade';
        hooks.sound(`swing_${cls}`);
      }
    },
    killStreak(by, n) {
      if (!by || !n) return;
      const hero = `hero:${by}`;
      world.fx.burst('ember', world.chest(hero));
      world.floatText(nameAt(hero, 1), t('fx.streak', { n }), TEXT.streak, true, { stroke: '#5a1404', dur: 1.8 });
      hooks.sound('cleave');
    },
    tilesXY: (tiles) => tiles.map((i) => [i % b.w, Math.floor(i / b.w)] as [number, number]),
    refreshVision() {
      const vis = computeVisible(b, sh);
      for (let i = 0; i < vis.length; i++) if (vis[i]) explored[i] = 1;
      world.setFog(vis, explored);
      for (const m of sh.monsters) {
        if (!m.alive) continue;
        const key = `monster:${m.id}`;
        if (!world.has(key)) {
          const nm = monsterById(next, m.id);
          if (nm) world.addMonster(nm, false);
        }
        world.setShown(key, monsterVisible(sh, vis, m));
      }
      if (sh.companion && world.has('companion'))
        world.setShown('companion', !sh.companion.escaped && Boolean(vis[sh.companion.y * b.w + sh.companion.x] || sh.companion.freed));
      return vis;
    },
    mirror(e) {
      if (mirrored.has(e)) return;
      mirrored.add(e);
      mirrorEvent(sh, e, next);
    },
  };
}
