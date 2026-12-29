// The Wrack Coast's own: its tide, what its people have to say as the story goes, its choices either way, and
// that nobody tells the company more than it has seen. What every land promises is in ../regions.test.ts.
import { describe, expect, it } from 'vitest';
import type { PlaceId } from '../../src/content/world/places';
import { COAST } from '../../src/content/world/regions/coast';
import { COAST_FOLK } from '../../src/content/world/regions/coast/ids';
import { TALKS } from '../../src/content/world/regions/coast/talks';
import type { Reply } from '../../src/content/world/talks';
import { questById } from '../../src/content/quests';
import { echoed } from '../../src/engine/echoes';
import { folkHere, holds } from '../../src/engine/folk';
import { int } from '../../src/engine/rng';
import { greeting, nodeOf, promises, replies } from '../../src/engine/talk';
import { validateQuest } from '../../src/engine/validate';
import { newWorld, tripOf, wayTo } from '../../src/engine/vale';
import { LANGS, t } from '../../src/i18n';
import en from '../../src/i18n/regions/coast.en';

type Folk = (typeof COAST_FOLK)[number];
const CHAPTERS = COAST.chapters.map((q) => `won:${q.id}`);
const FIGHTS = COAST.quests.filter((q) => !q.peaceful).map((q) => `won:${q.id.split('.')[1]}`);
const WAYS = COAST.ending.ways.map((w) => `bell:${w.id}`);
/** Each choice along the way, and who asks for it. */
const CHOICES: Array<[Folk[], string[]]> = [
  [['harbourmaster'], ['key:asked', 'key:returned']],
  [['wrecker'], ['strake:named', 'strake:covered']],
  [['chandler', 'bellringer'], ['daybook:sold', 'daybook:read']],
  [['netwife'], ['tapes:sewn', 'tapes:burned']],
];
const there = (folk: Folk, facts: string[]) => folkHere(questById(`coast.${COAST.folkHome[folk]}@1`), facts).some((f) => f.id === folk);

/** Talks with somebody until the talk is over; `pick` answers. */
function talk(folk: Folk, facts: string[], pick: (open: Reply[], node: string) => Reply, heard: (key: string, facts: string[]) => void): string[] {
  let node = greeting(TALKS[folk], facts)!;
  for (let i = 0; i < 30; i++) {
    heard(`${folk}.${node.id}`, facts);
    const open = replies(node, facts);
    expect(open.length, `${folk}.${node.id} with ${facts}`).toBeGreaterThan(0);
    const r = pick(open, node.id);
    facts = [...new Set([...facts, ...(r.facts ?? [])])];
    if (r.bye) break;
    node = r.to ? nodeOf(TALKS[folk], r.to)! : greeting(TALKS[folk], facts)!;
  }
  return facts;
}

/** A company's whole story: its chapters in order, its side quests and the roads in between, everybody talked with now and then. */
function play(seed: number, heard: (key: string, facts: string[]) => void): string[] {
  const dice = { rng: seed * 7919 };
  const roads = Object.values(COAST.meetings).flatMap((m) => [m.a, m.b]).flatMap((o) => o.ok.flatMap((e) => (e[0] === 'mark' ? [`road:${e[1]}`] : [])));
  let facts: string[] = [];
  const visit = () => {
    for (const folk of COAST_FOLK) if (int(dice, 3) && there(folk, facts)) facts = talk(folk, facts, (open) => open[int(dice, open.length)], heard);
  };
  for (let i = 0; i < 3; i++) visit();
  for (const won of [...CHAPTERS, WAYS[seed % 3]]) {
    facts = [...new Set([...facts, won, ...[...FIGHTS, ...roads, 'lit:lampfall'].filter(() => int(dice, 6) === 0)])];
    visit();
    visit();
  }
  for (let i = 0; i < 25; i++) visit();
  return facts;
}

describe('the tide', () => {
  it('bares the causeways at morning and at dusk, and a boat goes to every one of its islands that a village or a chapter needs', () => {
    for (const x of COAST.tracks) if (x.open) expect(x.open).toEqual([0, 2]);
    // by boat to Gullrest at any hour, and a wait for whoever walks to the chapel at noon
    const w = { ...newWorld('coast'), watch: 1, facts: CHAPTERS };
    expect(tripOf(w, wayTo(w, 'gullrest' as PlaceId)!).wait).toBe(0);
    const near = { ...w, at: 'ferrystage' as PlaceId };
    expect(tripOf(near, ['saltchapel' as PlaceId]).wait).toBe(1);
  });
});

