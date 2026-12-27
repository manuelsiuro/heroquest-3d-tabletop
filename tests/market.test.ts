// The camp's market and finds between quests, a trader on a quest's map, and what the chronicle
// says of finds: the pure helpers the screens are built on.
import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/content/quests';
import { type Campaign, campDepth, campGive, campShed, campWear, findsGained, newCampaign } from '../src/engine/campaign';
import { wornChange } from '../src/engine/finds/compare';
import { campBuy, campSellValuables, campStock, sellable, sellGoods, valuablesWorth } from '../src/engine/market';
import type { GameState } from '../src/engine/types';
import { linesFor } from '../src/ui/chronicle';
import { pickOutcome } from '../src/ui/screens/game/pick';
import { hero, ok, revive, sandbox, tile } from './helpers';

const rich = (): Campaign => {
  // (the stalls are drawn from the day a campaign began: always the same one here)
  const c = { ...newCampaign(), started: 1 };
  c.party[0].finds.spare = ['oakhewer', 'swiftfeather'];
  c.party[0].valuables = ['garnet', 'garnet', 'jade_idol'];
  c.party[0].gold = 500;
  return c;
};

describe('the market at the camp', () => {
  it('is stocked deeper as quests unlock, never shallower', () => {
    const c = newCampaign();
    const depths = QUESTS.map((_, i) => campDepth({ ...c, completed: QUESTS.slice(0, i).map((q) => q.id) }));
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
    expect(depths.at(-1)!).toBeGreaterThan(depths[0]);
    expect(campDepth({ ...c, completed: QUESTS.map((q) => q.id) })).toBe(depths.at(-1));
  });

  it('takes a find off the stall once it is bought', () => {
    const c = rich();
    const offer = campStock(c, 'smith', 1).find((o) => o.once && o.price <= 500)!;
    const next = campBuy(c, 'sellsword', offer);
    expect(next.party[0].gold).toBe(500 - offer.price);
    expect(campStock(next, 'smith', 1).map((o) => o.key)).not.toContain(offer.key);
    expect(findsGained(c.party, next.party)).toEqual(Object.values(offer.goods));
  });

  it('pays for all the valuables at once what they fetch one by one', () => {
    const c = rich();
    const h = structuredClone(c.party[0]);
    const worth = valuablesWorth(h, 'jeweller');
    const next = campSellValuables(c, 'sellsword', 'jeweller');
    expect(next.party[0].gold).toBe(500 + worth);
    expect(next.party[0].valuables).toEqual([]);
    for (const valuable of [...h.valuables]) sellGoods(h, 'jeweller', { valuable });
    expect(h.gold).toBe(500 + worth);
    expect(c.party[0].valuables).toHaveLength(3);
  });

  it('counts what is alike', () => {
    const h = rich().party[0];
    h.draughts = 2;
    const n = (key: string) => sellable(h).find((x) => Object.values(x.goods)[0] === key)?.n;
    expect([n('garnet'), n('jade_idol'), n('draught'), n('oakhewer')]).toEqual([2, 1, 2, 1]);
  });

  it('says what wearing something changes, and nothing for what is not worn', () => {
    const h = newCampaign().party[0];
    expect(wornChange(h, { item: 'helm' })).toMatchObject({ off: null, stats: { defence: 1 } });
    expect(wornChange(h, { find: 'oakhewer' })!.stats.attack).toBeGreaterThan(0);
    expect(wornChange(h, { item: 'draught' })).toBeNull();
    expect(wornChange(h, { valuable: 'garnet' })).toBeNull();
    expect(h.finds.worn).toEqual({});
  });
});

