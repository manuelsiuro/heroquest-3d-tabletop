// Contracts between the scene, the animator and the model/FX builders.
// World units: one board tile = 1.0. The board top is y = 0. A figure stands at
// its tile centre, facing +Z when rotation.y = 0. Walls are 1.15 tall.

import type * as THREE from 'three';
import type { SpellId, TrapType } from '../engine/types';
import type { TintId } from './fx/tints';

export type Quality = 'low' | 'medium' | 'high';

export const WALL_HEIGHT = 1.15;
export const WALL_THICKNESS = 0.14;

export type RigAnim = 'attack' | 'shoot' | 'cast' | 'hit' | 'death' | 'cheer';

/** A posable, procedurally animated figure (hero, monster, companion). */
export interface Rig {
  /** Turns idle motion, pulses and glows off or on mid-quest. */
  setReducedMotion(v: boolean): void;
  /** Placed by the scene at the tile centre; the rig never moves its own root's x/z. */
  root: THREE.Group;
  /** Top of the head above the base, for labels and damage numbers. */
  height: number;
  /** Starts a one-shot animation and returns its length in seconds. 'death' ends lying down / dissolved. */
  play(anim: RigAnim): number;
  /** When that animation's blow lands, as a share of its length (motion.ts, beatOf). */
  beat?(anim: RigAnim): number;
  /** A hero lies where they fell (not dissolved), or gets up again. */
  setDown?(down: boolean): void;
  /** It gives up and sits where it is, and does nothing more. Returns how long that takes, in seconds. */
  sit?(): number;
  /** A hero on guard keeps their weapon raised (a blow or a walk plays over it). */
  setGuard?(on: boolean): void;
  /** True while walking between tiles (drives the walk cycle). */
  setMoving(moving: boolean): void;
  /** Highlight for selection / targeting (0 = none, 1 = selected hero, 2 = valid target). */
  setHighlight(mode: 0 | 1 | 2): void;
  /** A steady rim of colour over the figure's own (an elite's trait, a chant); null clears it. */
  setTint?(color: THREE.ColorRepresentation | null, amount?: number): void;
  /** A brief flash of colour over the figure (like a hit's red flash). */
  pulse?(color: THREE.ColorRepresentation, strength?: number): void;
  /** A blow's push along (x, z) in world space, in tiles: it slides back on its base and settles (nothing under reduced motion). */
  knock?(x: number, z: number): void;
  /** The stage light on a figure alone (fill on its colours, rim along its upper edges), so it stands out from the board. */
  setStageLight?(fill: number, rim: THREE.ColorRepresentation, rimAmount: number): void;
  /** The ring painted round its base: whole on the heroes' side, notched on a foe (shape as well as colour tells them apart). */
  setSide?(side: 'friend' | 'foe', color: THREE.ColorRepresentation): void;
  /** Called every frame. `time` is seconds since start; idle animation must be subtle. */
  update(dt: number, time: number): void;
  dispose(): void;
}

export interface RigOptions {
  /** Deterministic variety (stance, tint, idle phase). */
  seed: number;
  quality: Quality;
  boss?: boolean;
  /** Reduced motion: keep poses but no looping idle sway. */
  reducedMotion?: boolean;
  /** A variant's look on its kind's figure (render/models/variants.ts; the captive's rim, captive.ts). */
  look?: FigureLook;
}

/** How a variant differs from the figure it borrows: colour, size, gear on its bones. */
export interface FigureLook {
  /** Multiplies the figure's colours. */
  tint: THREE.ColorRepresentation;
  /** Size relative to the figure. */
  scale: number;
  /** A faint steady rim of this colour. */
  rim?: THREE.ColorRepresentation;
  /** Extra pieces of gear, made for a quality. */
  gear?: (q: Quality) => GearPiece[];
}

/** A piece of gear held by a bone: placed at the bone's joint plus `at` (figure space, rest pose), turned by `rot`. */
export interface GearPiece {
  bone: string;
  object: THREE.Object3D;
  at: [number, number, number];
  rot?: [number, number, number];
}

