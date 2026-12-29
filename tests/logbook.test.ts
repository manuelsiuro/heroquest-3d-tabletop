// The company's logbook: nothing that can happen goes unwritten, nothing untold is given away, and
// old campaigns have their past in it.
import { describe, expect, it } from 'vitest';
import { PAIR_IDS } from '../src/content/bonds';
import { LEDGER_WAYS } from '../src/content/ending';
import { LAND_RELICS, RELIC_IDS } from '../src/content/finds/legends';
import { TALES as ALL_TALES } from '../src/content/world/log';
import { MEETINGS } from '../src/content/world/meetings';
import { PLACES } from '../src/content/world/places';
import { QUESTS, questById } from '../src/content/quests';
import { newCampaign, type Campaign } from '../src/engine/campaign';
import { settleLedger } from '../src/engine/ending';
import { boardId, build, withWorld, worldOf } from '../src/engine/journey';
import { allRead, logbookOf, noted, unread } from '../src/engine/logbook';
import { folkOf } from '../src/engine/queries';
import { createGame } from '../src/engine/state';
import { PLEDGES as ALL_PLEDGES } from '../src/engine/talk';
import { newWorld, worldAfter } from '../src/engine/vale';
import { mendCampaign } from '../src/game/saveCheck';
import { LANGS, t } from '../src/i18n';
import { KEYS, ok, place } from './helpers';
import { ECHOES } from '../src/content/world/regions/vale/echoes';
import { FOLK_HOME } from '../src/content/world/folk';
import { VALE_FOLK as FOLK_IDS, VALE_MEETINGS as MEETING_IDS, VALE_PLACES as PLACE_IDS } from '../src/content/world/regions/vale/ids';
import { LEADS, TALES as VALE_TALES } from '../src/content/world/regions/vale/log';
import { WORKS } from '../src/content/world/regions/vale/places';
import { ERRANDS, TALKS } from '../src/content/world/regions/vale/talks';

const TALES = ALL_TALES.filter((row) => VALE_TALES.includes(row) || /^(woke|bond):/.test(row[0]));
const PLEDGES = ALL_PLEDGES.filter((p) => p.folk in TALKS);
const FIGHTS = PLACE_IDS.filter((p) => PLACES[p].quest);

/** What somebody says once (their news of the company's own doings): no line is needed for having heard it. */
const saidOnce = (f: string) => FOLK_IDS.some((id) => TALKS[id].some((n) => n.when?.not?.includes(f)));

/** Facts with no line of their own, and why. */
const QUIET: Record<string, string> = {
  'tally:seen': 'a step of the promise of the king’s wages, which says what is left to do',
  'heard:reeve.trouble': 'written as the three people she names',
  'heard:innkeeper.lanterns': 'strikes off the lead of the lanterns',
  'meet:axle': 'told by what was done: road:axle, road:robbed',
  'meet:giant': 'told by what was done: road:giant',
  'meet:family': 'told by what was done: road:family',
  'meet:snare': 'told by what was done: road:wolf',
  'meet:goblins_2': 'the goblin’s first and last visits tell his story',
  'meet:sphinx_2': 'the sphinx’s first and last riddles',
  'meet:satyr_2': 'the piper is told of once',
  'meet:satyr_3': 'the piper is told of once',
  'meet:cyclops_2': 'the tall shepherd is told of once',
  'meet:cyclops_3': 'the tall shepherd is told of once',
};

/** Every fact the game can give a company, and what the logbook makes facts of. */
function allFacts(): string[] {
  const effects = MEETING_IDS.flatMap((id) => [MEETINGS[id].a, MEETINGS[id].b].flatMap((o) => [...o.ok, ...(o.bad ?? [])]));
  return [
    ...new Set([
      ...QUESTS.map((q) => `won:${q.id}`),
      ...FIGHTS.flatMap((p) => [`won:${PLACES[p].quest}`, ...(PLACES[p].again ? [`again:${PLACES[p].quest}`] : [])]),
      ...FOLK_IDS.flatMap((id) => TALKS[id].flatMap((n) => n.replies.flatMap((r) => r.facts ?? []))),
      ...effects.flatMap((e) => (e[0] === 'mark' ? [`road:${e[1]}`] : e[0] === 'place' ? [`know:${e[1]}`] : [])),
      ...PLACE_IDS.flatMap((p) => { const g = PLACES[p].deed?.gives; return g?.[0] === 'fact' ? [g[1]] : []; }),
      ...WORKS.map((w) => `built:${w.id}`),
      ...LEDGER_WAYS.map((w) => `ledger:${w}`),
      ...MEETING_IDS.map((id) => `meet:${id}`),
      ...LAND_RELICS.vale.map((id) => `relic:${id}`),
      ...RELIC_IDS.map((id) => `woke:${id}`),
      ...ECHOES.filter((e) => e.when).map((e) => `echo:${e.id}`),
      ...PAIR_IDS.map((p) => `bond:${p}`),
    ]),
  ];
}

