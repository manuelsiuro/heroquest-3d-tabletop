// What a page is in the players' hands: the whole game (alone, or at a table), a screen on the wall that
// nobody touches, or a phone beside one (table/protocol.ts `Role`).
import { createContext, useContext, useEffect, useRef } from 'react';
import { voice } from '../../game/voice';
import { t } from '../../i18n';

export type Device = 'whole' | 'wall' | 'hand';
const Held = createContext<Device>('whole');
export const DeviceIs = Held.Provider;
export const useDevice = () => useContext(Held);

/** How long a page stays up for a whole room to read it, in milliseconds: by its words. */
const READ = { least: 7000, letter: 62, most: 60_000 };
const readFor = (words: string) => Math.min(READ.most, Math.max(READ.least, words.length * READ.letter));

/** On a screen nobody touches, a page goes on by itself: once there was time to read `keys` (its texts), and the voice is done. */
export function useGoesOn(next: (() => void) | null, keys: readonly string[]) {
  const wall = useDevice() === 'wall';
  const latest = useRef(next);
  latest.current = next;
  const page = keys.join();
  const on = wall && next !== null;
  useEffect(() => {
    if (!on) return;
    const start = Date.now();
    const due = readFor(page.split(',').map((k) => t(k)).join(' '));
    const tick = setInterval(() => {
      const gone = Date.now() - start;
      if (gone < due || (voice.speaking && gone < READ.most * 2)) return;
      clearInterval(tick);
      latest.current?.();
    }, 500);
    return () => clearInterval(tick);
  }, [on, page]);
}
