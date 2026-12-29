// The end of the campaign: the last choice, the epilogue made from the company's facts, and its words.
import { beforeEach, describe, expect, it } from 'vitest';
import { PAIR_IDS } from '../src/content/bonds';
import { EPILOGUE, FULL_PURSE, LEDGER_VOICE, LEDGER_WAYS, OPENING, type LedgerWay } from '../src/content/ending';
import { QUESTS } from '../src/content/quests';
import { MEETINGS } from '../src/content/world/meetings';
import { PLACES } from '../src/content/world/places';
import { WORLD_QUESTS } from '../src/content/world/quests';
import { newCampaign, type Campaign } from '../src/engine/campaign';
import { endingFacts, epilogue, ledgerOf, ledgerWaits, settleLedger } from '../src/engine/ending';
import { greeting, nodeOf, replies } from '../src/engine/talk';
import { HERO_ORDER } from '../src/engine/types';
import { earnDeed, loadBook } from '../src/game/book';
import { mendCampaign } from '../src/game/saveCheck';
import { LANGS, t } from '../src/i18n';
import { en } from '../src/i18n/en';
import { KEYS, memoryStorage } from './helpers';
import { WORKS } from '../src/content/world/regions/vale/places';
import { TALKS } from '../src/content/world/regions/vale/talks';

/** A campaign with the king down, and these facts of the vale. */
function finished(facts: string[] = []): Campaign {
  const c: Campaign = { ...newCampaign(), completed: QUESTS.map((q) => q.id) };
  return facts.length ? mendCampaign({ ...c, world: { at: 'alderwick', facts } })! : c;
}
const settled = (way: LedgerWay, facts: string[] = []) => settleLedger(finished(facts), way);
const CONDITIONS = EPILOGUE.flatMap((c) => [...c.tells.flat(), ...Object.values(c.heroes ?? {}).flat()]).map((l) => l.when ?? {});
const NAMED = [...new Set(CONDITIONS.flatMap((w) => [...(w.has ?? []), ...(w.not ?? [])]))];

