// The White Marches: what only this land has. Its choices are remembered, its talks and errands all lead
// somewhere, its echoes make sound boards, and its puzzles open.
import { describe, expect, it } from 'vitest';
import { RIME } from '../../src/content/world/regions/rime';
import { WAYS } from '../../src/content/world/regions/rime/ending';
import type { FolkId } from '../../src/content/world/folk';
import type { Reply } from '../../src/content/world/talks';
import { echoed } from '../../src/engine/echoes';
import { holds } from '../../src/engine/folk';
import { int } from '../../src/engine/rng';
import { greeting, nodeOf, replies } from '../../src/engine/talk';
import { HERO_ORDER, type QuestDef } from '../../src/engine/types';
import { validateQuest } from '../../src/engine/validate';
import { LANGS, t } from '../../src/i18n';
import { replyText } from '../../src/ui/contentText';

const { chapters, quests, talks, echoes, errands, meetings, places, ending } = RIME;
const FOLK = Object.keys(RIME.folkHome) as FolkId[];
const FIGHTS = quests.filter((q) => !q.peaceful).map((q) => q.id.split('.')[1]);
const CHOICES: Array<[FolkId, string[]]> = [
  ['hearthkeeper', ['beds:burned', 'beds:left']],
  ['trapper', ['stag:spared', 'stag:hunted']],
  ['skald', ['verse:sung', 'verse:hushed']],
  ['housecarl', ['letter:given', 'letter:burned']],
];
const marks = Object.values(meetings).flatMap((m) => [m.a, m.b]).flatMap((o) => o.ok.flatMap((e) => (e[0] === 'mark' ? [`road:${e[1]}`] : [])));
const board = (id: string) => quests.find((q) => q.id === `rime.${id}`)!;
const here = (folk: FolkId, facts: string[]) => holds(board(RIME.folkHome[folk]).folk!.find((f) => f.id === folk)!.when, facts);

/** A company's whole story: chapters, side quests and roads in some order, each villager talked to in between. */
function play(seed: number, pick: (open: Reply[], roll: (n: number) => number) => Reply, met: Set<string>): string[] {
  const dice = { rng: seed * 7919 };
  const roll = (n: number) => int(dice, n);
  let facts: string[] = [];
  const add = (more: string[] = []) => (facts = [...new Set([...facts, ...more])]);
  const visit = () => {
    // one village at a time: a word carried to the other may wait there a while
    const village = roll(2) ? 'hearthhold' : 'farcamp';
    for (const folk of FOLK.filter((f) => RIME.folkHome[f] === village && here(f, facts))) {
      let node = greeting(talks[folk], facts)!;
      for (let i = 0; i < 30; i++) {
        met.add(`${folk}.${node.id}`);
        const open = replies(node, facts);
        expect(open.length, `${folk}.${node.id} leaves nothing to answer`).toBeGreaterThan(0);
        const r = pick(open, roll);
        add(r.facts);
        if (r.bye) break;
        node = r.to ? nodeOf(talks[folk], r.to)! : greeting(talks[folk], facts)!;
      }
    }
  };
  let won = 0;
  const fights = [...FIGHTS];
  visit();
  while (won < chapters.length || fights.length) {
    if (won < chapters.length && (roll(2) || !fights.length)) add([`won:${chapters[won++].id}`]);
    else if (fights.length) add([`won:${fights.splice(roll(fights.length), 1)[0]}`]);
    if (roll(2)) add([marks[roll(marks.length)]]);
    if (roll(4)) visit();
  }
  add([`winter:${WAYS[roll(WAYS.length)]}`]);
  for (let i = 0; i < 12; i++) visit();
  return facts;
}

describe('the people of the Marches', () => {
  it('say every line to somebody, and no company has both sides of a choice', () => {
    const met = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const facts = play(seed, (open, roll) => open[roll(open.length)], met);
      for (const [, ways] of CHOICES) expect(ways.filter((w) => facts.includes(w)).length, ways.join()).toBeLessThan(2);
      for (const f of facts) if (f.startsWith('paid:')) expect(facts).toContain(f.replace('paid:', 'won:'));
    }
    expect(FOLK.flatMap((f) => talks[f].map((n) => `${f}.${n.id}`)).filter((x) => !met.has(x))).toEqual([]);
  });

  it('have their words for each answer, in both languages', () => {
    for (const folk of FOLK)
      for (const n of talks[folk])
        for (const l of LANGS) {
          expect(t(`talk.${folk}.${n.id}`, undefined, l)).not.toMatch(/^talk\./);
          for (const r of n.replies) expect(replyText(folk, n.id, r.id, l), `${l} ${folk}.${n.id}.${r.id}`).not.toMatch(/^talk\./);
        }
  });

  it('remember each side of a choice, whoever asked for it', () => {
    for (const [asker, ways] of CHOICES)
      for (const way of ways) expect(FOLK.filter((f) => f !== asker && talks[f].some((n) => n.replies.some((r) => r.when?.has?.includes(way)))).length, way).toBeGreaterThan(0);
  });

  it('have heard of every mark the company left on the roads', () => {
    const told = Object.values(talks).flat().flatMap((n) => n.when?.has ?? []);
    expect(marks.filter((m) => !told.includes(m))).toEqual([]);
  });

  it('each have something that one hero alone can say, four heroes in all', () => {
    const own = Object.values(talks).flat().flatMap((n) => n.replies).flatMap((r) => (r.hero ? [r.hero] : []));
    expect([...new Set(own)].sort()).toEqual([...HERO_ORDER].sort());
  });

  it('can be asked for every errand, and somebody has what it wants', () => {
    for (const [id, steps] of Object.entries(errands)) {
      expect(Object.values(talks).flat().some((n) => n.replies.some((r) => r.facts?.includes(`take:${id}`))), id).toBe(true);
      for (const [fact, from] of steps) expect(talks[from].some((n) => n.replies.some((r) => r.facts?.includes(fact))), fact).toBe(true);
    }
  });

  it('tell of each secret place', () => {
    const told = Object.values(talks).flat().flatMap((n) => n.replies.flatMap((r) => r.facts ?? []));
    for (const [id, p] of Object.entries(places)) if (p.secret) expect(told, id).toContain(`know:${id}`);
  });
});

