// The people of Alderwick and Lastlight along the whole story: who stands where, what they say as the
// chapters are won, what they are owed, and what becomes of the company's choices.
import { describe, expect, it } from 'vitest';
import { LEDGER_WAYS } from '../src/content/ending';
import { FOLK_HOME, folkFigure, type FolkId } from '../src/content/world/folk';
import { MEETINGS } from '../src/content/world/meetings';
import { PLACES } from '../src/content/world/places';
import { WORLD_QUESTS } from '../src/content/world/quests';
import { type Reply, type TalkNode } from '../src/content/world/talks';
import { questById, QUESTS } from '../src/content/quests';
import { boardOf } from '../src/engine/board';
import { newCampaign } from '../src/engine/campaign';
import { folkHere } from '../src/engine/folk';
import { worldOf } from '../src/engine/journey';
import { boardOfState, folkOf } from '../src/engine/queries';
import { int, next as roll } from '../src/engine/rng';
import { createGame, freshParty } from '../src/engine/state';
import { folkNear, greeting, nodeOf, promises, replies, unheard } from '../src/engine/talk';
import { validateQuest } from '../src/engine/validate';
import { LANGS, messageKey, phaseKey, t } from '../src/i18n';
import { gameFigures } from '../src/render/models';
import { replyText } from '../src/ui/contentText';
import { aftermath, masterLine } from '../src/ui/text';
import { KEYS, ok, place } from './helpers';
import { VALE_FOLK as FOLK_IDS, VALE_MEETINGS as MEETING_IDS, VALE_PLACES as PLACE_IDS } from '../src/content/world/regions/vale/ids';
import { TALKS } from '../src/content/world/talks';
import { ERRANDS } from '../src/content/world/regions/vale/talks';

const LASTLIGHT = 'vale.lastlight@1';
const FIGHTS = PLACE_IDS.filter((p) => PLACES[p].quest);
const won = (n: number) => QUESTS.slice(0, n).map((q) => `won:${q.id}`);
const home = (id: FolkId) => questById(`vale.${FOLK_HOME[id]}@1`);
/** The choices whose outcome somebody else remembers: who asked, and the facts they leave. */
const CHOICES: Array<[FolkId, string[]]> = [
  ['priest', ['stone:given', 'stone:sold']],
  ['wendle', ['wendle:told', 'wendle:spared']],
  ['pell', ['book:burned', 'book:kept']],
  ['reeve', ['aldith:truth', 'aldith:kind']],
];

const HEARSAY = MEETING_IDS.flatMap((id) => [MEETINGS[id].a, MEETINGS[id].b]).flatMap((o) => o.ok.flatMap((e) => (e[0] === 'mark' ? [`road:${e[1]}`] : e[0] === 'place' ? [`know:${e[1]}`] : [])));

