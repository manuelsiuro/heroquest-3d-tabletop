// The heroes' bonds (content/bonds.ts) and their talks by the fire (content/fireside.ts): what counts,
// what a rank gives, and that every line of every talk can be heard, in both languages.
import { describe, expect, it } from 'vitest';
import { BOND, BOND_RANKS, heroesOf, PAIR_IDS } from '../src/content/bonds';
import { FIRE_IDS, FIRESIDE, pairOfTalk, type FireId } from '../src/content/fireside';
import { QUESTS, questById } from '../src/content/quests';
import { bondsAfter, countBonds, pairOf, questBonds, raiseBonus, rankOf, type Bonds } from '../src/engine/bonds';
import { finishQuest, newCampaign, type Campaign } from '../src/engine/campaign';
import { bondsOf, fireLines, talkOver, talksWaiting, toldLines, type FireWay } from '../src/engine/fireside';
import { withWorld, worldOf } from '../src/engine/journey';
import { logbookOf } from '../src/engine/logbook';
import { resolveAttack } from '../src/engine/combat';
import { boardOfState, heroById } from '../src/engine/queries';
import { createGame } from '../src/engine/state';
import type { GameEvent, GameState } from '../src/engine/types';
import { mendCampaign, mendGame } from '../src/game/saveCheck';
import { LANGS, t } from '../src/i18n';
import { en } from '../src/i18n/en';
import { ASHGATE } from './fixtures/quests';
import { calm, of, place, revive, run } from './helpers';
import { TALKS } from '../src/content/world/regions/vale/talks';

const TOP = BOND.ranks[BOND.ranks.length - 1];
const allAt = (points: number): Bonds => ({ points: Object.fromEntries(PAIR_IDS.map((p) => [p, points])), told: {} });
const game = (bonds?: Bonds): GameState => {
  const s = createGame(questById('lanterns'), newCampaign().party, 7, { bonds: questBonds(bonds) });
  // Kaela and Brannoc side by side, the other two out of reach
  const [k, b, r, m] = ['sellsword', 'runesmith', 'ranger', 'arcanist'].map((id) => heroById(s, id as 'ranger'));
  const spot = { x: k.x, y: k.y };
  Object.assign(b, { x: spot.x, y: spot.y });
  r.alive = m.alive = false;
  return s;
};
const ctx = (s: GameState, ev: GameEvent[] = []) => ({ s, ev, b: boardOfState(s) });
const slain = (by: string): GameEvent => ({ t: 'death', who: { kind: 'monster', id: 'x' }, by }) as GameEvent;
const healed = (to: string): GameEvent => ({ t: 'heal', to, n: 2, cause: 'spell' }) as unknown as GameEvent;
const cast = (hero: string): GameEvent => ({ t: 'cast', hero }) as unknown as GameEvent;
const KB = 'sellsword.runesmith' as const;

