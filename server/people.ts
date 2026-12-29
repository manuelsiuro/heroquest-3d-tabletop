// Who has played on this computer: names, the devices they come back with, and their number if they
// want one. Neither a device's word nor a number is written down as it is.

import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { renameSync } from 'node:fs';
import { join } from 'node:path';
import { isRaw } from '../src/game/saveCheck';
import { oneOf, WRONG } from '../src/table/shape';
import { COLOURS, type Colour, type Player, type PlayerId } from '../src/table/types';
import { isThere, readJson, writeWhole } from './files';

interface Person extends Player {
  devices: string[];
  pin?: { salt: string; hash: string };
  /** Quests played and won, and when they last sat here. */
  quests: number;
  won: number;
  last: number;
}

const DEVICES = 8;
const hash = (word: string) => createHash('sha256').update(word).digest('hex');
const hashPin = (pin: string, salt: string) => scryptSync(pin, salt, 32);
const colourOf = oneOf(COLOURS);

/** No letters and figures that look alike. */
const CODE = 'ABCDEFGHJKLMNPQRTUVWXYZ2346789';
const newCode = () => [...randomBytes(5)].map((b) => CODE[b % CODE.length]).join('');

export class People {
  private people: Person[] = [];
  /** The word that lets a device in: in the address that the picture code holds. */
  code: string;
  private file: string;

  constructor(root: string) {
    this.file = join(root, 'players.json');
    const raw = readJson(this.file);
    // (a damaged list is put aside, not written over: the tables still know their players)
    if (!isRaw(raw) && isThere(this.file)) renameSync(this.file, join(root, `players.damaged-${Date.now()}.json`));
    const list = isRaw(raw) && Array.isArray(raw.players) ? raw.players : [];
    for (const p of list) {
      if (!isRaw(p) || typeof p.id !== 'string' || typeof p.name !== 'string') continue;
      const colour = colourOf(p.colour);
      const { pin } = p;
      this.people.push({
        id: p.id,
        name: p.name,
        colour: colour === WRONG ? COLOURS[0] : colour,
        devices: Array.isArray(p.devices) ? p.devices.filter((d) => typeof d === 'string') : [],
        ...(isRaw(pin) && typeof pin.salt === 'string' && typeof pin.hash === 'string' ? { pin: { salt: pin.salt, hash: pin.hash } } : {}),
        quests: Number(p.quests) || 0,
        won: Number(p.won) || 0,
        last: Number(p.last) || 0,
      });
    }
    this.code = isRaw(raw) && typeof raw.code === 'string' && raw.code.length >= 5 ? raw.code : newCode();
    this.save();
  }

  private save = () => writeWhole(this.file, JSON.stringify({ v: 1, code: this.code, players: this.people }, null, 1));
  private get = (id: PlayerId) => this.people.find((p) => p.id === id);

  newDevice = (): string => randomBytes(24).toString('base64url');
  /** Whose device this is. */
  owner = (device: string): Player | null => this.people.find((p) => p.devices.includes(hash(device))) ?? null;

  add(name: string, colour: Colour, device: string, pin: string | undefined, now: number): Player {
    const p: Person = { id: randomBytes(6).toString('hex'), name, colour, devices: [], quests: 0, won: 0, last: now };
    this.people.push(p);
    this.give(p, device, now);
    if (pin) this.setPin(p.id, pin);
    return { id: p.id, name, colour };
  }

  /** From now on this device is theirs. A player this computer has never heard of (their table came from another) is known from now on. */
  give({ id, name, colour }: Player, device: string, now: number): void {
    const word = hash(device);
    for (const p of this.people) p.devices = p.devices.filter((d) => d !== word);
    if (!this.get(id)) this.people.push({ id, name, colour, devices: [], quests: 0, won: 0, last: now });
    const p = this.get(id)!;
    p.devices = [...p.devices, word].slice(-DEVICES);
    p.last = now;
    this.save();
  }

  /** A device whose player leaves for good is nobody's. */
  take(device: string): void {
    for (const p of this.people) p.devices = p.devices.filter((d) => d !== hash(device));
    this.save();
  }

  setPin(id: PlayerId, pin: string | undefined): void {
    const p = this.get(id);
    if (!p) return;
    if (pin) {
      const salt = randomBytes(12).toString('hex');
      p.pin = { salt, hash: hashPin(pin, salt).toString('hex') };
    } else delete p.pin;
    this.save();
  }

  hasPin = (id: PlayerId): boolean => Boolean(this.get(id)?.pin);
  isPin(id: PlayerId, pin: string): boolean {
    const p = this.get(id)?.pin;
    return Boolean(p) && timingSafeEqual(hashPin(pin, p!.salt), Buffer.from(p!.hash.padEnd(64, '0').slice(0, 64), 'hex'));
  }

  /** A quest is over for those who were there. */
  played(ids: readonly PlayerId[], won: boolean, now: number): void {
    for (const id of ids) {
      const p = this.get(id);
      if (!p) continue;
      p.quests++;
      if (won) p.won++;
      p.last = now;
    }
    this.save();
  }
}
