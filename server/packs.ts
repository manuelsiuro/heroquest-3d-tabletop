// The scenarios this computer has for its tables: those that come with the game, and those put here from
// files of the level editor, each in a file of its own.

import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getBundledScenarios } from '../src/scenario/bundled';
import { readPackFile, type PackFile } from '../src/scenario/customScenarios';
import type { ScenarioPack } from '../src/scenario/pack';
import { noteOf } from '../src/table/plays';
import type { PackNote } from '../src/table/types';
import { forget, writeWhole } from './files';

const FILE = /^[a-f0-9]{16}\.json$/;
/** (an author's id may be any text: no name for a file) */
const keyOf = (id: string): string => createHash('sha256').update(id).digest('hex').slice(0, 16);

export class Packs {
  private own = new Map<string, ScenarioPack>();
  private bundled = new Map(getBundledScenarios().map((p) => [p.id, p]));
  constructor(private root: string) {
    mkdirSync(root, { recursive: true });
    for (const f of readdirSync(root).filter((x) => FILE.test(x))) {
      const { pack } = readPackFile(readFileSync(join(root, f), 'utf8'));
      if (pack) this.own.set(pack.id, pack);
    }
  }

  get = (id: string): ScenarioPack | null => this.own.get(id) ?? this.bundled.get(id) ?? null;

  /** The players' own first; one that bears the id of a scenario of the game stands in its place. */
  notes = (): PackNote[] => [...this.own.values(), ...[...this.bundled.values()].filter((p) => !this.own.has(p.id))].map(noteOf);

  /** Those put here, for the desk. */
  mine = () => [...this.own.values()].map(({ id, title }) => ({ key: keyOf(id), title }));

  /** Keeps a scenario from a file; one of the same id is replaced. Gives why not, or null. */
  add(raw: string): Exclude<PackFile['error'], undefined> | null {
    const { pack, error } = readPackFile(raw);
    if (!pack) return error;
    writeWhole(join(this.root, `${keyOf(pack.id)}.json`), JSON.stringify(pack));
    this.own.set(pack.id, pack);
    return null;
  }

  remove(key: string): void {
    for (const id of this.own.keys())
      if (keyOf(id) === key) {
        forget(join(this.root, `${key}.json`));
        this.own.delete(id);
      }
  }
}
