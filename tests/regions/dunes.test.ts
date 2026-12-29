// The Amber Waste's own: its heat, what its people say along the whole story, its choices, and the ground plans
// its chapters are about. What every land promises is in tests/regions.test.ts.
import { describe, expect, it } from 'vitest';
import { CATALOGUE } from '../../src/content/catalogue';
import { CHAPTERS } from '../../src/content/world/regions/dunes/chapters';
import { ECHOES } from '../../src/content/world/regions/dunes/echoes';
import { ENDING } from '../../src/content/world/regions/dunes/ending';
import { DUNES_CHAPTERS, DUNES_FOLK, DUNES_SIDES } from '../../src/content/world/regions/dunes/ids';
import { DUNES } from '../../src/content/world/regions/dunes';
import { MEETINGS } from '../../src/content/world/regions/dunes/meetings';
import { PLACES } from '../../src/content/world/regions/dunes/places';
import { QUESTS } from '../../src/content/world/regions/dunes/quests';
import { ERRANDS, NOON_WAYS, TALKS } from '../../src/content/world/regions/dunes/talks';
import type { Reply } from '../../src/content/world/talks';
import { echoed } from '../../src/engine/echoes';
import { holds } from '../../src/engine/folk';
import { int } from '../../src/engine/rng';
import { greeting, nodeOf, replies } from '../../src/engine/talk';
import type { QuestDef } from '../../src/engine/types';
import { validateQuest } from '../../src/engine/validate';
import en from '../../src/i18n/regions/dunes.en';
import fr from '../../src/i18n/regions/dunes.fr';

type Folk = (typeof DUNES_FOLK)[number];
const CHOICES: Array<[asker: Folk, ways: string[]]> = [
  ['waterseller', ['cup:shown', 'cup:sold']],
  ['glasswright', ['cullet:told', 'cullet:kept']],
  ['porter', ['yoke:truth', 'yoke:kind']],
];
const chapter = (id: string): QuestDef => CHAPTERS.find((q) => q.id === id)!;
const standing = QUESTS.flatMap((q) => q.folk ?? []);
const here = (folk: Folk, facts: readonly string[]) => holds(standing.find((f) => f.id === folk)!.when, facts);

/** A company's whole story: its fights won in some order, somebody visited in between, the answers picked by `pick`. */
function play(seed: number, pick: (open: Reply[], at: string, dice: { rng: number }) => Reply, heard: (at: string) => void = () => {}): string[] {
  const dice = { rng: seed * 7919 };
  let facts: string[] = [];
  const visit = () => {
    for (const folk of DUNES_FOLK) {
      if (!here(folk, facts) || int(dice, 3) === 0) continue;
      let node = greeting(TALKS[folk], facts)!;
      for (let i = 0; i < 30; i++) {
        heard(`${folk}.${node.id}`);
        const r = pick(replies(node, facts), `${folk}.${node.id}`, dice);
        facts = [...new Set([...facts, ...(r.facts ?? [])])];
        if (r.bye) break;
        node = r.to ? nodeOf(TALKS[folk], r.to)! : greeting(TALKS[folk], facts)!;
      }
    }
  };
  const fights: string[][] = [[...DUNES_CHAPTERS], [...DUNES_SIDES], ['road:jar', 'road:scorpion', 'road:girl']];
  while (fights.some((f) => f.length)) {
    if (int(dice, 10) < 8) visit();
    const next = fights[int(dice, fights.length)].shift();
    if (next) facts.push(next.includes(':') ? next : `won:${next}`);
  }
  for (let i = 0; i < 6; i++) visit();
  facts.push(`noon:${NOON_WAYS[int(dice, NOON_WAYS.length)]}`);
  for (let i = 0; i < 12; i++) visit();
  return facts;
}

/** Steps from the start to the exit, over open ground (no diagonal, no ladder). */
function walk(q: QuestDef): number {
  const goal = q.exit!.join();
  const seen = new Set([q.start[0].join()]);
  let edge: Array<readonly [number, number]> = [q.start[0]];
  for (let n = 0; edge.length; n++) {
    if (edge.some((p) => p.join() === goal)) return n;
    edge = edge.flatMap(([x, y]) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const).filter(([x, y]) => q.map[y][x] !== '#' && !seen.has(`${x},${y}`) && seen.add(`${x},${y}`));
  }
  return Infinity;
}

describe('the heat', () => {
  it('makes noon dear and the night the better time to walk', () => {
    expect(DUNES.rules.noonMeals).toBe(1);
    expect(DUNES.rules.nightRisk).toBeLessThan(0);
  });

  it('is felt on a map with room between its places, three of them on nobody’s', () => {
    const at = Object.entries(PLACES);
    for (const [a, p] of at) for (const [b, q] of at) if (a < b) expect(Math.hypot(p.x - q.x, p.y - q.y), `${a} ${b}`).toBeGreaterThanOrEqual(7);
    const secret = at.flatMap(([id, p]) => (p.secret ? [id] : []));
    expect(secret).toEqual(['singing', 'mirage', 'cistern']);
    for (const id of secret) expect(DUNES_FOLK.some((f) => TALKS[f].some((n) => n.replies.some((r) => r.facts?.includes(`know:${id}`)))), id).toBe(true);
  });
});

