// The Greendeep's own: its roads by the glow, what its people say along the whole story, its choices, and the
// boards those choices make. What every land promises is in tests/regions.test.ts.
import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../../src/content/world/regions/deep/chapters';
import { ECHOES } from '../../src/content/world/regions/deep/echoes';
import { ENDING } from '../../src/content/world/regions/deep/ending';
import { FOLK_HOME } from '../../src/content/world/regions/deep/folk';
import { DEEP_CHAPTERS, DEEP_FOLK, DEEP_SIDES } from '../../src/content/world/regions/deep/ids';
import { MEETINGS } from '../../src/content/world/regions/deep/meetings';
import { PLACES, TRACKS } from '../../src/content/world/regions/deep/places';
import { QUESTS } from '../../src/content/world/regions/deep/quests';
import { ERRANDS, GROVE_WAYS, TALKS } from '../../src/content/world/regions/deep/talks';
import type { Reply, TalkNode } from '../../src/content/world/talks';
import { echoed } from '../../src/engine/echoes';
import { holds } from '../../src/engine/folk';
import { int } from '../../src/engine/rng';
import { greeting, nodeOf, replies, unheard } from '../../src/engine/talk';
import { validateQuest } from '../../src/engine/validate';
import en from '../../src/i18n/regions/deep.en';
import fr from '../../src/i18n/regions/deep.fr';

type Folk = (typeof DEEP_FOLK)[number];
const CHOICES: Array<[asker: Folk, ways: string[]]> = [
  ['herbwife', ['log:pillows', 'log:returned']],
  ['forgetter', ['slip:read', 'slip:burned']],
  ['grafter', ['seed:sown', 'seed:sealed']],
];
const EN: Readonly<Record<string, string>> = en;
const FR: Readonly<Record<string, string>> = fr;

const places = QUESTS.flatMap((q) => q.folk ?? []);
const here = (folk: Folk, facts: readonly string[]) => holds(places.find((f) => f.id === folk)!.when, facts);

/** A company's whole story here: its fights won in some order, and its answers picked by `pick`. */
function play(seed: number, pick: (open: Reply[], node: TalkNode, folk: Folk, dice: { rng: number }) => Reply, heard: (folk: Folk, node: TalkNode, r: Reply) => void = () => {}): string[] {
  const dice = { rng: seed * 7919 };
  let facts: string[] = [];
  const add = (...f: string[]) => (facts = [...new Set([...facts, ...f])]);
  const visit = () => {
    for (const folk of DEEP_FOLK) {
      if (!here(folk, facts) || int(dice, 3) === 0) continue;
      let node = greeting(TALKS[folk], facts)!;
      for (let i = 0; i < 30; i++) {
        const open = replies(node, facts);
        if (!open.length) throw new Error(`${folk}.${node.id} leaves nothing to answer with ${facts}`);
        const r = pick(open, node, folk, dice);
        heard(folk, node, r);
        add(...(r.facts ?? []));
        if (r.bye) break;
        node = r.to ? nodeOf(TALKS[folk], r.to)! : greeting(TALKS[folk], facts)!;
      }
    }
  };
  const road = ['road:sleeper', 'road:tine', 'road:bogged', 'road:porter', 'know:glowpool', 'know:oldnest', 'know:firstseed'];
  let chapter = 0;
  const sides: string[] = [...DEEP_SIDES];
  visit();
  while (chapter < DEEP_CHAPTERS.length || sides.length) {
    const n = int(dice, sides.length + 2);
    if (n < sides.length) add(`won:${sides.splice(n, 1)[0]}`);
    else if (chapter < DEEP_CHAPTERS.length) add(`won:${DEEP_CHAPTERS[chapter++]}`);
    if (int(dice, 4) === 0) add(road[int(dice, road.length)]);
    if (int(dice, 10) < 8) visit();
  }
  for (let i = 0; i < 6; i++) visit();
  add(`grove:${GROVE_WAYS[int(dice, 3)]}`);
  for (let i = 0; i < 12; i++) visit();
  return facts;
}