describe('the last choice', () => {
  it('waits once the king has fallen, for campaigns finished long ago too, and is made once', () => {
    expect(ledgerWaits(newCampaign())).toBe(false);
    expect(settleLedger(newCampaign(), 'read')).not.toHaveProperty('world');
    // (never set foot in the vale: no world in the save)
    const c = finished();
    expect(ledgerWaits(c)).toBe(true);
    for (const way of LEDGER_WAYS) {
      const after = settleLedger(c, way);
      expect(ledgerOf(after)).toBe(way);
      expect(ledgerWaits(after)).toBe(false);
      expect(settleLedger(after, 'burned')).toBe(after);
    }
    expect(ledgerOf(c)).toBeNull();
  });

  it('is kept in the save', () => {
    const c = settled('kept', ['met:reeve']);
    expect(mendCampaign(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect(ledgerOf(mendCampaign(JSON.parse(JSON.stringify(settled('read'))))!)).toBe('read');
  });
});

describe('its deed', () => {
  beforeEach(() => void memoryStorage());
  it('is written in the book as it is made, once', () => {
    earnDeed('ledger_read', 7);
    earnDeed('ledger_read', 9);
    expect(loadBook().deeds).toEqual({ ledger_read: 7 });
  });
});

describe('the epilogue', () => {
  /** Every card tells something, of every hero too, and all of it has words. */
  function whole(facts: string[]) {
    const pages = epilogue(facts);
    expect(pages.map((p) => p.card.id)).toEqual(EPILOGUE.map((c) => c.id));
    for (const p of pages) {
      expect(p.lines.length, p.card.id).toBeGreaterThan(0);
      expect(PLACES[p.at], p.card.id).toBeDefined();
      expect(p.heroes.map((h) => h.cls), p.card.id).toEqual(p.card.heroes ? HERO_ORDER : []);
      for (const k of [...p.lines, ...p.heroes.map((h) => h.line)]) expect(k in en, k).toBe(true);
    }
    return pages.flatMap((p) => [...p.lines, ...p.heroes.map((h) => h.line)]);
  }

  it('has 6 to 9 cards, whatever the company did', () => {
    expect(EPILOGUE.length).toBeGreaterThanOrEqual(6);
    expect(EPILOGUE.length).toBeLessThanOrEqual(9);
    const told = new Set<string>();
    // card by card, every combination of the facts it asks for; then all of them at once
    for (const card of EPILOGUE) {
      const own = [...card.tells.flat(), ...Object.values(card.heroes ?? {}).flat()].flatMap((l) => [...(l.when?.has ?? []), ...(l.when?.not ?? [])]);
      const asked = [...new Set(own)].filter((f) => !f.startsWith('ledger:'));
      for (const way of LEDGER_WAYS)
        for (let bits = 0; bits < 2 ** asked.length; bits++) for (const k of whole([`ledger:${way}`, ...asked.filter((_, i) => bits & (1 << i))])) told.add(k);
    }
    for (const way of LEDGER_WAYS) whole([...NAMED.filter((f) => !f.startsWith('ledger:')), `ledger:${way}`]);
    // and no line is left that nobody will ever read
    const lines = KEYS.filter((k) => /^epilogue\.\w+\.\w+$/.test(k));
    expect(lines.filter((k) => !told.has(k))).toEqual([]);
  });

  it('only asks for facts that something in the game gives', () => {
    const talks = Object.values(TALKS).flat().flatMap((n) => n.replies.flatMap((r) => r.facts ?? []));
    const marks = Object.values(MEETINGS).flatMap((m) => [...m.a.ok, ...m.b.ok]).flatMap((e) => (e[0] === 'mark' ? [`road:${e[1]}`] : []));
    const given = new Set([...talks, ...marks, ...WORKS.map((w) => `built:${w.id}`), ...[...WORLD_QUESTS.keys()].map((id) => id.replace('vale.', 'won:')), ...LEDGER_WAYS.map((w) => `ledger:${w}`), 'purse:full', ...PAIR_IDS.map((p) => `bond:${p}`)]);
    expect(NAMED.filter((f) => !given.has(f))).toEqual([]);
  });

  it('pays off what was done, and says what was not', () => {
    const line = (card: string, c: Campaign) => epilogue(endingFacts(c)).find((p) => p.card.id === card)!.lines;
    expect(line('aldith', settled('kept'))).toEqual(['epilogue.aldith.never']);
    expect(line('aldith', settled('burned', ['met:reeve', 'aldith:kind']))).toEqual(['epilogue.aldith.kind_burned']);
    // the page that never was in the fire
    expect(line('aldith', settled('burned', ['met:reeve', 'aldith:kind', 'page:saved']))).toEqual(['epilogue.aldith.kind_kept']);
    expect(line('lastlight', settled('read', ['built:houses', 'built:names']))).toEqual(['epilogue.lastlight.houses', 'epilogue.lastlight.names_read']);
    expect(line('roads', settled('read', ['won:pass', 'won:wolves', 'road:axle', 'road:family']))).toEqual(['open', 'axle', 'family'].map((l) => `epilogue.roads.${l}`));
    const rich = settled('read');
    rich.party[0].gold = FULL_PURSE;
    const kaela = (c: Campaign) => epilogue(endingFacts(c)).at(-1)!.heroes[0].line;
    expect([kaela(settled('read')), kaela(rich)]).toEqual(['epilogue.heroes.kaela', 'epilogue.heroes.kaela_rich']);
    // two who had their last talk by the fire
    expect(kaela({ ...rich, bonds: { points: {}, told: { 'sellsword.ranger.3': ['1'] } } })).toBe('epilogue.heroes.kaela_linnet');
  });

  it('is short enough for a small screen, in both languages', () => {
    for (const k of Object.keys(en).filter((x) => x.startsWith('epilogue.'))) for (const l of LANGS) expect(t(k, undefined, l).length, `${l} ${k}`).toBeLessThan(400);
  });
});

describe('the words around it', () => {
  it('are there for each way, page and title', () => {
    const keys = [
      ...LEDGER_WAYS.flatMap((w) => [`ending.way.${w}`, `ending.way.${w}.say`, `ending.way.${w}.price`, `folk.${LEDGER_VOICE[w]}.name`]),
      ...OPENING.flatMap((p) => [`opening.${p}`, `opening.${p}.text`]),
      ...EPILOGUE.map((c) => `epilogue.${c.id}`),
    ];
    expect(keys.filter((k) => !(k in en))).toEqual([]);
  });

  it('five of the vale have their say about the ledger, and what it still answers changes', () => {
    for (const way of LEDGER_WAYS) {
      const facts = [...endingFacts(settled(way)), ...['reeve', 'priest', 'innkeeper', 'keeper', 'archivist'].flatMap((f) => [`met:${f}`, `heard:${f}.end`])];
      for (const f of ['reeve', 'priest', 'innkeeper', 'keeper', 'archivist'] as const) {
        expect(greeting(TALKS[f], facts)?.id, `${f} ${way}`).toBe(`word.${way}`);
        expect(greeting(TALKS[f], [...facts, `heard:${f}.word.${way}`])?.id).not.toBe(`word.${way}`);
      }
      const asked = replies(nodeOf(TALKS.archivist, 'end')!, facts).filter((r) => r.id === 'ledger');
      expect(asked.map((r) => r.to)).toEqual([`ledger.${way}`]);
    }
  });

  it('the page about Ralf Crane can still be read after a fire', () => {
    const facts = [...endingFacts(settled('burned')), 'met:archivist', 'take:tally', 'tally:seen', 'heard:archivist.word.burned'];
    const node = greeting(TALKS.archivist, facts)!;
    expect(node.id).toBe('page.saved');
    expect(node.replies[0].facts).toContain('page:read');
  });
});