/** A static or lightly animated prop. */
export interface Prop {
  root: THREE.Group;
  /** Optional per-frame animation (flames, glows). */
  update?(dt: number, time: number): void;
  /** A light the scene's pool may give a point light to (a torch, a brazier, an altar). */
  light?: LightAnchor;
  dispose(): void;
}

export interface DoorProp extends Prop {
  /** Opens or closes the door; the prop animates towards it. */
  setOpen(open: boolean): void;
}

export interface ChestProp extends Prop {
  setOpen(open: boolean): void;
}

export interface AltarProp extends Prop {
  setSealed(sealed: boolean): void;
}

/** A light the scene may assign one of its pooled point lights to. */
export interface LightAnchor {
  position: THREE.Vector3;
  color: number;
  intensity: number;
  /** Flicker amount 0..1. */
  flicker: number;
}

export interface TorchProp extends Prop {
  light: LightAnchor;
}

/** Every spell has its visual (SPELL_FX in fx/spellTable.ts is a complete Record). */
export type SpellVisual = SpellId;

export type BurstKind =
  | 'gold'
  | 'heal'
  | 'dust'
  /** Grit kicked up at the feet of a figure a heavy blow drives back. */
  | 'scuff'
  | 'ash'
  | 'spawn'
  | 'seal'
  | 'door'
  | 'confetti'
  /** A coin catching the light (idle loot shimmer). */
  | 'sparkle'
  /** Coins landing on the floor. */
  | 'coins'
  /** A critical hit on a figure. */
  | 'crit'
  /** A fire flask shattering: flames over the 3×3 square around `at`. */
  | 'flask'
  /** An ember scroll burning to ash at `at`. */
  | 'scroll'
  /** A find (treasure gear) glinting on a hero. */
  | 'glint'
  /** Embers swirling around a hero (kill streak). */
  | 'ember'
  /** A smoke bomb bursting at the feet. */
  | 'smoke'
  /** A brazier kindled: a column of flame and sparks rising out of its bowl (`at` = the flame). */
  | 'flare'
  /** Water welling up over a tile. */
  | 'splash'
  /** Coals catching on a tile: a ring of fire and a spray of sparks. */
  | 'embers'
  /** Unnatural darkness creeping over a tile. */
  | 'mist'
  /** Darkness on a tile lifting: pale motes rising. */
  | 'dispel'
  /** A soft green-gold glow on a figure (a dungeon event's healing). */
  | 'mend'
  /** A cold breath around a figure (a room's ill omen). */
  | 'omen'
  /** A powder barrel blowing up: a fire ball, a shock ring on the floor, sparks and smoke (`at` = the barrel). */
  | 'blast'
  /** Something heavy crashing onto a tile (a chandelier): dust rolling out and grit. */
  | 'crash'
  /** A ward sigil turning a killing blow: a bright rune ring and a dome flash round the figure. */
  | 'ward'
  /** A soft golden shaft of light falling on a figure (a trinket offered). */
  | 'shaft'
  /** A column of light over a find of the fourth grade (`at`: a figure, a chest or a heap), and a taller one for the fifth. */
  | 'renowned'
  | 'peerless'
  /** A small blood-red glint on a figure (the bloodstone drinking a kill). */
  | 'bloodglint'
  /** Bones shattering on a tile (crushed underfoot). */
  | 'bonebreak'
  /** Stone chips and grave dust thrown out of a sarcophagus (`at` = the sarcophagus). */
  | 'lidburst'
  /** A ritual completing: a column of red fire out of the circle. */
  | 'ritual'
  /** Bones knitting back into a figure: pale motes spiralling up. */
  | 'rise';