const struck = new Set(LEADS.flatMap((l) => l.done));
const tales = new Set(TALES.map(([f]) => f));
const leadFacts = new Set(LEADS.flatMap((l) => l.heard.flatMap((w) => w.has ?? [])));
const pledged = new Set(PLEDGES.map((p) => p.quest));

const withFacts = (c: Campaign, ...facts: string[]): Campaign => withWorld(c, { ...worldOf(c), facts: [...worldOf(c).facts, ...facts] });

describe('nothing goes unwritten', () => {
  it('every fact has a tale, a promise or a lead, or a reason to have none', () => {
    const missing = allFacts().filter((f) => {
      const [kind, name] = f.split(':');
      if (tales.has(f) || leadFacts.has(f) || QUIET[f] || (f.startsWith('relic:') && struck.has(f))) return false;
      // promises have a list of their own; a blessing is gone with its quest; `late` only times an echo
      if (['take', 'paid', 'know'].includes(kind) && pledged.has(name)) return false;
      return !(kind === 'bless' || kind === 'late' || (kind === 'heard' && saidOnce(f)));
    });
    expect(missing, 'add a row to TALES or LEADS (content/world/log.ts) and its texts, or a reason to QUIET above').toEqual([]);
  });

  it('and nothing is written that cannot happen, nor is quiet for no reason', () => {
    const can = new Set([...allFacts(), ...PLACE_IDS.map((p) => `deed:${p}`)]);
    expect(TALES.map(([f]) => f).filter((f) => !can.has(f))).toEqual([]);
    expect(tales.size).toBe(TALES.length);
    expect(LEADS.flatMap((l) => [...l.heard.flatMap((w) => w.has!), ...l.done]).filter((f) => !can.has(f))).toEqual([]);
    expect(new Set(LEADS.map((l) => l.id)).size).toBe(LEADS.length);
    expect(Object.keys(QUIET).filter((f) => !can.has(f) || tales.has(f))).toEqual([]);
  });

  it('has its words in both languages, one or two sentences each, and none left over', () => {
    const keys = [
      ...TALES.map(([f]) => `tale.${f.replaceAll(':', '.')}`),
      ...LEADS.map((l) => `lead.${l.id}`),
      ...Object.values(ERRANDS).flatMap((steps) => steps!.map(([f]) => `todo.${f.replaceAll(':', '.')}`)),
      ...TALES.map(([, kind]) => `logbook.kind.${kind}`),
    ];
    for (const k of keys)
      for (const l of LANGS) {
        const text = t(k, undefined, l);
        expect(text, `${l} ${k}`).not.toBe(k);
        expect(text.length, `${l} ${k}`).toBeLessThan(230);
      }
    expect(KEYS.filter((k) => /^(tale|lead|todo)\./.test(k) && !keys.includes(k))).toEqual([]);
    for (const { quest } of PLEDGES) expect(t(ERRANDS[quest] ? `errand.${quest}` : `quest.vale.${quest}.title`), quest).not.toMatch(/^(errand|quest)\./);
  });
});

