// What the heroes say at the big moments: one short line over the speaker's head, never two at once
// and never often. Words: `bark.<moment>.<class>.<n>` texts. A quest's master speaks first when the
// company first sees them, if the quest has words for it (`foe.<quest>.line`).
import { monsterVisible, visibleOf } from '../engine/queries';
import type { GameEvent, GameState, HeroClass, HeroState } from '../engine/types';
import { questWords } from './text';

/** Each moment: how many lines a hero has for it, how likely one is said, and whether it may cut in on the quiet since the last. */
export const BARKS = {
  start: { lines: 1, chance: 1, urgent: true },
  boss: { lines: 1, chance: 1, urgent: true },
  down: { lines: 2, chance: 1, urgent: true },
  raised: { lines: 1, chance: 1, urgent: true },
  streak: { lines: 2, chance: 0.8 },
  hurt: { lines: 2, chance: 0.5 },
  find: { lines: 2, chance: 0.5 },
  secret: { lines: 1, chance: 0.6 },
  tide: { lines: 1, chance: 1 },
} as const satisfies Record<string, { lines: number; chance: number; urgent?: boolean }>;
export type BarkMoment = keyof typeof BARKS;

export interface Bark {
  id: number;
  /** Whose head it is over: `hero:ranger`, `monster:king`. */
  who: `hero:${HeroClass}` | `monster:${string}`;
  key: string;
  /** What is said in answer, once this one has been read. */
  then?: Bark;
}

/** How long a line stays up, in ms: long enough to read, and about as long as it takes to say. */
export const barkMs = (words: string) => Math.max(3600, 1500 + words.length * 70);

/** Quiet after a line, in ms. */
const QUIET = 9000;

/** Who has something to say about an event, and at which moment. `s`: the state after the step. */
export function barkMoment(e: GameEvent, s: GameState, met: ReadonlySet<string>): { moment: BarkMoment; hero: HeroClass } | null {
  const up = (h: HeroState) => h.alive && !h.escaped;
  const near = (from: HeroState) => s.heroes.filter((h) => h !== from && up(h)).sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
  const of = (id: HeroClass) => s.heroes.find((h) => h.id === id)!;
  switch (e.t) {
    case 'phase': {
      if (e.phase !== 'heroes') return null;
      const vis = visibleOf(s);
      return s.monsters.some((m) => m.boss && m.alive && !met.has(m.id) && monsterVisible(s, vis, m)) ? { moment: 'boss', hero: s.active } : null;
    }
    case 'down': {
      const friend = near(of(e.hero));
      return friend ? { moment: 'down', hero: friend.id } : null;
    }
    case 'raise':
      return e.by ? { moment: 'raised', hero: e.hero } : null;
    case 'death':
      return e.who.kind === 'monster' && e.by && (e.streak ?? 1) >= 2 ? { moment: 'streak', hero: e.by } : null;
    case 'attack': {
      if (e.to.kind !== 'hero' || e.damage <= 0) return null;
      const h = of(e.to.id);
      return up(h) && h.body <= 2 ? { moment: 'hurt', hero: h.id } : null;
    }
    case 'findGain':
      return { moment: 'find', hero: e.hero };
    case 'found':
      return e.secrets > 0 ? { moment: 'secret', hero: e.hero } : null;
    case 'dreadLevel':
      return e.rising && e.level >= 2 ? { moment: 'tide', hero: s.active } : null;
    default:
      return null;
  }
}

/** Keeps the time between two lines and the bosses already greeted. */
export function createBarker(say: (b: Bark) => void, clock: () => number = () => performance.now(), chance: () => number = Math.random) {
  let last = -Infinity;
  let id = 0;
  const met = new Set<string>();
  const speak = (moment: BarkMoment, hero: HeroClass, after?: Pick<Bark, 'who' | 'key'>) => {
    const rule: { lines: number; chance: number; urgent?: boolean } = BARKS[moment];
    if ((!rule.urgent && clock() - last < QUIET) || chance() >= rule.chance) return;
    last = clock();
    const bark: Bark = { id: ++id, who: `hero:${hero}`, key: `bark.${moment}.${hero}.${1 + Math.floor(chance() * rule.lines)}` };
    say(after ? { ...after, id: ++id, then: bark } : bark);
  };
  return {
    speak,
    hear(e: GameEvent, s: GameState) {
      const b = barkMoment(e, s, met);
      if (!b) return;
      let after: Pick<Bark, 'who' | 'key'> | undefined;
      if (b.moment === 'boss') {
        const words = met.size ? null : questWords(s.questId, 'foe', 'line');
        const vis = visibleOf(s);
        const master = s.monsters.find((m) => m.boss && m.alive && monsterVisible(s, vis, m));
        if (words && master) after = { who: `monster:${master.id}`, key: words };
        for (const m of s.monsters) if (m.boss) met.add(m.id);
      }
      speak(b.moment, b.hero, after);
    },
  };
}