/** A company's whole story, its fights won in some order and its answers picked by `pick`. */
function play(pick: (open: Reply[], node: TalkNode, folk: FolkId) => Reply, dice: { rng: number }, heard: (folk: FolkId, node: TalkNode, r: Reply, facts: string[]) => void): string[] {
  let facts = worldOf(newCampaign()).facts;
  let chapters = 0;
  const road = { rng: dice.rng + 1 };
  const talk = (folk: FolkId) => {
    let node = greeting(TALKS[folk], facts)!;
    for (let i = 0; i < 30; i++) {
      const open = replies(node, facts);
      if (!open.length) throw new Error(`${folk}.${node.id} leaves nothing to answer with ${facts}`);
      const r = pick(open, node, folk);
      heard(folk, node, r, facts);
      facts = [...new Set([...facts, ...(r.facts ?? [])])];
      if (r.bye) return;
      node = r.to ? nodeOf(TALKS[folk], r.to)! : greeting(TALKS[folk], facts)!;
    }
  };
  const visit = () => {
    // one village at a time: a word carried to the other may wait there a while
    const village = int(dice, 2) ? 'alderwick' : 'lastlight';
    for (const folk of FOLK_IDS) if (FOLK_HOME[folk] === village && folkHere(home(folk), facts).some((f) => f.id === folk)) talk(folk);
    facts = facts.filter((f) => !f.startsWith('bless:'));
  };
  visit();
  for (;;) {
    const fights = FIGHTS.filter((p) => !facts.includes(`won:${PLACES[p].quest}`) && (!PLACES[p].needs || facts.includes(PLACES[p].needs!)));
    const next = int(dice, fights.length + 1);
    if (next < fights.length) facts = [...facts, `won:${PLACES[fights[next]].quest}`];
    else if (chapters < QUESTS.length) facts = [...facts, `won:${QUESTS[chapters++].id}`];
    else if (!fights.length) break;
    // the last choice, some time after the king's fall
    if (chapters === QUESTS.length && !facts.some((f) => f.startsWith('ledger:')) && roll(road) < 0.5) facts = [...facts, `ledger:${LEDGER_WAYS[int(road, LEDGER_WAYS.length)]}`];
    // whom the company met on the roads meanwhile, and what they told
    if (roll(road) < 0.5) facts = [...new Set([...facts, HEARSAY[int(road, HEARSAY.length)]])];
    if (roll(dice) < 0.7) visit();
  }
  for (let i = 0; i < 12; i++) visit();
  return facts;
}

