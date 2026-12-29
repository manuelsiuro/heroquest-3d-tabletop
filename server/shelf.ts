// The tables kept on this computer, each in a folder of its own:
//   table.json    everything but the quest under way
//   quest.json    the quest under way, after every action
//   backups/      table.json as it was before the last quests
// The table says which quest is its own (`quest`: a key). So whatever moment the computer stops at, a
// quest is never gone on with after its end, nor lost at its beginning.

import { randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mendDone, mendRoom, questOfSave, questSave } from '../src/table/mend';
import { newRoom } from '../src/table/room';
import type { Room } from '../src/table/types';
import { activateFor } from '../src/scenario/customScenarios';
import type { LocaleText } from '../src/scenario/pack';
import { isRaw } from '../src/game/saveCheck';
import { SAVE_VERSION } from '../src/game/storage';
import { readSaveFile } from '../src/game/transfer';
import { forget, isThere, readJson, writeWhole } from './files';

const BACKUPS = 10;
const ID = /^[a-z0-9]{8}$/;

export interface Summary {
  id: string;
  name: string;
  players: string[];
  region: string | null;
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

export class Shelf {
  /** The key of the quest under way, by table. */
  private keys = new Map<string, string>();
  constructor(private root: string) {
    mkdirSync(root, { recursive: true });
  }

  private at = (id: string, ...file: string[]) => {
    if (!ID.test(id)) throw new Error(`no such table: ${id}`);
    return join(this.root, id, ...file);
  };

  list(): Summary[] {
    return readdirSync(this.root)
      .filter((id) => ID.test(id))
      .map((id): Summary => {
        const raw = readJson(this.at(id, 'table.json'));
        const savedAt = isRaw(raw) && typeof raw.savedAt === 'number' ? raw.savedAt : 0;
        const [r, q] = this.kept(id) ?? [];
        if (!r) return { id, name: '', players: [], region: null, tale: null, won: 0, quest: null, savedAt, broken: true };
        return { id, name: r.name, players: r.players.map((p) => p.name), region: r.campaign?.region ?? (r.campaign ? 'vale' : null), tale: r.at === 'tale' ? r.pack!.title : null, won: r.campaign?.completed.length ?? 0, quest: q && isRaw(q.state) && typeof q.state.questId === 'string' ? q.state.questId : null, savedAt };
      })
      .sort((a, b) => b.savedAt - a.savedAt);
  }

  create(name: string, now: number): Room {
    const id = [...randomBytes(8)].map((b) => (b % 36).toString(36)).join('');
    const room = newRoom(id, name);
    this.save(null, room, now);
    return room;
  }

  /** The table between two quests, and the quest that is its own as it was written; its last backup if the file is damaged. */
  private kept(id: string): [Room, (Record<string, unknown> & { key: string }) | null] | null {
    for (const file of [this.at(id, 'table.json'), ...this.backups(id).map((b) => this.at(id, 'backups', b))]) {
      const raw = readJson(file);
      const room = mendRoom(raw);
      if (!room || room.id !== id) continue;
      const q = readJson(this.at(id, 'quest.json'));
      const key = isRaw(raw) ? raw.quest : null;
      return [room, typeof key === 'string' && isRaw(q) && q.key === key ? { ...q, key } : null];
    }
    return null;
  }

  /** The table as it was left. */
  load(id: string): Room | null {
    const [room, q] = this.kept(id) ?? [];
    if (!room || !q) return room ?? null;
    // (a scenario's quest can only be read with its scenario in the game)
    if (room.at === 'tale' && isRaw(q.state)) activateFor(room.pack!, String(q.state.questId));
    const quest = questOfSave(q);
    if (!quest) return room;
    this.keys.set(id, q.key);
    return { ...room, quest: { ...quest, id: parseInt(q.key) }, over: null, rev: Math.max(room.rev, Number(q.rev) || 0), done: mendDone(q.done, room.players) };
  }

  /** The table to be taken elsewhere, while another may be open: the quest of a scenario stays here, and the game's own scenario is left as it is. */
  look(id: string): Room | null {
    const [room, q] = this.kept(id) ?? [];
    const quest = room?.at === 'land' && q ? questOfSave(q) : null;
    return room ? { ...room, quest } : null;
  }

  /** Newest first. */
  backups(id: string): string[] {
    const dir = this.at(id, 'backups');
    return isThere(dir) ? readdirSync(dir).filter((f) => /^\d+\.json$/.test(f)).sort((a, b) => parseInt(b) - parseInt(a)) : [];
  }

  /** Writes what changed since `was`. When it comes back, it is on the disk. */
  save(was: Room | null, room: Room, now: number): void {
    const { id, quest } = room;
    const file = this.at(id, 'table.json');
    const begun = quest && !was?.quest;
    // the company before it sets out, and before a quest's end changes it
    if ((was?.campaign || was?.run) && Boolean(was.quest) !== Boolean(quest) && isThere(file)) this.backup(id, was.rev);
    const key = begun ? `${room.rev}-${now}` : quest ? (this.keys.get(id) ?? null) : null;
    if (quest && (begun || quest !== was?.quest || room.done !== was?.done)) writeWhole(this.at(id, 'quest.json'), JSON.stringify({ ...questSave(quest, now), key, rev: room.rev, done: room.done }));
    const { quest: _, vote: __, lent: ___, here: ____, ...kept } = room;
    if (!was || !quest || begun || Object.keys(kept).some((k) => k !== 'rev' && k !== 'done' && room[k as keyof Room] !== was[k as keyof Room])) writeWhole(file, JSON.stringify({ ...kept, quest: key, savedAt: now }));
    // (only now: had something not been written, the quest before would still be the table's own)
    if (key) this.keys.set(id, key);
    else this.keys.delete(id);
    if (!quest && was?.quest) {
      try {
        forget(this.at(id, 'quest.json'));
      } catch {
        // (no table says that it is its own any more)
      }
    }
  }

  private backup(id: string, rev: number) {
    mkdirSync(this.at(id, 'backups'), { recursive: true });
    writeWhole(this.at(id, 'backups', `${rev}.json`), readFileSync(this.at(id, 'table.json'), 'utf8'));
    for (const old of this.backups(id).slice(BACKUPS)) forget(this.at(id, 'backups', old));
  }

  remove(id: string): void {
    forget(this.at(id));
    this.keys.delete(id);
  }

  /** The table as a save of the game for one player. */
  export(room: Room, now: number): string {
    return JSON.stringify({ version: SAVE_VERSION, campaign: room.campaign, quest: room.quest && room.at === 'land' && !room.quest.day ? questSave(room.quest, now) : null, book: room.book, scenarios: [], exportedAt: now }, null, 2);
  }

  /** A new table with the company of such a save. */
  import(name: string, raw: string, now: number): Room | 'broken' | 'version' {
    const file = readSaveFile(raw);
    if (typeof file === 'string') return file;
    if (!file.campaign) return 'broken';
    const empty = newRoom(this.create(name, now).id, name);
    const mended = mendRoom({ ...empty, campaign: file.campaign, book: file.book ?? {} })!;
    const room: Room = { ...mended, rev: 1, quest: file.quest ? questOfSave(file.quest) : null };
    this.save(empty, room, now);
    return room;
  }
}
