// One host at a time looks after a folder of saves: the one that does says so in a file there. A second
// start finds it, and leads to its page instead.

import { closeSync, mkdirSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { isRaw } from '../src/game/saveCheck';
import { forget, readJson, writeWhole } from './files';

export interface Alone {
  /** The port of the host that is there already. */
  running?: number;
  /** Says where this host is found. */
  at(port: number): void;
  release(): void;
}

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

function lives(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    // (it is there, and somebody else's)
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** Whether the host of that program answers at that port: another may bear its number, or have its port, by now. */
async function answers(port: number, pid: number): Promise<boolean> {
  try {
    const res = await fetch(`http://localhost:${port}/desk/state`, { headers: { 'x-desk': '1' }, signal: AbortSignal.timeout(2000) });
    return ((await res.json()) as { pid?: number }).pid === pid;
  } catch {
    return false;
  }
}

const textOf = (file: string): string | null => {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
};

/** `patience`: how often a host that does not answer (it may just be starting) is asked again, every half second. */
export async function alone(data: string, patience = 12): Promise<Alone> {
  mkdirSync(data, { recursive: true });
  const file = join(data, 'host.json');
  const { pid } = process;
  const mine: Alone = {
    at: (port) => writeWhole(file, JSON.stringify({ pid, port })),
    release: () => {
      const now = readJson(file);
      if (isRaw(now) && now.pid === pid) forget(file);
    },
  };
  for (let asked = 0; ; ) {
    try {
      const fd = openSync(file, 'wx');
      writeSync(fd, JSON.stringify({ pid, port: 0 }));
      closeSync(fd);
      return mine;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
    const said = textOf(file);
    const there = readJson(file);
    const other = isRaw(there) ? Number(there.pid) : NaN;
    const port = isRaw(there) ? Number(there.port) : 0;
    if (other && other !== pid && lives(other)) {
      if (port && (await answers(port, other))) return { ...mine, running: port };
    } else if (there !== undefined) asked = patience;
    if (asked++ < patience) {
      await wait(500);
      continue;
    }
    // its program is gone, without a word: the file is put aside, if it is still the same
    asked = 0;
    if (textOf(file) !== said) continue;
    try {
      renameSync(file, `${file}.${pid}`);
      forget(`${file}.${pid}`);
    } catch {
      // (another start was quicker)
    }
  }
}
