// The moments with a tune of their own (sounds.ts): one plays at a time. A tune asked for during another
// waits for it, the same one twice is heard once, and audio.ts lowers them all under a spoken line.

/** Seconds before the next tune may begin: the notes, without the tail that rings on. */
export const FANFARES: Readonly<Record<string, number>> = {
  victory: 2,
  defeat: 2.8,
  heroDeath: 1.4,
  boss: 1.6,
  levelUp: 1.3,
  levels: 1.1,
  find_renowned: 1.2,
  find_peerless: 1.8,
  offer: 0.9,
};

/** A tune that would wait longer than this comes too late for its moment, and is left out. */
export const LATEST = 3;

export function createFanfares() {
  /** What plays last, and when it is over. */
  let last = '';
  let free = 0;
  /** Seconds a sound asked for at `now` has to wait; null: it is not played. Effects that are no fanfare never wait. */
  return (name: string, now: number): number | null => {
    const length = FANFARES[name];
    if (!length) return 0;
    const wait = Math.max(0, free - now);
    if (wait > LATEST || (wait > 0 && name === last)) return null;
    last = name;
    free = now + wait + length;
    return wait;
  };
}