/** What a used item, or a worn one in a fight, shows (ITEM_FX in fx/items.ts; which item shows which: fx/findLooks.ts). */
export type ItemFx =
  // missiles
  | 'ember' | 'fireball' | 'rime' | 'bolt' | 'acid' | 'thorns' | 'force' | 'thrown' | 'wake'
  // on a foe
  | 'jab' | 'pull' | 'push' | 'curse' | 'sunder' | 'charm' | 'drain' | 'roots' | 'net' | 'ice' | 'stasis'
  // on every foe around
  | 'frostWave' | 'tempest' | 'fear' | 'holy' | 'lightwave'
  // on a hero
  | 'swirl' | 'cleanse' | 'shield' | 'strength' | 'haste' | 'insight' | 'vanish' | 'appear' | 'coins' | 'smoke'
  // on the ground
  | 'blast' | 'quake'
  // worn finds: quick
  | 'sear' | 'prick' | 'stars' | 'sip' | 'dodge';

export interface ItemFxOptions {
  reach?: number;
  size?: number;
  arc?: number;
  time?: number;
}

/**
 * What a board layer (terrain, room pieces, hazards) may ask of the scene that owns it. The World
 * builds one; each layer takes the `Pick` of it that it needs.
 */
export interface SceneHost {
  fx: FxSystem;
  /** World position of a tile's centre on the floor. */
  at(i: number): THREE.Vector3;
  /** Whether a tile has been explored (or the developer's reveal is on). */
  explored(i: number): boolean;
  /** Fog of war on a material (it dims out of sight like the floor). */
  fog<M extends THREE.Material>(m: M): M;
  shake(amount: number): void;
  reduced(): boolean;
  /** Rotation that turns a prop's front away from the nearest wall. */
  facing(x: number, y: number): number;
  /** Lets the scene's light pool light `anchor` (in `obj`'s space) while `handle.tile` is explored; the tile may change later. */
  addLight(anchor: LightAnchor, tile: number, obj: THREE.Object3D): { tile: number };
  removeLight(anchor: LightAnchor): void;
  /** The floor paving to leave out (chasm tiles). */
  hideFloor(tiles: Set<number>): void;
}

/** Particle and effect system owned by the scene. All methods return the effect's length in seconds. */
export interface FxSystem {
  /** A spell travelling from the caster to the target (or centred on `to` for areas/buffs). */
  spell(id: SpellVisual, from: THREE.Vector3, to: THREE.Vector3): number;
  /** Second hop of chain lightning, ranged shots, monster ash darts (a weaver's web, a hexer's curse). */
  bolt(kind: 'arrow' | 'bolt' | 'ash' | 'lightning' | 'web' | 'hex', from: THREE.Vector3, to: THREE.Vector3): number;
  /** Impact on a figure: sparks/blood-dust when damaged, a ring of sparks when blocked. */
  impact(at: THREE.Vector3, damaged: boolean): number;
  /** Trap visuals. */
  trap(kind: TrapType, at: THREE.Vector3): number;
  /** Generic bursts. */
  burst(kind: BurstKind, at: THREE.Vector3): number;
  /** A used item's effect, in the item's tint: from its user's chest to the foe, tile or hero it works on. `reach`: tiles it spreads over; `arc`, `time`: the path of a thrown item. */
  item(kind: ItemFx, from: THREE.Vector3, to: THREE.Vector3, tint: TintId, o?: ItemFxOptions): number;
  /** A red mist drawn out of `from` into `to` (a vampiric elite drinking); returns its length. */
  drain(from: THREE.Vector3, to: THREE.Vector3): number;
  /** A short ring of an elite's colour at its feet as it acts. */
  eliteFlare(at: THREE.Vector3, color: THREE.ColorRepresentation): number;
  update(dt: number, time: number): void;
  /** `keepLights`: a frame-rate step, which keeps the flash lights so no shader recompiles mid-quest. */
  setQuality(q: Quality, keepLights?: boolean): void;
  /** Steady flashes instead of flickering ones. */
  setReducedMotion(v: boolean): void;
  dispose(): void;
}