describe('the story so far', () => {
  it('is empty for a new company, which only has the first chapter before it', () => {
    const c = newCampaign();
    const b = logbookOf(c);
    expect([b.tales, b.promises, b.leads]).toEqual([[], [], []]);
    expect(b.story).toMatchObject({ quest: 'ashgate', at: 'ashgate' });
    expect(unread(c)).toBe(0);
  });

  it('tells the last thing first, each with the day it was written', () => {
    let c = noted(withWorld(newCampaign(), newWorld()));
    c = noted(withFacts(c, 'met:reeve'));
    c = noted(withWorld(c, { ...worldOf(c), day: 4 }));
    c = noted({ ...c, completed: ['ashgate'] });
    expect(logbookOf(c).tales.map((x) => [x.id, x.day])).toEqual([['won:ashgate', 4], ['met:reeve', 1]]);
    // nothing new: nothing is written, not even a copy
    expect(noted(c)).toBe(c);
  });

  it('gives an old campaign its past, without days it cannot know', () => {
    const { log: _, ...old } = newCampaign();
    const raw = { ...old, completed: ['ashgate', 'lanterns'], world: { ...newWorld(), day: 9, facts: ['met:keeper', 'won:ashgate', 'book:kept', 'paid:wolves', 'won:wolves', 'take:wolves'], met: ['satyr'], metOn: { satyr: 3 } } };
    const c = mendCampaign(JSON.parse(JSON.stringify(raw)))!;
    const told = logbookOf(c).tales;
    expect(told.map((x) => x.id).sort()).toEqual(['book:kept', 'meet:satyr', 'met:keeper', 'won:ashgate', 'won:lanterns', 'won:wolves']);
    expect(told.filter((x) => x.day).map((x) => [x.id, x.day])).toEqual([['meet:satyr', 3]]);
    expect(logbookOf(c).promises).toMatchObject([{ quest: 'wolves', state: 'settled' }]);
    expect(unread(c)).toBeGreaterThan(0);
    // from there on the days are known
    expect(logbookOf(noted(withFacts(noted(c), 'met:pell'))).tales[0]).toMatchObject({ id: 'met:pell', day: 9 });
  });

  it('remembers foes who came back, and what was built', () => {
    const w = { ...newWorld(), at: 'thornwood' as const, facts: ['won:wolves'] };
    const won = (id: string) => worldAfter(w, { ...createGame(questById(id), newCampaign().party, 1, { facts: w.facts }), phase: 'won' });
    expect(won('vale.wolves@3+').facts).toContain('again:wolves');
    expect(won('vale.wolves@3').facts).not.toContain('again:wolves');
    const rich = withFacts(newCampaign(), 'won:burners');
    rich.party.forEach((h) => (h.gold = 500));
    expect(logbookOf(build(rich)).tales.map((x) => x.id)).toContain('built:palisade');
  });

  it('ends on what became of the ledger', () => {
    const over = noted({ ...newCampaign(), completed: QUESTS.map((q) => q.id) });
    expect(logbookOf(over).story).toBeNull();
    expect(logbookOf(noted(settleLedger(over, 'kept'))).tales[0]).toMatchObject({ id: 'ledger:kept', kind: 'choice' });
  });

  it('marks what was not read, until the logbook is opened', () => {
    const c = noted(withFacts(newCampaign(), 'met:reeve', 'heard:reeve.trouble'));
    // her, and the three she names
    expect(unread(c)).toBe(4);
    expect(logbookOf(c).tales[0].fresh).toBe(true);
    const read = allRead(c);
    expect(unread(read)).toBe(0);
    expect(allRead(read)).toBe(read);
    const more = noted(withFacts(read, 'take:wolves'));
    expect(unread(more)).toBe(1);
    expect(logbookOf(more).promises[0].fresh).toBe(true);
    expect(logbookOf(more).tales[0].fresh).toBe(false);
  });

  it('counts what was said in a village before the company has left it, once', () => {
    const c = newCampaign();
    const live = ['met:reeve', 'heard:reeve.trouble'];
    expect(logbookOf(c, live).leads).toHaveLength(3);
    const read = allRead(c, live);
    expect(unread(read, live)).toBe(0);
    // home on the map, the same facts are no news
    expect(unread(noted(withFacts(read, ...live)))).toBe(0);
    // the walk was given up: what was said there is forgotten with it
    expect(logbookOf(read).tales).toEqual([]);
  });
});