describe('what brings two heroes closer', () => {
  it('has a bond for every pair, whichever is named first', () => {
    expect(PAIR_IDS).toHaveLength(6);
    for (const p of PAIR_IDS) {
      const [a, b] = heroesOf(p);
      expect([pairOf(a, b), pairOf(b, a)]).toEqual([p, p]);
    }
    expect([0, ...BOND.ranks].map(rankOf)).toEqual([0, ...BOND_RANKS]);
  });

  it('counts a friend raised, tended, and foes felled side by side', () => {
    const s = game();
    countBonds(ctx(s, [{ t: 'raise', hero: 'sellsword', by: 'runesmith', body: 2, x: 0, y: 0 } as GameEvent]));
    countBonds(ctx(s, [cast('runesmith'), healed('sellsword'), healed('runesmith')]));
    expect(s.bonds!.done).toEqual({ [KB]: { raise: 1, aid: 1 } });
    // nobody's doing: a shrine, a rest
    countBonds(ctx(s, [healed('ranger')]));
    expect(Object.keys(s.bonds!.done)).toEqual([KB]);
  });

  it('counts each deed once a quest, and wants more than one foe felled together', () => {
    const s = game();
    s.bonds!.done[KB] = { beside: BOND.besideFoes - 1 };
    expect(bondsAfter(undefined, s, false)!.points).toEqual({});
    s.bonds!.done[KB] = { raise: 9, aid: 9, beside: 99 };
    const { raise, aid, beside } = BOND.points;
    expect(bondsAfter(undefined, s, false)!.points).toEqual({ [KB]: raise + aid + beside });
    expect(bondsAfter(undefined, s, true)!.points).toEqual({ [KB]: BOND.again });
    // and never goes past the last rank
    expect(bondsAfter(allAt(TOP), s, false)!.points[KB]).toBe(TOP);
  });

  it('is written by a quest won, less by one won before, and not by a defeat', () => {
    const won = (c: Campaign, phase: 'won' | 'lost' = 'won') => {
      const s = createGame(questById('lanterns'), c.party, 3, { bonds: questBonds(c.bonds) });
      s.phase = phase;
      s.bonds!.done[KB] = { raise: 1, aid: 1 };
      return finishQuest(c, s, 0);
    };
    const c = newCampaign();
    const once = won(c);
    expect(once.bonds!.points).toEqual({ [KB]: BOND.points.raise + BOND.points.aid });
    expect(won(once).bonds!.points[KB]).toBe(once.bonds!.points[KB]! + BOND.again);
    expect(won(c, 'lost').bonds).toBeUndefined();
  });

  it('is unknown to a game that began without: nothing counted, nothing given', () => {
    const s = createGame(questById('lanterns'), newCampaign().party, 7);
    expect(s.bonds).toBeUndefined();
    countBonds(ctx(s, [slain('sellsword')]));
    expect(s.bonds).toBeUndefined();
    expect(raiseBonus(s, 'ranger', 'arcanist')).toBe(0);
    expect(bondsAfter(undefined, s, false)).toBeUndefined();
  });
});

describe('what a rank gives', () => {
  it('more Body from a friend’s hand, from the second rank', () => {
    expect(raiseBonus(game(allAt(BOND.ranks[BOND.raiseRank - 1] - 1)), 'runesmith', 'sellsword')).toBe(0);
    expect(raiseBonus(game(allAt(BOND.ranks[BOND.raiseRank - 1])), 'runesmith', 'sellsword')).toBe(BOND.raiseBody);
  });

  it('softens one heavy blow a quest, with that friend next to them', () => {
    const blow = (s: GameState) => {
      const r = run(s, (c) => resolveAttack(c, { kind: 'monster', id: 'm1' }, { kind: 'hero', id: 'sellsword' }, 9));
      return { s: r.state, damage: of(r.events, 'attack')[0].damage, bond: of(r.events, 'bond') };
    };
    let softened = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = calm(ASHGATE, seed);
      const k = place(s, 'sellsword', s.heroes[0].x, s.heroes[0].y);
      k.body = 40;
      place(s, 'runesmith', k.x, k.y);
      s.heroes.filter((h) => h.id !== 'sellsword' && h.id !== 'runesmith').forEach((h) => (h.alive = false));
      revive(s, 'm1', k.x, k.y);
      const plain = blow(s);
      const kin = blow({ ...s, bonds: questBonds(allAt(TOP)) });
      const heavy = plain.damage >= BOND.easeFrom;
      expect(kin.damage).toBe(plain.damage - (heavy ? BOND.ease : 0));
      expect(kin.bond).toEqual(heavy ? [{ t: 'bond', hero: 'sellsword', friend: 'runesmith', how: 'ease', n: BOND.ease }] : []);
      if (!heavy) continue;
      softened++;
      // spent for this quest; and never from afar, nor at a lower rank
      expect(blow(kin.s).bond).toEqual([]);
      expect(blow({ ...s, bonds: questBonds(allAt(TOP - 1)) }).damage).toBe(plain.damage);
      const apart = { ...s, bonds: questBonds(allAt(TOP)), heroes: s.heroes.map((h) => (h.id === 'runesmith' ? { ...h, x: h.x + 2 } : h)) };
      expect(blow(apart).bond).toEqual([]);
    }
    expect(softened).toBeGreaterThan(5);
  });
});