describe('what a victory leads to', () => {
  it('is told after every chapter and every first win in the vale, in both languages', () => {
    const tales = [...QUESTS.map((q) => q.id), ...FIGHTS.map((p) => `vale.${PLACES[p].quest}@2`)].map(aftermath);
    expect(tales).not.toContain(null);
    expect(new Set(tales).size).toBe(tales.length);
    expect(KEYS.filter((k) => k.endsWith('.spoken') && !tales.includes(k))).toEqual([]);
    for (const k of tales) for (const l of LANGS) expect(t(k!, undefined, l).length, `${l} ${k}`).toBeLessThan(260);
  });
  it('is not told again on a return visit, nor for an ambush or a floor of the Deep Vaults', () => {
    for (const id of ['vale.wolves@4+', 'wild.forest@2.77', 'delve-long-3-0-7']) expect(aftermath(id), id).toBeNull();
  });
  it('a master who speaks has a boss to say it, in a line short enough for a bubble', () => {
    const quests = [...QUESTS, ...FIGHTS.map((p) => questById(`vale.${PLACES[p].quest}@2`))];
    const spoken = quests.filter((q) => masterLine(q.id));
    expect(spoken).toHaveLength(KEYS.filter((k) => /^foe\..*\.line$/.test(k)).length);
    for (const q of spoken) {
      expect(q.monsters.filter((m) => m.boss), q.id).toHaveLength(1);
      for (const l of LANGS) expect(t(masterLine(q.id)!, undefined, l), `${l} ${q.id}`).toMatch(/^[^{|\d]{1,95}$/);
    }
    expect(masterLine('vale.pass@4+')).toBeNull();
  });
  it('a quest may tell a message in its own words, and bosses with words of their own use them', () => {
    expect(messageKey('msg.hounds', 'throne')).toBe('msg.hounds.throne');
    expect(messageKey('msg.hounds', 'cartographer')).toBe('msg.hounds');
    // a quest's own words are for a message that quest sends
    const sent = QUESTS.flatMap((q) => (q.triggers ?? []).map((tr) => messageKey(tr.message!, q.id)));
    const own = KEYS.filter((x) => x.startsWith('msg.') && QUESTS.some((q) => x.endsWith(`.${q.id}`)));
    expect(own).toHaveLength(4);
    for (const k of own) expect(sent).toContain(k);
    expect(phaseKey('boss.king', 'misc.bossPhase')).toBe('boss.king.phase');
    expect(phaseKey(undefined, 'misc.bossPhase')).toBe('misc.bossPhase');
  });
});

describe('the words', () => {
  it('are there for every line and answer, in both languages, and nobody’s are left over', () => {
    const used = new Set<string>();
    for (const folk of FOLK_IDS)
      for (const n of TALKS[folk]) {
        const line = `talk.${folk}.${n.id}`;
        used.add(line);
        expect(n.replies.length, line).toBeGreaterThan(0);
        for (const l of LANGS) expect(t(line, undefined, l), `${l} ${line}`).not.toBe(line);
        for (const r of n.replies) {
          for (const key of [`${line}.${r.id}`, `talk.any.${r.id}`]) used.add(key);
          for (const l of LANGS) expect(replyText(folk, n.id, r.id, l), `${l} ${line}.${r.id}`).not.toMatch(/^talk\./);
          if (r.to) expect(nodeOf(TALKS[folk], r.to), `${line}.${r.id}`).toBeTruthy();
        }
      }
    const spare = KEYS.filter((k) => /^talk\.\w+\./.test(k) && !used.has(k));
    expect(spare).toEqual([]);
    for (const id of FOLK_IDS) for (const part of ['name', 'title']) for (const l of LANGS) expect(t(`folk.${id}.${part}`, undefined, l)).not.toBe(`folk.${id}.${part}`);
    for (const id of Object.keys(ERRANDS)) for (const l of LANGS) expect(t(`errand.${id}`, undefined, l)).not.toBe(`errand.${id}`);
  });

  it('can all be reached, whatever a company does first and answers, and always leave a way out', () => {
    const met = new Set<string>();
    for (let seed = 1; seed <= 400; seed++) {
      const dice = { rng: seed * 7919 };
      const facts = play((open) => open[int(dice, open.length)], dice, (folk, node, r) => {
        met.add(`${folk}.${node.id}`);
        met.add(`${folk}.${node.id}>${r.id}>${r.to ?? ''}`);
      });
      for (const [, ways] of CHOICES) expect(ways.filter((w) => facts.includes(w)).length, ways.join()).toBeLessThan(2);
      for (const f of facts) if (f.startsWith('paid:')) expect(facts, f).toContain(f.replace('paid:', 'won:'));
    }
    const all = FOLK_IDS.flatMap((f) => TALKS[f].flatMap((n) => [`${f}.${n.id}`, ...n.replies.map((r) => `${f}.${n.id}>${r.id}>${r.to ?? ''}`)]));
    // an answer that a line offers only in a state it is never said in is not a fault: the lines share their questions
    const lines = all.filter((x) => !x.includes('>'));
    expect(lines.filter((x) => !met.has(x))).toEqual([]);
    const ways = new Set([...met].filter((x) => x.includes('>')).map((x) => `${x.split('.')[0]}>${x.split('>').slice(1).join('>')}`));
    expect(all.filter((x) => x.includes('>') && !ways.has(`${x.split('.')[0]}>${x.split('>').slice(1).join('>')}`))).toEqual([]);
    for (const folk of FOLK_IDS)
      for (const n of TALKS[folk]) expect(n.replies.some((r) => r.bye || !r.to || r.facts), `${folk}.${n.id}`).toBe(true);
  });

  it('follow the story: everybody has something new to say at least three times, and an end', () => {
    for (const folk of FOLK_IDS) {
      const said = new Set<string>();
      let facts = [`met:${folk}`, 'wendle:told', 'book:kept'];
      for (let n = 0; n <= QUESTS.length; n++) {
        facts = [...new Set([...facts, ...won(n)])];
        if (!folkHere(home(folk), facts).some((f) => f.id === folk)) continue;
        for (let node = greeting(TALKS[folk], facts)!; !said.has(node.id); node = greeting(TALKS[folk], facts)!) {
          said.add(node.id);
          facts = [...facts, ...(node.replies.length === 1 ? (node.replies[0].facts ?? []) : [])];
        }
      }
      // the last scholar only comes up when two chapters are left
      expect(said.size, `${folk}: ${[...said]}`).toBeGreaterThanOrEqual(folk === 'archivist' ? 2 : 3);
      expect([...said].some((id) => id.startsWith('end')), folk).toBe(true);
    }
  });
});

describe('the promises', () => {
  it('are all kept by a company that says yes and does what it said', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const dice = { rng: seed };
      const asked = new Set<string>();
      const facts = play(
        (open, node, folk) => {
          const fresh = open.find((r) => !r.bye && r.id !== 'think' && !asked.has(`${folk}.${node.id}.${r.id}.${r.to}`)) ?? open.find((r) => r.bye) ?? open[0];
          asked.add(`${folk}.${node.id}.${fresh.id}.${fresh.to}`);
          return fresh;
        },
        dice,
        (_, __, ___, now) => {
          for (const p of promises(now)) expect(PLACES[p.to].village || PLACES[p.to].quest === p.quest, p.quest).toBeTruthy();
        }
      );
      expect(promises(facts)).toEqual([]);
      for (const id of Object.keys(ERRANDS)) expect(facts, id).toContain(`paid:${id}`);
      for (const [, ways] of CHOICES) expect(ways.some((w) => facts.includes(w)), ways.join()).toBe(true);
    }
  });

  it('say where to go next', () => {
    const next = (...facts: string[]) => promises(facts).map((p) => [p.quest, p.to, p.due]);
    expect(next('take:wolves')).toEqual([['wolves', 'thornwood', false]]);
    expect(next('take:flour')).toEqual([['flour', 'alderwick', false]]);
    expect(next('take:flour', 'won:flour')).toEqual([['flour', 'lastlight', true]]);
    expect(next('take:tally')).toEqual([['tally', 'lastlight', false]]);
    expect(next('take:tally', 'tally:seen', 'page:read', 'won:tally')).toEqual([['tally', 'alderwick', true]]);
  });

  it('name real steps: each is a fact that the one who has it gives', () => {
    for (const [id, steps] of Object.entries(ERRANDS)) {
      expect(steps!.at(-1)![0]).toBe(`won:${id}`);
      for (const [fact, from] of steps!) expect(TALKS[from].some((n) => n.replies.some((r) => r.facts?.includes(fact))), fact).toBe(true);
    }
  });
});

