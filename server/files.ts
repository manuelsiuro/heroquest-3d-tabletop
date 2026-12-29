// Files that are whole or not there: written beside their place, then put in it at once.

import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** Something else on the computer (an antivirus, a copy to a cloud) may hold a file for a moment: it is asked for again. */
function patiently<T>(f: () => T): T {
  for (let tries = 0; ; tries++) {
    try {
      return f();
    } catch (e) {
      if (tries >= 8 || !['EPERM', 'EACCES', 'EBUSY'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10 * 2 ** Math.min(tries, 5));
    }
  }
}

export function writeWhole(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  const beside = `${file}.new`;
  try {
    const fd = patiently(() => openSync(beside, 'w'));
    try {
      // (all of it, or an error: a disk that fills up may take only a part)
      writeFileSync(fd, text);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    patiently(() => renameSync(beside, file));
  } catch (e) {
    try {
      forget(beside);
    } catch {
      // (what went wrong first is what counts)
    }
    throw e;
  }
}

/** What a file holds; undefined when there is none, or it is damaged. */
export function readJson(file: string): unknown {
  try {
    return JSON.parse(patiently(() => readFileSync(file, 'utf8'))) as unknown;
  } catch {
    return undefined;
  }
}

export const forget = (file: string): void => rmSync(file, { force: true, recursive: true });
export const isThere = (file: string): boolean => existsSync(file);