describe('the map', () => {
  it('keeps its places apart and off the edge', () => {
    const all = Object.entries(places);
    for (const [id, { x, y }] of all) {
      expect(Math.min(x, y, RIME.sheet.w - x, RIME.sheet.h - y), id).toBeGreaterThanOrEqual(4);
      for (const [other, p] of all) if (other !== id) expect(Math.hypot(p.x - x, p.y - y), `${id}-${other}`).toBeGreaterThanOrEqual(7);
    }
  });

  it('leads to each chapter once the one before it is won, and to everything in the end', () => {
    /** The places a company can walk to with these facts. */
    const reach = (facts: string[]) => {
      const seen = new Set([RIME.start]);
      const open = (need?: string) => !need || facts.includes(need);
      for (let n = -1; n !== seen.size; ) {
        n = seen.size;
        for (const { a, b, needs } of RIME.tracks) {
          if (!open(needs)) continue;
          for (const [from, to] of [[a, b], [b, a]]) if (seen.has(from) && open(places[to].needs)) seen.add(to);
        }
      }
      return seen;
    };
    chapters.forEach((q, i) => expect(reach(chapters.slice(0, i).map((c) => `won:${c.id}`)), q.id).toContain(q.id));
    const all = [...chapters.map((q) => `won:${q.id}`), ...FIGHTS.map((f) => `won:${f}`), ...Object.keys(places).map((p) => `know:${p}`)];
    expect(Object.keys(places).filter((p) => !reach(all).has(p))).toEqual([]);
  });
});

describe('the echoes', () => {
  const of = (q: QuestDef) => echoes.filter((e) => e.quest === q.id);

  it('make sound boards, whatever the company did', () => {
    for (const q of chapters)
      for (let mix = 0; mix < 1 << of(q).length; mix++) {
        const ids = of(q).filter((_, i) => mix & (1 << i)).map((e) => e.id);
        expect(validateQuest(echoed(q, ids)), `${q.id}: ${ids.join()}`).toEqual([]);
      }
  });

  it('answer either side of each choice, before the choice is too late', () => {
    for (const [, ways] of CHOICES) for (const w of ways) expect(echoes.some((e) => holds(e.when, [w]) && e.when), w).toBe(true);
  });

  it('begin with what the company did, in the words of both languages', () => {
    const because = { en: /^Because you/, fr: /^Parce que vous/ };
    for (const e of echoes) for (const l of LANGS) expect(because[l].test(t(`echo.${e.id}`, undefined, l)), `${l} ${e.id}`).toBe(Boolean(e.when));
  });

  it('light the three fires the child’s list names, and the hidden candle opens the mill’s vault', () => {
    const keep = echoed(chapters.find((q) => q.id === 'winterkeep')!, ['night_fires']);
    const fires = keep.sidequests!.find((s) => s.id === 'night_fires')!.braziers!.map((f) => keep.furniture[Number(f.slice(1))]);
    // the kitchen's, the housecarls', and the one by the small beds
    expect(fires.map((f) => keep.map[f.y][f.x])).toEqual(['C', 'T', 'N']);
    const mill = echoed(chapters.find((q) => q.id === 'stillmill')!, ['mill_tally']);
    const candle = mill.pieces!.find((p) => p.type === 'sconce')!;
    expect(mill.map[candle.y][candle.x]).toBe('S');
    expect(mill.doors[Number(candle.door!.slice(1)) - 1]).toMatchObject({ secret: true, rune: true });
  });

  it('cost the company nothing it did not pay for: only the stag, sold for its antlers, brings more foes', () => {
    const spawned = (q: QuestDef, id: string) => q.triggers!.find((x) => x.id === id)!.spawn.length;
    for (const e of echoes) {
      if (!e.change.trigger) continue;
      const before = spawned(chapters.find((q) => q.id === e.quest)!, e.change.trigger.id);
      if (e.id === 'stag_gone') expect(e.change.trigger.spawn.length).toBeGreaterThan(before);
      else expect(e.change.trigger.spawn.length, e.id).toBeLessThan(before);
    }
  });
});

describe('the ending', () => {
  it('has a line for whatever the company did, and answers all it decided', () => {
    const asked = ending.cards.flatMap((c) => c.tells.flat().flatMap((l) => [...(l.when?.has ?? []), ...(l.when?.not ?? [])]));
    for (const w of [...CHOICES.flatMap(([, ways]) => ways), 'winter:opened', 'winter:kept']) expect(asked, w).toContain(w);
    for (const c of ending.cards) {
      expect(c.tells[0].at(-1)!.when, c.id).toBeUndefined();
      for (const l of LANGS) for (const line of [...c.tells.flat(), ...Object.values(c.heroes ?? {}).flat()]) expect(t(`epilogue.${c.id}.${line.id}`, undefined, l)).not.toMatch(/^epilogue\./);
    }
    const heroes = ending.cards.find((c) => c.heroes)!.heroes!;
    for (const h of HERO_ORDER) expect(heroes[h].at(-1)!.when, h).toBeUndefined();
  });

  it('lets only those speak who are there by then', () => {
    const facts = chapters.map((q) => `won:${q.id}`);
    for (const { voice } of ending.ways) expect(here(voice, facts), voice).toBe(true);
  });
});
