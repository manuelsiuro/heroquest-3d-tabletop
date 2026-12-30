// What a device and the host say to each other, one JSON message at a time.

import { FOLK_IDS, type FolkId } from '../content/world/folk';
import { HERO_ORDER, type HeroClass } from '../engine/types';
import { checkOrder } from './orders';
import { maybe, oneOf, oneShape, orNull, shape, text, whole, WRONG, yes } from './shape';
import { COLOURS, type Colour, type News, type Order, type PackNote, type Player, type PlayerId, type Quest, type Room } from './types';

/** Changes with the messages: a page of another version loads itself again. */
export const PROTOCOL = 4;

/** How a device takes part: the whole game on its own screen, the table's shared screen, or a player's hand of buttons beside one. */
export const ROLES = ['classic', 'display', 'pad'] as const;
export type Role = (typeof ROLES)[number];

export const MOST_NAME = 16;

/** A talk that a player has open: with whom, and how far (engine/talk.ts). */
export type Talk = { hero: HeroClass; folk: FolkId; node: string };

export type ToHost =
  /** The first word. `code`: the table's, from its picture code; `device`: what the host gave this device before. */
  | { m: 'hello'; v: number; code: string; device?: string; role: Role }
  /** Sits down: as somebody new, or as one of the table's players (`as`), with their number if they have one. */
  | { m: 'enter'; name?: string; colour?: Colour; as?: PlayerId; pin?: string }
  /** The number this player comes back with from now on ('': none any more). */
  | { m: 'pin'; pin: string }
  /** The leader lets somebody have a player of the table back, or not. */
  | { m: 'admit'; knock: string; yes: boolean }
  | { m: 'order'; id: string; order: Order }
  /** This device has shown everything up to `rev`. */
  | { m: 'seen'; rev: number }
  /** This player talks with a villager, or no longer: the shared screens show it. */
  | { m: 'talk'; talk: Talk | null }
  | { m: 'ping'; at: number }
  | { m: 'leave' };

/** A player to come back as. */
export interface Known extends Player {
  here: boolean;
  /** Asks for a number. */
  pin: boolean;
}

/** The table as the devices see it. */
export type Shown = Omit<Room, 'done' | 'quest'> & { quest: (Omit<Quest, 'undo'> & { undo?: PlayerId }) | null };

export type ToDevice =
  /** `device`: to be kept, and said in the next `hello`. */
  | { m: 'welcome'; device: string; you: PlayerId | null; known: Known[]; room: Shown | null }
  | { m: 'known'; known: Known[] }
  /** The scenarios the host has. */
  | { m: 'packs'; packs: PackNote[] }
  /** What changed at the table, and what happened. */
  | { m: 'turn'; patch: Partial<Shown>; news: News }
  | { m: 'ok'; id: string }
  /** An i18n key. */
  | { m: 'refused'; id?: string; why: string }
  /** What every shared screen has shown (null: there is none, nobody has to wait for it). */
  | { m: 'seen'; rev: number | null }
  | { m: 'talk'; talk: Talk | null }
  /** Somebody asks the leader for a player back; `null`: no more. */
  | { m: 'knock'; knock: string; as: PlayerId | null }
  /** The leader has been asked. */
  | { m: 'wait' }
  | { m: 'pong'; at: number }
  /** The link ends here: another version, a wrong code, too much said, or the host stops. */
  | { m: 'bye'; why: 'version' | 'code' | 'flood' | 'closed' | 'full' };

const check = oneShape<ToHost, 'm'>('m', {
  hello: { v: whole(), code: text(16), device: maybe(text(64)), role: oneOf(ROLES) },
  enter: { name: maybe(text(MOST_NAME)), colour: maybe(oneOf(COLOURS)), as: maybe(text()), pin: maybe(text(8)) },
  pin: { pin: text(8) },
  admit: { knock: text(), yes },
  order: { id: text(40), order: checkOrder },
  seen: { rev: whole() },
  talk: { talk: orNull(shape({ hero: oneOf(HERO_ORDER), folk: oneOf(FOLK_IDS), node: text(40) })) },
  ping: { at: whole() },
  leave: {},
});

/** What a device said, or null when it is nothing the host knows. */
export function readMessage(raw: string): ToHost | null {
  try {
    const m = check(JSON.parse(raw));
    return m === WRONG ? null : m;
  } catch {
    return null;
  }
}

/** The table without what only the host needs. */
export function shown({ done: _, quest, ...room }: Room): Shown {
  if (!quest) return { ...room, quest: null };
  const { undo, ...rest } = quest;
  return { ...room, quest: { ...rest, ...(undo ? { undo: undo.by } : {}) } };
}

/** The fields of the table that are not what they were (a room is never changed in place). */
export function patchOf(was: Room, now: Room): Partial<Shown> {
  const all = shown(now);
  return Object.fromEntries(Object.entries(all).filter(([k]) => now[k as keyof Room] !== was[k as keyof Room]));
}