describe('the people', () => {
  it('can be heard out to the last line, whatever is done first and answered', () => {
    const met = new Set<string>();
    for (let seed = 1; seed <= 240; seed++) {
      const facts = play(seed, (key) => met.add(key));
      for (const [, ways] of CHOICES) expect(ways.filter((w) => facts.includes(w)).length, ways.join()).toBeLessThan(2);
      for (const f of facts) if (f.startsWith('paid:')) expect(facts, f).toContain(f.replace('paid:', 'won:'));
    }
    expect(COAST_FOLK.flatMap((f) => TALKS[f].map((n) => `${f}.${n.id}`)).filter((x) => !met.has(x))).toEqual([]);
  });

  it('have something new to say at least three times, and an end', () => {
    for (const folk of COAST_FOLK) {
      const said = new Set<string>();
      let facts = [`met:${folk}`];
      for (const won of ['', ...CHAPTERS]) {
        facts = [...facts, won];
        if (there(folk, facts)) facts = talk(folk, facts, (open) => open.find((r) => r.id === 'on') ?? open.at(-1)!, (key) => said.add(key));
      }
      expect(said.size, [...said].join()).toBeGreaterThanOrEqual(3);
      expect([...said], folk).toContain(`${folk}.end`);
    }
  });

  it('keep every promise to a company that does what it said', () => {
    let facts = [...CHAPTERS, ...FIGHTS];
    const asked = new Set<string>();
    for (let i = 0; i < 12; i++)
      for (const folk of COAST_FOLK)
        facts = talk(folk, facts, (open, node) => {
          const r = open.find((x) => !x.bye && !asked.has(`${folk}.${node}.${x.id}.${x.to}`)) ?? open.find((x) => x.bye) ?? open[0];
          asked.add(`${folk}.${node}.${r.id}.${r.to}`);
          return r;
        }, () => {});
    expect(promises(facts)).toEqual([]);
    for (const id of Object.keys(COAST.errands)) expect(facts).toContain(`paid:${id}`);
    for (const [, ways] of CHOICES) expect(ways.some((w) => facts.includes(w)), ways.join()).toBe(true);
    for (const told of ['lens:told', 'bronze:told', 'headland:told', 'tracks:told']) expect(facts).toContain(told);
  });

  it('do not say who put the lights out, or who held the lamp, before the company could know', () => {
    /** Words of the truth, in what is said and answered, and the chapter that shows it. */
    const truth: Array<[RegExp, string]> = [
      [/went round with a key|cover a number/, 'won:kelpdeep'],
      [/the day before each wreck|page nineteen/, 'won:brinehall'],
      [/\b(forty-one|Minnow Fairlead)\b/, 'won:hulk'],
      [/I held the lamp/, 'bell:told'],
    ];
    const lines = Object.entries(en).filter(([k]) => k.startsWith('talk.'));
    for (let seed = 1; seed <= 60; seed++)
      play(seed, (key, facts) => {
        const said = lines.filter(([k]) => k === `talk.${key}` || k.startsWith(`talk.${key}.`)).map(([, v]) => v).join(' ');
        for (const [words, since] of truth) if (words.test(said)) expect(facts, `${key}: ${words}`).toContain(since);
      });
  });
});

describe('the choices', () => {
  it('are felt either way in a chapter to come, and remembered by somebody who did not ask', () => {
    for (const [askers, ways] of CHOICES)
      for (const way of ways) {
        const echo = COAST.echoes.find((e) => holds(e.when, [way]) && e.when);
        expect(echo, way).toBeDefined();
        const others = COAST_FOLK.filter((f) => (askers.length > 1 || !askers.includes(f)) && TALKS[f].some((n) => n.when?.has?.includes(way) || n.replies.some((r) => r.when?.has?.includes(way))));
        expect(others.length, way).toBeGreaterThan(0);
        expect(COAST.ending.cards.some((c) => [...c.tells.flat(), ...Object.values(c.heroes ?? {}).flat()].some((l) => l.when?.has?.includes(way))), way).toBe(true);
      }
  });

  it('leave every board sound, in any mix', () => {
    for (const q of COAST.chapters) {
      const own = COAST.echoes.filter((e) => e.quest === q.id);
      for (let mix = 0; mix < 1 << own.length; mix++) {
        const ids = own.filter((_, i) => mix & (1 << i)).map((e) => e.id);
        expect(validateQuest(echoed(q, ids)), `${q.id}: ${ids.join()}`).toEqual([]);
      }
    }
  });

  it('are told as "Because you", and the puzzle as a clue', () => {
    const because = { en: /Because (you|Dorcas|their ships|three hundred)/, fr: /[Pp]arce que (vous|Dorcas|leurs navires|trois cent)/ };
    for (const l of LANGS) for (const e of COAST.echoes) expect(because[l].test(t(`echo.${e.id}`, undefined, l)), `${l} ${e.id}`).toBe(e.when !== undefined);
  });
});

describe('the words', () => {
  it('fit where they are read', () => {
    const LONGEST: Array<[RegExp, number]> = [[/^(tale|lead|todo)\./, 230], [/^epilogue\./, 400], [/\.spoken$/, 260], [/^foe\..*\.line$/, 95]];
    for (const k of Object.keys(en)) for (const [of, most] of LONGEST) if (of.test(k)) for (const l of LANGS) expect(t(k, undefined, l).length, `${l} ${k}`).toBeLessThanOrEqual(most);
  });

  it('count the same dead: the names in the bag are as many as the lines in the book', () => {
    for (const [l, n] of [['en', 'hree hundred and twelve'], ['fr', 'rois cent douze']] as const)
      for (const k of ['talk.netwife.bag', 'talk.bellringer.book', 'ending.bell.told.say', 'echo.sail_names']) expect(t(k, undefined, l), `${l} ${k}`).toContain(n);
  });
});