describe('what they say', () => {
  it('can all be heard, whatever a company does first and answers', () => {
    const met = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const facts = play(seed, (open, at, dice) => open[int(dice, open.length)] ?? expect.fail(`${at} leaves nothing to answer`), (at) => met.add(at));
      for (const [, ways] of CHOICES) expect(ways.filter((w) => facts.includes(w)).length, ways.join()).toBeLessThan(2);
    }
    expect(DUNES_FOLK.flatMap((f) => TALKS[f].map((n) => `${f}.${n.id}`)).filter((x) => !met.has(x))).toEqual([]);
  });

  it('lets a company that says yes keep every promise and make every choice', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const asked = new Set<string>();
      const facts = play(seed, (open, at) => {
        const fresh = open.find((r) => !r.bye && !asked.has(`${at}.${r.id}.${r.to}`)) ?? open.find((r) => r.bye) ?? open[0];
        asked.add(`${at}.${fresh.id}.${fresh.to}`);
        return fresh;
      });
      for (const q of [...Object.keys(ERRANDS), ...DUNES_SIDES]) expect(facts, `${seed} ${q}`).toContain(`paid:${q}`);
      for (const [, ways] of CHOICES) expect(ways.some((w) => facts.includes(w)), ways.join()).toBe(true);
    }
  });

  it('gives each of the four heroes one thing that only they can say', () => {
    const by = DUNES_FOLK.flatMap((f) => TALKS[f].flatMap((n) => n.replies.flatMap((r) => (r.hero ? [`${r.hero} ${r.facts}`] : []))));
    expect([...new Set(by)].sort()).toEqual(['arcanist sum:checked', 'ranger step:heard', 'runesmith lining:told', 'sellsword ford:owned']);
  });

  it('gives nothing away: nobody speaks her name before the tomb has', () => {
    const told = DUNES_FOLK.flatMap((f) => TALKS[f].filter((n) => /Ione/.test((en as Record<string, string>)[`talk.${f}.${n.id}`] ?? '')).map((n) => `${f}.${n.id}`));
    expect(told).toEqual([]);
    for (const [k, text] of Object.entries(en)) if (/\bIone\b/.test(text)) expect(k).toMatch(/stilltomb|\.ione$|word\.broken|epilogue/);
  });

  it('names on the road only creatures that there are', () => {
    for (const [id, { who }] of Object.entries(MEETINGS)) if (who?.startsWith('bestiary/')) expect(CATALOGUE.some((e) => e.id === who.slice(9)), id).toBe(true);
  });
});

describe('the choices', () => {
  const lines = ENDING.cards.flatMap((c) => c.tells.flat());

  it('are remembered each way by somebody else, by a chapter still ahead and by the end', () => {
    const made: Record<string, string> = { cup: 'drywell', cullet: 'glasskiln', yoke: 'bonemarket' };
    for (const [asker, ways] of CHOICES)
      for (const way of ways) {
        const others = DUNES_FOLK.filter((f) => f !== asker && TALKS[f].some((n) => n.when?.has?.includes(way) || n.replies.some((r) => r.when?.has?.includes(way))));
        const felt = ECHOES.filter((e) => e.when?.has?.includes(way));
        expect([others.length > 0, felt.length > 0, lines.some((l) => l.when?.has?.includes(way))], way).toEqual([true, true, true]);
        for (const e of felt) expect(chapter(e.quest).order, e.id).toBeGreaterThan(chapter(made[way.split(':')[0]]).order);
      }
  });

  it('make sound boards, whichever of them are felt together', () => {
    for (const q of CHAPTERS) {
      const ids = ECHOES.filter((e) => e.quest === q.id).map((e) => e.id);
      for (let some = 1; some < 1 << ids.length; some++) expect(validateQuest(echoed(q, ids.filter((_, i) => some & (1 << i)))), `${q.id} ${some}`).toEqual([]);
    }
    for (const { id, quest, change } of ECHOES) {
      const q = chapter(quest);
      for (const [x, y] of change.clear ?? []) expect(q.terrain!.some((t) => x >= t.x && y >= t.y && x < t.x + (t.w ?? 1) && y < t.y + (t.h ?? 1)), `${id} ${x},${y}`).toBe(true);
      for (const d of change.known ?? []) expect(q.doors[Number(d.slice(1)) - 1].secret, id).toBe(true);
      if (change.trigger) expect(q.triggers!.some((t) => t.id === change.trigger!.id), id).toBe(true);
    }
  });
});

describe('the boards', () => {
  it('are what their chapters are about', () => {
    // the well goes down twice round, and the ladder saves most of the way
    const well = chapter('drywell');
    expect(walk(well)).toBeGreaterThan(60);
    expect(well.pieces!.filter((p) => p.type === 'ladder')).toHaveLength(2);
    // the shadow opens a gate on each side of the dial, one after the other
    const sides = chapter('dialcourt').triggers!.map((t) => (t.when.kind === 'round' ? t.when.n : 0));
    expect(sides).toEqual([...sides].sort((a, b) => a - b));
    // over the dry river there is a way when both its bridges are cut
    const gate = chapter('sandgate');
    const river = gate.terrain!.filter((t) => t.type === 'chasm').flatMap((t) => Array.from({ length: t.w ?? 1 }, (_, i) => t.x + i));
    const dry = [...gate.map[17]].flatMap((c, x) => (c !== '#' && !river.includes(x) ? [x] : []));
    expect(dry.filter((x) => !gate.pieces!.some((p) => p.type === 'bridge' && p.x === x)).length).toBeGreaterThan(0);
  });
});

describe('the words', () => {
  it('are the same ones in both languages, none empty, each with its breaks and its gaps', () => {
    expect(Object.keys(fr)).toEqual(Object.keys(en));
    for (const [k, text] of Object.entries(en)) {
      const french = (fr as Record<string, string>)[k];
      expect(french.length * text.length, k).toBeGreaterThan(0);
      expect([french.split('\n').length, french.match(/\{\w+\}/g)], k).toEqual([text.split('\n').length, text.match(/\{\w+\}/g)]);
      expect(`${text} ${french}`, k).not.toMatch(/'|\.\.\.\./);
    }
  });
});