const has = (id: FireId, w?: FireWay) => (facts: string[]) => fireLines(id, facts, w);
/** Every fact a line may ask for, and every set of them worth trying. */
const factsOf = (id: FireId): string[][] => {
  const { lines, ask, end = [] } = FIRESIDE[id];
  const named = [...new Set([...lines, ...(ask ? [...ask.a, ...ask.b] : []), ...end].flatMap(([, , when]) => [...(when?.has ?? []), ...(when?.not ?? [])]))];
  return Array.from({ length: 2 ** named.length }, (_, n) => named.filter((_, i) => n & (1 << i)));
};

describe('the talks by the fire', () => {
  it('are one for each rank of each pair, between those two', () => {
    expect([...FIRE_IDS].sort()).toEqual(PAIR_IDS.flatMap((p) => BOND_RANKS.map((r) => `${p}.${r}`)).sort());
    for (const id of FIRE_IDS) {
      const { lines, ask, end = [] } = FIRESIDE[id];
      const who = new Set([...lines, ...end, ...(ask ? [...ask.a, ...ask.b] : [])].map(([h]) => h));
      expect([...who].sort(), id).toEqual([...heroesOf(pairOfTalk(id))].sort());
      if (ask) expect(who).toContain(ask.who);
    }
  });

  it('have every line in both languages, and none to spare', () => {
    const keys = new Set(FIRE_IDS.flatMap((id) => {
      const { lines, ask, end = [] } = FIRESIDE[id];
      return ['title', ...[...lines, ...(ask ? [...ask.a, ...ask.b] : []), ...end].map(([, l]) => l), ...(ask ? ['a', 'b'] : [])].map((l) => `fire.${id}.${l}`);
    }));
    expect(Object.keys(en).filter((k) => /^fire\.\w+\.\w+\.\d\./.test(k)).sort()).toEqual([...keys].sort());
    for (const k of keys) for (const l of LANGS) expect(t(k, undefined, l), `${l} ${k}`).not.toBe(k);
    for (const k of keys) for (const l of LANGS) expect(t(k, undefined, l).length, `${l} ${k}`).toBeLessThan(300);
  });

  it('are four to eight lines whatever happened, and never say the same thing two ways', () => {
    for (const id of FIRE_IDS)
      for (const facts of factsOf(id))
        for (const way of FIRESIDE[id].ask ? (['a', 'b'] as const) : [undefined]) {
          const said = has(id, way)(facts).map(([, l]) => l);
          expect(said.length, `${id} ${way} ${facts}`).toBeGreaterThanOrEqual(4);
          expect(said.length, `${id} ${way} ${facts}`).toBeLessThanOrEqual(8);
          // `4` and `4.odo` are one line, told two ways: exactly one of them
          const base = said.map((l) => l.split('.')[0]);
          expect(new Set(base).size, `${id} ${facts}`).toBe(base.length);
        }
  });

  it('ask only for facts that can come true, and say every line in some company', () => {
    const real = new Set([
      ...QUESTS.map((q) => `won:${q.id}`),
      ...Object.values(TALKS).flatMap((nodes) => nodes.flatMap((n) => n.replies.flatMap((r) => r.facts ?? []))),
      ...['wolves', 'burners', 'sisters', 'barrow', 'pass', 'crown'].map((q) => `won:${q}`),
      ...FIRE_IDS.map((id) => `fire:${id}`),
      'land:away',
    ]);
    for (const id of FIRE_IDS) {
      const { needs, lines, ask, end = [] } = FIRESIDE[id];
      const [a, b] = heroesOf(pairOfTalk(id));
      const can = (f: string) => real.has(f) || f === `fell:${a}` || f === `fell:${b}`;
      if (needs) expect(can(needs), needs).toBe(true);
      expect(factsOf(id).flat().filter((f) => !can(f)), id).toEqual([]);
      const heard = new Set(factsOf(id).flatMap((facts) => (['a', 'b'] as const).flatMap((w) => has(id, ask && w)(facts).map(([, l]) => l))));
      for (const [, l] of [...lines, ...(ask ? [...ask.a, ...ask.b] : []), ...end]) expect(heard, `${id}.${l}`).toContain(l);
    }
  });

  it('wait one at a time for each pair, for their chapter too, and are kept as they were said', () => {
    let c: Campaign = { ...newCampaign(), bonds: { ...allAt(TOP), fell: ['ranger'] } };
    expect(talksWaiting(newCampaign())).toEqual([]);
    expect(talksWaiting(c)).toEqual(PAIR_IDS.map((p) => `${p}.1`));
    c = talkOver(c, 'runesmith.ranger.1', 'b');
    const said = toldLines(c, 'runesmith.ranger.1').map(([, l]) => l);
    expect(said).toEqual(['1.fell', '2', '3', '4', 'b', 'b1', 'b2', 'b3']);
    const line = () => bondsOf(c).find((b) => b.pair === 'runesmith.ranger')!;
    expect(line()).toMatchObject({ until: 'won:ashgate', told: ['runesmith.ranger.1'] });
    expect(line().waits).toBeUndefined();
    c = { ...c, completed: ['ashgate'], bonds: { ...c.bonds!, fell: [] } };
    expect(line().waits).toBe('runesmith.ranger.2');
    // what has changed since does not change what was said
    expect(toldLines(c, 'runesmith.ranger.1').map(([, l]) => l)).toEqual(said);
  });

  it('can all be had by a company that wins the campaign, and the last are in its logbook', () => {
    let c: Campaign = { ...newCampaign(), completed: QUESTS.map((q) => q.id), bonds: allAt(TOP) };
    c = withWorld(c, worldOf(c));
    for (let i = 0; talksWaiting(c).length; i++) {
      expect(i).toBeLessThan(FIRE_IDS.length);
      c = talkOver(c, talksWaiting(c)[0], 'a');
    }
    expect(Object.keys(c.bonds!.told).sort()).toEqual([...FIRE_IDS].sort());
    expect(logbookOf(c).tales.filter((x) => x.kind === 'bond')).toHaveLength(PAIR_IDS.length);
  });
});