describe('the glow', () => {
  it('shows short cuts by night only, and the story needs none of them', () => {
    const glow = TRACKS.filter((t) => t.open);
    expect(glow.length).toBeGreaterThanOrEqual(4);
    for (const t of glow) expect(t.open).toEqual([2, 3]);
    const seen = new Set<string>(['rootfast']);
    for (let grown = true; grown; ) {
      grown = false;
      for (const { a, b, open } of TRACKS)
        if (!open && seen.has(a) !== seen.has(b)) {
          seen.add(a).add(b);
          grown = true;
        }
    }
    expect(Object.keys(PLACES).filter((p) => !seen.has(p))).toEqual(['glowpool']);
  });

  it('leads to three places on no map, each of which two may tell of', () => {
    const secret = Object.entries(PLACES).flatMap(([id, p]) => (p.secret ? [id] : []));
    expect(secret).toHaveLength(3);
    for (const id of secret) {
      const folk = DEEP_FOLK.filter((f) => TALKS[f].some((n) => n.replies.some((r) => r.facts?.includes(`know:${id}`))));
      const road = Object.values(MEETINGS).filter((m) => [...m.a.ok, ...m.b.ok].some((e) => e[0] === 'place' && e[1] === id));
      expect([folk.length, road.length], id).toEqual([1, 1]);
      expect(MEETINGS[id as keyof typeof MEETINGS].at).toBe(id);
    }
  });
});

describe('what they say', () => {
  it('can all be heard, whatever a company does first and answers', () => {
    const met = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const facts = play(seed, (open, _, __, dice) => open[int(dice, open.length)], (folk, node) => met.add(`${folk}.${node.id}`));
      for (const [, ways] of CHOICES) expect(ways.filter((w) => facts.includes(w)).length, ways.join()).toBeLessThan(2);
      for (const f of facts) if (f.startsWith('paid:')) expect(facts, f).toContain(f.replace('paid:', 'won:'));
    }
    expect(DEEP_FOLK.flatMap((f) => TALKS[f].map((n) => `${f}.${n.id}`)).filter((x) => !met.has(x))).toEqual([]);
  });

  it('lets a company that says yes keep every promise and make every choice', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const asked = new Set<string>();
      const facts = play(seed, (open, node, folk) => {
        const fresh = open.find((r) => !r.bye && !asked.has(`${folk}.${node.id}.${r.id}.${r.to}`)) ?? open.find((r) => r.bye) ?? open[0];
        asked.add(`${folk}.${node.id}.${fresh.id}.${fresh.to}`);
        return fresh;
      });
      for (const q of [...Object.keys(ERRANDS), ...DEEP_SIDES]) expect(facts, `${seed} ${q}`).toContain(`paid:${q}`);
      for (const [, ways] of CHOICES) expect(ways.some((w) => facts.includes(w)), ways.join()).toBe(true);
    }
  });

  it('runs dry: no mark stands over somebody with nothing new to say', () => {
    for (const folk of DEEP_FOLK)
      for (let n = 0; n <= DEEP_CHAPTERS.length; n++) {
        let facts = [...DEEP_CHAPTERS.slice(0, n), ...DEEP_SIDES].map((q) => `won:${q}`);
        if (!here(folk, facts)) continue;
        for (let i = 0; unheard(TALKS[folk], facts); i++) {
          expect(i, `${folk} after ${n}`).toBeLessThan(40);
          const open = new Set([greeting(TALKS[folk], facts)!]);
          const fresh = [...open].flatMap(() => {
            for (const node of open)
              for (const r of replies(node, facts)) {
                const news = (r.facts ?? []).filter((f) => !facts.includes(f));
                if (news.length) return news;
                const to = r.to && !r.facts && nodeOf(TALKS[folk], r.to);
                if (to) open.add(to);
              }
            return [];
          });
          expect(fresh.length, `${folk} after ${n}`).toBeGreaterThan(0);
          facts = [...facts, ...fresh];
        }
      }
  });

  it('gives each of the four heroes one thing that only they can say', () => {
    const by = DEEP_FOLK.flatMap((f) => TALKS[f].flatMap((n) => n.replies.flatMap((r) => (r.hero ? [`${r.hero} ${r.facts}`] : []))));
    expect([...new Set(by)].sort()).toEqual(['arcanist list:told', 'ranger stump:told', 'runesmith shoe:told', 'sellsword wages:said']);
  });

  it('has both villages lived in: four each, two of them brought there by the story', () => {
    for (const [folk, home] of Object.entries(FOLK_HOME)) expect(QUESTS.find((q) => q.id === `deep.${home}`)!.folk!.some((f) => f.id === folk), folk).toBe(true);
    expect(places.filter((f) => f.when).map((f) => [f.id, f.when!.has])).toEqual([['grafter', ['won:sporehall']], ['rootsinger', ['won:weepingwood']]]);
  });
});