describe('the promises', () => {
  it('say what is left to do, where, and what it brings, then stand apart', () => {
    const of = (...facts: string[]) => logbookOf(withFacts(newCampaign(), ...facts)).promises[0];
    expect(of('take:wolves', 'know:wolves')).toMatchObject({ quest: 'wolves', folk: 'shepherd', state: 'open', at: 'thornwood' });
    expect(of('take:tally')).toMatchObject({ step: 'tally:seen', at: 'lastlight', reward: null });
    expect(of('take:tally', 'tally:seen')).toMatchObject({ step: 'page:read', later: true });
    expect(of('take:sisters')).toMatchObject({ reward: null });
    expect(of('take:barrow', 'won:barrow')).toMatchObject({ state: 'due', reward: { gold: 0, items: ['draught'] } });
    expect(of('take:flour', 'won:flour', 'paid:flour')).toMatchObject({ state: 'settled' });
  });

  it('name the very reward that is given', () => {
    for (const { quest, folk, thanks } of PLEDGES) {
      const facts = [...QUESTS.map((q) => `won:${q.id}`), `take:${quest}`, `won:${quest}`, ...PLEDGES.filter((p) => p.quest !== quest).flatMap((p) => [`won:${p.quest}`, `paid:${p.quest}`])];
      const c = withFacts({ ...newCampaign(), completed: QUESTS.map((q) => q.id) }, ...facts);
      const line = logbookOf(c).promises.find((p) => p.quest === quest)!;
      if (!line.reward) continue;
      const s = createGame(questById(boardId(c, FOLK_HOME[folk])), c.party, 1, { facts: worldOf(c).facts });
      const who = folkOf(s).find((f) => f.id === folk)!;
      place(s, s.heroes[0].id, who.x, who.y + 1, 0);
      const { events } = ok(s, { a: 'talk', hero: s.heroes[0].id, folk, node: thanks.id, reply: thanks.replies[0].id });
      const talk = events.find((e) => e.t === 'talk');
      expect({ gold: talk?.t === 'talk' ? (talk.gold ?? 0) : -1, items: (talk?.t === 'talk' && talk.items) || [] }, quest).toEqual(line.reward);
    }
  });
});

describe('what was heard', () => {
  const leads = (c: Campaign) => logbookOf(c).leads.map((l) => [l.id, l.struck]);

  it('is what somebody told, and is struck off once followed up', () => {
    expect(leads(withFacts(newCampaign(), 'met:reeve'))).toEqual([['shepherd', false], ['burner', false], ['priest', false]]);
    expect(leads(withFacts(newCampaign(), 'met:reeve', 'heard:reeve.trouble', 'take:wolves'))).toEqual([['burner', false], ['priest', false], ['shepherd', true]]);
    // she names nobody to a company that has dealt with the wolves
    expect(leads(withFacts(newCampaign(), 'won:wolves', 'met:reeve'))).toEqual([]);
  });

  it('gives no secret place away: the beacon shows them, but nobody told', () => {
    const c = withFacts(newCampaign(), 'won:pass', 'won:crown');
    expect(worldOf(c).seen).toContain('weir');
    expect(leads(c)).toEqual([]);
    const told = withFacts(c, 'know:weir');
    expect(leads(told)).toEqual([['weir', false]]);
    expect(leads(withWorld(told, { ...worldOf(told), met: ['weir'] }))).toEqual([['weir', true]]);
  });

  it('points only to a place that is on the map', () => {
    const [oilcoat] = logbookOf(withFacts(newCampaign(), 'take:burners')).leads;
    expect(oilcoat.id).toBe('oilcoat');
    expect(oilcoat.at).toBeUndefined();
  });
});

describe('a saved logbook', () => {
  const saved = (log: unknown) => mendCampaign(JSON.parse(JSON.stringify({ ...newCampaign(), log })))!.log;
  it('is mended', () => {
    expect(saved({ lines: [['met:reeve', 2]], read: 1 })).toEqual({ lines: [['met:reeve', 2]], read: 1 });
    expect(saved({ lines: [['met:reeve', 'x'], 7, [3, 4]], read: 40 })).toEqual({ lines: [['met:reeve', 0]], read: 1 });
    expect(saved('gone')).toBeUndefined();
    // a line of another version of the game is passed over
    expect(logbookOf({ ...newCampaign(), log: { lines: [['met:nobody', 1]], read: 0 } }).tales).toEqual([]);
  });
});