describe('saves', () => {
  it('from before the bonds open as they were', () => {
    const c = newCampaign();
    expect('bonds' in mendCampaign(structuredClone(c))!).toBe(false);
    const s = createGame(questById('lanterns'), c.party, 7);
    expect('bonds' in mendGame(structuredClone(s))!).toBe(false);
  });

  it('keep what makes sense and drop the rest', () => {
    const c = { ...newCampaign(), bonds: { points: { [KB]: 5, 'nobody.else': 3, 'ranger.arcanist': 'x' }, told: { 'sellsword.runesmith.1': ['1', 'gone', 'a'], 'no.talk.1': ['1'] }, fell: ['ranger', 'pell'] } };
    expect(mendCampaign(structuredClone(c) as never)!.bonds).toEqual({ points: { [KB]: 5 }, told: { 'sellsword.runesmith.1': ['1', 'a'] }, fell: ['ranger'] });
    expect(mendCampaign({ ...newCampaign(), bonds: 7 } as never)!.bonds).toBeUndefined();
    const s = game(allAt(TOP));
    expect(mendGame(structuredClone(s))!.bonds).toEqual(s.bonds);
    expect(mendGame({ ...structuredClone(s), bonds: { rank: 3 } } as never)!.bonds).toBeUndefined();
  });
});