describe('finds between quests', () => {
  it('are worn, taken off and handed over, leaving the old campaign alone', () => {
    const c = rich();
    const worn = campWear(c, 'sellsword', 'oakhewer');
    expect(worn.party[0].finds).toMatchObject({ worn: { weapon: 'oakhewer' }, spare: ['swiftfeather'] });
    const off = campShed(worn, 'sellsword', 'weapon');
    expect(off.party[0].finds.worn.weapon).toBeUndefined();
    const given = campGive(off, 'sellsword', 'ranger', 'oakhewer');
    expect(given.party[0].finds.spare).toEqual(['swiftfeather']);
    expect(given.party[2].finds.spare).toEqual(['oakhewer']);
    expect(c.party[0].finds.spare).toEqual(['oakhewer', 'swiftfeather']);
  });

  it('are not handed over when they cannot be', () => {
    const c = rich();
    c.party[0].finds.spare.push('afterglow_rune');
    expect(campGive(c, 'sellsword', 'ranger', 'afterglow_rune')).toBe(c);
    expect(campGive(c, 'sellsword', 'sellsword', 'oakhewer')).toBe(c);
    expect(campGive(c, 'sellsword', 'ranger', 'beardbiter')).toBe(c);
  });

  it('a quest brought what the company did not have: handing over is no gain, a rune counts once', () => {
    const c = rich();
    expect(findsGained(c.party, campGive(c, 'sellsword', 'ranger', 'oakhewer').party)).toEqual([]);
    const after = structuredClone(c.party);
    for (const h of after) h.finds.spare.push('afterglow_rune');
    after[1].finds.spare.push('oakhewer');
    expect(findsGained(c.party, after).sort()).toEqual(['afterglow_rune', 'oakhewer']);
  });
});

describe('a trader on the map', () => {
  const at = (x: number, y: number): GameState => {
    const s = sandbox();
    s.traders = [{ id: 'v1', trader: 'smith', x, y, stock: [] }];
    return s;
  };
  const tap = (s: GameState) => pickOutcome(s, null, [], { figure: null, door: null, tile: tile(s, s.traders[0].x, s.traders[0].y) });

  it('beside the hero, trades', () => {
    const s = at(2, 1);
    expect([hero(s, 'sellsword').x, hero(s, 'sellsword').y]).toEqual([2, 2]);
    expect(tap(s)).toEqual({ met: { trade: 'v1' } });
  });

  it('further away, the company walks there; with a foe in sight, says who they are; within reach, is walked to', () => {
    const s = at(1, 4);
    expect(tap(s)).toEqual({ dispatch: { a: 'travel', hero: 'sellsword', x: 1, y: 4 }, met: { trade: 'v1' } });
    const watched = structuredClone(s);
    revive(watched, watched.monsters[0].id, 3, 2);
    expect(tap(watched)).toEqual({ tip: tile(s, 1, 4) });
    const rolled = ok(s, { a: 'roll' }).state;
    hero(rolled, 'sellsword').turn.moveLeft = 6;
    const out = tap(rolled);
    expect(out).toMatchObject({ dispatch: { a: 'move' }, met: { trade: 'v1' } });
    const walked = ok(rolled, (out as { dispatch: Parameters<typeof ok>[1] }).dispatch).state;
    expect(tap(walked)).toEqual({ met: { trade: 'v1' } });
  });

  it('unseen, answers nothing of them', () => {
    const s = at(1, 4);
    s.explored[tile(s, 1, 4)] = 0;
    expect(tap(s)).toEqual({ toast: 'err.rollFirst' });
  });
});

describe('the chronicle', () => {
  it('names a find picked up from a pile, without repeating it', () => {
    const s = sandbox();
    s.loot = [{ id: 'l1', x: 2, y: 1, gold: 5, items: [], finds: ['oakhewer'] }];
    const walked = ok(ok(s, { a: 'roll' }).state, { a: 'move', x: 2, y: 1 });
    expect(hero(walked.state, 'sellsword').finds.worn.weapon ?? hero(walked.state, 'sellsword').finds.spare[0]).toBe('oakhewer');
    const lines = linesFor(walked.events, walked.state).filter((l) => JSON.stringify(l.text).includes('item.oakhewer.name'));
    // picked up and, its slot being free, put on: no third line for having it
    expect(lines.map((l) => (l.text as { k: string }).k)).toEqual(['log.gather', 'log.find.wear']);
  });

  it('names what a trade was about, without repeating it', () => {
    const s = sandbox();
    hero(s, 'sellsword').gold = 500;
    s.traders = [{ id: 'v1', trader: 'smith', x: 2, y: 1, stock: [{ goods: { find: 'oakhewer' }, price: 80, once: true }] }];
    const r = ok(s, { a: 'buy', hero: 'sellsword', trader: 'v1', offer: 0 });
    const lines = linesFor(r.events, r.state).filter((l) => JSON.stringify(l.text).includes('item.oakhewer.name'));
    expect(lines.map((l) => (l.text as { k: string }).k)).toEqual(['log.buy', 'log.find.wear']);
  });
});