describe('the choices', () => {
  it('are remembered, each way, by somebody other than the one who asked', () => {
    for (const [asker, ways] of CHOICES)
      for (const way of ways) {
        const others = FOLK_IDS.filter((f) => f !== asker && TALKS[f].some((n) => n.when?.has?.includes(way) || n.replies.some((r) => r.when?.has?.includes(way))));
        expect(others.length, way).toBeGreaterThan(0);
      }
  });
});

describe('who stands at Lastlight', () => {
  const game = (n: number) => createGame(questById(LASTLIGHT), freshParty(), 1, { facts: won(n) });
  const here = (n: number) => folkOf(game(n)).map((f) => f.id);

  it('grows as the chapters are won', () => {
    expect([0, 1, 2, 3, 4, 7, 8].map((n) => here(n).length)).toEqual([1, 1, 2, 3, 4, 4, 5]);
    expect(here(2)).toEqual(['keeper', 'pell']);
  });

  it('leaves the tile of whoever is not there free, and only theirs', () => {
    const wendle = questById(LASTLIGHT).folk!.find((f) => f.id === 'wendle')!;
    const [before, after] = [game(2), game(3)];
    const solid = (s: typeof before) => boardOfState(s).solid[wendle.y * boardOfState(s).w + wendle.x];
    expect([solid(before), solid(after)]).toEqual([0, 1]);
    // the whole quest's board, as the checks walk it, has everybody on it
    expect(boardOf(questById(LASTLIGHT)).solid).toEqual(boardOfState(game(10)).solid);
    for (const s of [before, after]) place(s, 'ranger', wendle.x, wendle.y + 1);
    const near = (s: typeof before) => folkNear(s, boardOfState(s), s.heroes.find((h) => h.id === 'ranger')!).map((f) => f.id);
    expect([near(before), near(after)]).toEqual([[], ['wendle']]);
  });

  it('loads the figures of those present, two of them worn before', () => {
    expect(gameFigures(game(0))).toContain('keeper');
    expect(gameFigures(game(0))).not.toContain('companion');
    for (const f of here(10)) expect(gameFigures(game(10))).toContain(folkFigure(f));
  });

  it('is only ever changed by a quest won, never by a word', () => {
    const q = WORLD_QUESTS.get('vale.lastlight')!;
    const folk = [{ ...q.folk![0], when: { has: ['met:keeper'] } }];
    expect(validateQuest({ ...q, folk })).toEqual(['villager keeper waits for met:keeper, which no quest gives']);
    expect(validateQuest({ ...q, folk: [{ ...folk[0], when: { not: ['won:throne'] } }] })).toEqual([]);
  });

  it('hears a choice out in the game itself, once', () => {
    let s = createGame(questById(LASTLIGHT), freshParty(), 1, { facts: won(3) });
    const wendle = folkOf(s).find((f) => f.id === 'wendle')!;
    place(s, s.heroes[0].id, wendle.x, wendle.y + 1, 0);
    const say = { a: 'talk', hero: s.heroes[0].id, folk: 'wendle', node: 'hello', reply: 'tell' } as const;
    s = ok(s, say).state;
    expect(s.facts).toContain('wendle:told');
    expect(greeting(TALKS.wendle, s.facts!)?.id).toBe('idle');
  });
});