describe('the choices', () => {
  const lines = ENDING.cards.flatMap((c) => c.tells.flat());

  it('are remembered each way by somebody else, by a chapter and by the end', () => {
    for (const [asker, ways] of CHOICES)
      for (const way of ways) {
        const others = DEEP_FOLK.filter((f) => f !== asker && TALKS[f].some((n) => n.replies.some((r) => r.when?.has?.includes(way))));
        expect(others.length, way).toBeGreaterThan(0);
        expect(ECHOES.filter((e) => e.when?.has?.includes(way)).length, way).toBeGreaterThan(0);
        expect(lines.some((l) => l.when?.has?.includes(way)), way).toBe(true);
      }
  });

  it('come to a chapter that is still ahead when they can first be made', () => {
    const late = { slip: 'weepingwood', log: 'weepingwood', seed: 'seedvault' };
    for (const [what, from] of Object.entries(late))
      for (const e of ECHOES.filter((x) => x.when?.has?.[0].startsWith(`${what}:`))) expect(DEEP_CHAPTERS.indexOf(e.quest as (typeof DEEP_CHAPTERS)[number]), e.id).toBeGreaterThan(DEEP_CHAPTERS.indexOf(from as (typeof DEEP_CHAPTERS)[number]));
  });
});

describe('the boards their deeds make', () => {
  it('are sound with any of them felt, and with all that can be felt together', () => {
    for (const q of CHAPTERS) {
      const ids = ECHOES.filter((e) => e.quest === q.id).map((e) => e.id);
      for (let mask = 1; mask < 1 << ids.length; mask++) {
        const some = ids.filter((_, i) => mask & (1 << i));
        expect(validateQuest(echoed(q, some)), `${q.id} ${some}`).toEqual([]);
      }
    }
  });

  it('change something that is there', () => {
    for (const e of ECHOES) {
      const q = CHAPTERS.find((x) => x.id === e.quest)!;
      const { trigger, clear, open, known } = e.change;
      if (trigger) expect(q.triggers!.some((t) => t.id === trigger.id && t.message), e.id).toBe(true);
      else expect(e.signs?.length, e.id).toBeGreaterThan(0);
      for (const [x, y] of clear ?? []) expect(q.terrain!.some((t) => t.x === x && t.y === y), `${e.id} ${x},${y}`).toBe(true);
      for (const d of open ?? []) expect(q.doors[Number(d.slice(1)) - 1].portcullis, e.id).toBe(true);
      for (const d of known ?? []) expect(q.doors[Number(d.slice(1)) - 1].secret, e.id).toBe(true);
    }
  });

  it('say whose doing it was, but for the puzzle, whose line is its clue', () => {
    for (const e of ECHOES) {
      expect(EN[`echo.${e.id}`].startsWith('Because you '), e.id).toBe(Boolean(e.when));
      expect(FR[`echo.${e.id}`].startsWith('Parce que vous '), e.id).toBe(Boolean(e.when));
    }
  });
});

describe('the words', () => {
  it('are as long as their boxes, and the same in both languages', () => {
    expect(Object.keys(FR)).toEqual(Object.keys(EN));
    for (const lang of [EN, FR])
      for (const [k, text] of Object.entries(lang)) {
        if (/^(tale|lead|todo)\./.test(k)) expect(text.length, k).toBeLessThan(230);
        if (k.endsWith('.spoken')) expect(text.length, k).toBeLessThan(260);
        if (k.startsWith('foe.')) expect(text, k).toMatch(/^[^{|\d]{1,95}$/);
      }
    for (const k of Object.keys(EN)) {
      const holes = (s: string) => s.match(/\{\w+\}|\n/g) ?? [];
      expect(holes(FR[k]).sort(), k).toEqual(holes(EN[k]).sort());
    }
  });
});
