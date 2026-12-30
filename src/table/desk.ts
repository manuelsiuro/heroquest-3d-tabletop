// What the host's own page (ui/lan/Desk.tsx) is told by the host program (server/desk.ts).

import type { RegionId } from '../content/world/region';
import type { LocaleText } from '../scenario/pack';
import type { Role } from './protocol';
import type { PlayerId } from './types';

/** A table kept on this computer. */
export interface Summary {
  id: string;
  name: string;
  players: string[];
  region: RegionId | null;
  /** The scenario the table is with. */
  tale: LocaleText | null;
  /** Chapters won. */
  won: number;
  /** A quest under way. */
  quest: string | null;
  savedAt: number;
  /** Its file cannot be read, nor any of its backups. */
  broken?: true;
}

export interface DeskState {
  /** The word that lets a device in. */
  code: string;
  addresses: string[];
  port: number;
  /** The program's, for a second start to know it by. */
  pid: number;
  /** The program can be stopped from here. */
  quits: boolean;
  open: string | null;
  tables: Summary[];
  /** Those put here from files. */
  scenarios: Array<{ key: string; title: LocaleText }>;
  devices: Array<{ role: Role; player: PlayerId | null }>;
}