describe('the mark over a villager', () => {
  // (each stage of the story, with and without the vale's own fights)
  const vale = FIGHTS.map((p) => `won:${PLACES[p].quest}`);
  const stages = Array.from({ length: QUESTS.length + 1 }, (_, n) => [won(n), [...won(n), ...vale]]).flat();

  it('stands for thanks, work or news, and goes once they have been heard', () => {
    const kinds = new Set<string>();
    for (const folk of FOLK_IDS)
      for (const at of stages) {
        let facts = [...worldOf(newCampaign()).facts, ...at];
        for (let i = 0; ; i++) {
          const kind = unheard(TALKS[folk], facts);
          if (!kind) break;
          kinds.add(kind);
          expect(i, `${folk} never runs dry after ${at.length}`).toBeLessThan(40);
          // some answer they give now (to their first words or to a question) brings something new
          const open = new Set([greeting(TALKS[folk], facts)!]);
          let fresh: string[] = [];
          for (const n of open)
            for (const r of replies(n, facts)) {
              if (!fresh.length) fresh = (r.facts ?? []).filter((f) => !facts.includes(f));
              const to = r.to && !r.facts && nodeOf(TALKS[folk], r.to);
              if (to) open.add(to);
            }
          expect(fresh.length, `${folk}: ${kind} with nothing to hear after ${at.length}`).toBeGreaterThan(0);
          facts = [...facts, ...fresh];
        }
      }
    expect([...kinds].sort()).toEqual(['news', 'reward', 'work']);
  });

  it('tells a reward before the rest, and nothing from someone with no words', () => {
    expect(unheard(TALKS.reeve, ['met:reeve', 'won:wolves', 'heard:reeve.gate', 'won:pass', 'take:pass'])).toBe('reward');
    // what one hero alone has to say is unheard while they are there to say it
    const heard = ['met:keeper', 'won:ashgate', 'won:flour', 'paid:flour', 'heard:keeper.ahead.lanterns'];
    expect(unheard(TALKS.keeper, heard)).toBe('news');
    expect(unheard(TALKS.keeper, heard, ['sellsword', 'ranger'])).toBeNull();
    expect(unheard(TALKS.keeper, [...heard, 'gate:told'])).toBeNull();
    expect(unheard([], [])).toBeNull();
  });
});
