// Bosses in two acts: the moves they announce (their tiles, what answers each, what breaks them),
// the act that always comes, and what a hold costs them.
import { describe, expect, it } from 'vitest';
import { BOSS, BOSS_ACTS, breaksAt, type MoveId, moveOf, MOVES } from '../src/content/bosses';
import { MONSTERS } from '../src/content/monsters';
import { questById } from '../src/content/quests';
import { placeQuestId } from '../src/content/world/ids';
import { runEnemyPhase } from '../src/engine/ai';
import { previewAttack, previewSpell } from '../src/engine/combatPreview';
import { damageMonster, resolveAttack } from '../src/engine/combat';
import { hold, pin } from '../src/engine/hold';
import { beltTargets, boardOfState, canUse, isFree, pinned, steady } from '../src/engine/queries';
import { spellTargets } from '../src/engine/spells';
import { omenHeroes, omenTiles, plotOmen } from '../src/engine/traits/omens';
import { terrainCode } from '../src/engine/queries';
import type { GameState, HeroClass, MonsterState } from '../src/engine/types';
import { mendGame } from '../src/game/saveCheck';
import { hasKey } from '../src/i18n';
import { ASHGATE, THRONE } from './fixtures/quests';
import { calm, ctxOf, hero, of, place, revive, run, tile } from './helpers';

/** A boss with this move in the middle of the throne hall, the heroes far off but the ones a test places. */
function arena(move: MoveId, over: Partial<MonsterState> = {}) {
  const s = calm(THRONE, 3);
  s.terrain.fill(0);
  s.pieces = [];
  const m = revive(s, s.monsters[0].id, 13, 3);
  Object.assign(m, { type: 'orc', boss: true, name: undefined, body: 12, maxBody: 12, phase: 1, move, move2: undefined, phase2At: undefined, phase2Summon: undefined, mind: 0 }, over);
  s.heroes.forEach((h, i) => {
    [h.x, h.y] = [13 + i, 15];
    h.body = h.maxBody = 30;
  });
  return { s, m };
}

/** The foes' phase on `s` itself, then the next round. */
function foesAct(s: GameState) {
  const ctx = ctxOf(s);
  runEnemyPhase(ctx);
  if (s.phase === 'enemies') s.phase = 'heroes';
  s.round += 1;
  return ctx.ev;
}

const announce = (s: GameState, m: MonsterState) => {
  const ctx = ctxOf(s);
  plotOmen(ctx, m);
  return ctx.ev;
};

describe('an announced move', () => {
  it('is told a round ahead, then falls on whoever stayed', () => {
    const { s, m } = arena('fireHome');
    place(s, 'sellsword', 13, 5);
    let ev = foesAct(s);
    expect(of(ev, 'omen')).toEqual([expect.objectContaining({ stage: 'begin', move: 'sig.fireHome' })]);
    expect(of(ev, 'signature')).toHaveLength(0);
    expect(omenTiles(s, m)).toContain(tile(s, hero(s, 'sellsword').x, hero(s, 'sellsword').y));
    ev = foesAct(s);
    expect(of(ev, 'signature')).toHaveLength(1);
    expect(of(ev, 'attack').some((e) => e.from.kind === 'monster' && e.ranged)).toBe(true);
    expect(m.omen).toBeUndefined();
    // the ground it burns glows a while, then is bare again
    expect(s.coals?.[0].tiles.length).toBeGreaterThan(0);
    expect(s.coals![0].tiles.length).toBeLessThanOrEqual(BOSS.groundTiles);
  });

  it('falls on nobody when the tiles are left: that was the boss’s turn', () => {
    const { s, m } = arena('fourKnives');
    place(s, 'sellsword', 13, 5);
    announce(s, m);
    s.round += 1;
    place(s, 'sellsword', 14, 4);
    const ev = foesAct(s);
    expect(of(ev, 'omen')[0]).toMatchObject({ stage: 'missed' });
    expect(of(ev, 'attack')).toHaveLength(0);
  });

  it('is broken by enough wounds, and the boss then acts as usual', () => {
    const { s, m } = arena('fireHome');
    place(s, 'sellsword', 13, 4);
    announce(s, m);
    const need = breaksAt(MOVES.fireHome, m.maxBody);
    expect(m.omen!.left).toBe(need);
    const one = run(s, (ctx) => damageMonster(ctx, ctx.s.monsters.find((x) => x.id === m.id)!, need - 1, 'hazard'));
    expect(of(one.events, 'omen')).toHaveLength(0);
    const all = run(one.state, (ctx) => damageMonster(ctx, ctx.s.monsters.find((x) => x.id === m.id)!, 1, 'hazard'));
    expect(of(all.events, 'omen')).toEqual([{ t: 'omen', id: m.id, stage: 'broken' }]);
    all.state.round += 1;
    const ev = foesAct(all.state);
    expect(of(ev, 'attack').some((e) => !e.ranged && e.from.kind === 'monster')).toBe(true);
  });

  it('each mark takes in its own tiles', () => {
    const at = (move: MoveId, x: number, y: number) => {
      const { s, m } = arena(move);
      place(s, 'sellsword', x, y);
      announce(s, m);
      const b = boardOfState(s);
      return { s, m, has: (tx: number, ty: number) => omenTiles(s, m).includes(ty * b.w + tx) };
    };
    const round = at('tableLaid', 13, 5);
    expect([round.has(11, 3), round.has(15, 5), round.has(16, 3), round.has(13, 3)]).toEqual([true, true, false, false]);
    const far = at('onCredit', 17, 3);
    expect([far.has(17, 3), far.has(15, 3)]).toEqual([true, false]);
    const cross = at('fourKnives', 16, 3);
    expect([cross.has(18, 3), cross.has(13, 5), cross.has(14, 4)]).toEqual([true, true, false]);
    const line = at('vaultChain', 15, 5);
    expect([line.has(14, 4), line.has(15, 5), line.has(14, 3)]).toEqual([true, true, false]);
    const open = at('letsGo', 13, 4);
    // (row 1 stands against the north wall)
    expect([open.has(13, 4), open.has(13, 1)]).toEqual([true, false]);
  });

  it('high water marks the water and its banks, and nothing without any', () => {
    const { s, m } = arena('highWater');
    place(s, 'sellsword', 13, 5);
    announce(s, m);
    expect(m.omen).toBeUndefined();
    s.terrain[tile(s, 14, 5)] = terrainCode('water');
    announce(s, m);
    expect(omenHeroes(s, m).map((h) => h.id)).toEqual(['sellsword']);
    place(s, 'sellsword', 11, 3);
    expect(omenHeroes(s, m)).toHaveLength(0);
  });

  it('one aimed at a hero alone is answered by a friend beside them, or by leaving its sight', () => {
    const { s, m } = arena('inPerson');
    place(s, 'sellsword', 13, 5);
    announce(s, m);
    expect(m.omen!.hero).toBe('sellsword');
    expect(omenHeroes(s, m).map((h) => h.id)).toEqual(['sellsword']);
    place(s, 'ranger', 14, 5);
    expect(omenHeroes(s, m)).toHaveLength(0);
    place(s, 'ranger', 13, 15);
    place(s, 'sellsword', 15, 12);
    expect(omenHeroes(s, m)).toHaveLength(0);
  });

  it('the last toll reaches everybody, two rounds on, and any wound breaks it', () => {
    const { s, m } = arena('lastToll');
    place(s, 'sellsword', 13, 5);
    foesAct(s);
    expect(omenHeroes(s, m)).toHaveLength(4);
    expect(m.omen).toMatchObject({ left: 1, due: s.round + 1 });
    expect(of(foesAct(s), 'signature')).toHaveLength(0);
    const ev = foesAct(s);
    expect(of(ev, 'damage').filter((e) => e.to.kind === 'hero').length).toBeGreaterThanOrEqual(4);
  });
});

describe('the lands’ bosses', () => {
  const announced = (move: MoveId, ...at: Array<[HeroClass, number, number]>) => {
    const { s, m } = arena(move);
    for (const [id, x, y] of at) place(s, id, x, y);
    announce(s, m);
    return { s, m, has: (x: number, y: number) => omenTiles(s, m).includes(tile(s, x, y)), caught: () => omenHeroes(s, m).map((h) => h.id).sort() };
  };

  it('mark rings, stars, rows, a side, or the foot of the walls', () => {
    const waves = announced('bellRings', ['sellsword', 13, 5]);
    expect([waves.has(13, 5), waves.has(15, 3), waves.has(13, 4), waves.has(13, 6)]).toEqual([true, true, false, false]);
    const star = announced('eightArms', ['sellsword', 15, 5]);
    expect([star.has(15, 5), star.has(13, 6), star.has(14, 5)]).toEqual([true, true, false]);
    const beam = announced('lightCrosses', ['sellsword', 15, 5], ['ranger', 13, 6]);
    expect([beam.has(11, 5), beam.has(13, 6), beam.has(13, 4)]).toEqual([true, true, false]);
    const side = announced('dialTurns', ['sellsword', 13, 5]);
    expect([side.has(13, 5), side.has(15, 4), side.has(15, 3), side.has(13, 2)]).toEqual([true, true, false, false]);
    // (what falls along the walls spares just what the open floor's moves take)
    const { s, m } = arena('letsGo');
    place(s, 'sellsword', 13, 4);
    announce(s, m);
    const out = omenTiles(s, m);
    Object.assign(m, { move: 'inTheWood', omen: undefined, did: {} });
    s.round += 9;
    const nook = s.explored.findIndex((_, i) => !out.includes(i) && isFree(s, boardOfState(s), i % boardOfState(s).w, Math.floor(i / boardOfState(s).w)) && Math.abs((i % boardOfState(s).w) - 13) + Math.abs(Math.floor(i / boardOfState(s).w) - 3) < 5);
    place(s, 'ranger', nook % boardOfState(s).w, Math.floor(nook / boardOfState(s).w));
    announce(s, m);
    expect(omenTiles(s, m)).toContain(nook);
    expect(omenTiles(s, m).filter((i) => out.includes(i))).toEqual([]);
  });

  it('strike those who stand alone, or those who stand together, as they stand when it falls', () => {
    const apart = announced('coldComesIn', ['sellsword', 13, 5], ['ranger', 14, 5], ['runesmith', 11, 4]);
    expect(apart.caught()).toEqual(['runesmith']);
    place(apart.s, 'runesmith', 12, 4);
    expect(apart.caught()).toEqual([]);
    const together = announced('noWhispering', ['sellsword', 13, 5], ['ranger', 14, 5], ['runesmith', 11, 3]);
    expect(together.caught()).toEqual(['ranger', 'sellsword']);
    place(together.s, 'ranger', 15, 5);
    expect(together.caught()).toEqual([]);
    // nobody stands together: nothing to announce
    expect(announced('noWhispering', ['sellsword', 13, 5]).m.omen).toBeUndefined();
  });

  it('spare whoever has not left their tile, or is back on it, and the save keeps it', () => {
    const { s, m, caught } = announced('nothingStirs', ['sellsword', 13, 5], ['ranger', 15, 5]);
    expect([caught(), omenTiles(s, m)]).toEqual([[], []]);
    place(s, 'sellsword', 13, 4);
    expect(caught()).toEqual(['sellsword']);
    expect(omenTiles(s, m)).toEqual([tile(s, 13, 4)]);
    expect(mendGame(structuredClone(s))!.monsters.find((x) => x.id === m.id)!.omen).toEqual(m.omen);
    place(s, 'sellsword', 13, 5);
    expect(caught()).toEqual([]);
  });
});

describe('the second act', () => {
  it('always comes: no blow carries a boss past it, and the preview knows', () => {
    const { s, m } = arena('fireHome', { phase2At: 5, move2: 'fourKnives' });
    const h = place(s, 'sellsword', 13, 4);
    h.kindled = true;
    expect(previewAttack(s, 'sellsword', m.id)!.killChance).toBe(0);
    const r = run(s, (ctx) => damageMonster(ctx, ctx.s.monsters.find((x) => x.id === m.id)!, 99, 'hazard'));
    const after = r.state.monsters.find((x) => x.id === m.id)!;
    expect(after).toMatchObject({ alive: true, body: 5, phase: 2 });
    // it opens with the new move
    expect(of(r.events, 'bossPhase')).toHaveLength(1);
    expect(of(r.events, 'omen')).toEqual([expect.objectContaining({ stage: 'begin', move: 'sig.fourKnives' })]);
    const dead = run(r.state, (ctx) => damageMonster(ctx, ctx.s.monsters.find((x) => x.id === m.id)!, 99, 'hazard'));
    expect(dead.state.monsters.find((x) => x.id === m.id)!.alive).toBe(false);
  });

  it('drops the move of the first', () => {
    const { s, m } = arena('fireHome', { phase2At: 11, move2: 'inPerson' });
    place(s, 'sellsword', 13, 4);
    announce(s, m);
    const r = run(s, (ctx) => damageMonster(ctx, ctx.s.monsters.find((x) => x.id === m.id)!, 1, 'hazard'));
    expect(of(r.events, 'omen').map((e) => e.stage)).toEqual(['broken', 'begin']);
  });

  it('one with a lair goes to ground, and comes up there with those it calls', () => {
    const q = questById(placeQuestId('coast.clawpit', 3));
    const [x, y] = q.monsters.find((m) => m.id === 'nipper')!.lair!;
    const s = calm(q, 3);
    const m = revive(s, 'nipper');
    const r = run(s, (ctx) => damageMonster(ctx, ctx.s.monsters.find((o) => o.id === m.id)!, 99, 'hazard'));
    const after = r.state.monsters.find((o) => o.id === m.id)!;
    expect(after).toMatchObject({ alive: true, phase: 2, body: m.phase2At });
    expect(Math.hypot(after.x - x, after.y - y)).toBeLessThan(2);
    expect(of(r.events, 'message').map((e) => e.key)).toContain('boss.nipper.lair');
    for (const o of r.state.monsters.filter((o) => o.alive && o.id !== m.id)) expect(Math.hypot(o.x - x, o.y - y)).toBeLessThan(4);
  });

  it('every named boss has words for it, in both languages, but the common ones', () => {
    for (const name of Object.keys(BOSS_ACTS)) for (const l of ['en', 'fr'] as const) expect(hasKey(`${name}.phase`), `${name} ${l}`).toBe(true);
  });
});

describe('holding a boss', () => {
  it('takes its walk, never its turn, then nothing holds it for a while', () => {
    const { s, m } = arena('fireHome');
    place(s, 'sellsword', 13, 4);
    const ctx = ctxOf(s);
    hold(ctx, m);
    expect(m.frozen).toBe(false);
    expect(pinned(s, m)).toBe(true);
    expect(of(foesAct(s), 'attack').length).toBeGreaterThan(0);
    for (let k = 0; k < BOSS.steadyRounds; k++, s.round++) {
      expect(steady(s, m)).toBe(true);
      expect(pinned(s, m)).toBe(false);
      const again = ctxOf(s);
      hold(again, m);
      pin(again, m, 2);
      expect(again.ev.map((e) => e.t)).toEqual(['steady', 'steady']);
      expect(pinned(s, m)).toBe(false);
    }
    expect(steady(s, m)).toBe(false);
  });

  it('the shot that opens its second act does not hold it: the new move stands', () => {
    const { s, m } = arena('fireHome', { body: 5, phase2At: 4, move2: 'inPerson', def: 0 });
    place(s, 'ranger', 13, 6).talents = ['hobble'];
    const r = run(s, (ctx) => resolveAttack(ctx, { kind: 'hero', id: 'ranger' }, { kind: 'monster', id: m.id }, 30, { ranged: true }));
    expect(of(r.events, 'bossPhase')).toHaveLength(1);
    expect(of(r.events, 'omen').map((e) => e.stage)).toEqual(['begin']);
    const after = r.state.monsters.find((x) => x.id === m.id)!;
    expect(after.omen).toBeDefined();
    expect(after.steady).toBeUndefined();
  });

  it('takes the move it prepares instead, when there is one', () => {
    const { s, m } = arena('fireHome');
    place(s, 'sellsword', 13, 5);
    announce(s, m);
    const ctx = ctxOf(s);
    hold(ctx, m);
    expect(ctx.ev).toEqual([{ t: 'omen', id: m.id, stage: 'broken', held: true }]);
    expect(pinned(s, m)).toBe(false);
    expect(steady(s, m)).toBe(true);
  });

  it('a hobbling shot holds it like the rest, and says nothing while it resists', () => {
    const { s, m } = arena('fireHome');
    const h = place(s, 'ranger', 13, 6);
    h.talents = ['hobble'];
    const shoot = (from: GameState) => run(from, (ctx) => resolveAttack(ctx, { kind: 'hero', id: 'ranger' }, { kind: 'monster', id: m.id }, 30, { ranged: true }));
    m.maxBody = m.body = 200;
    m.def = 0;
    const first = shoot(s);
    expect(of(first.events, 'pinned')).toHaveLength(1);
    first.state.round += 1;
    const second = shoot(first.state);
    expect(of(second.events, 'pinned')).toHaveLength(0);
    expect(of(second.events, 'steady')).toHaveLength(0);
  });

  it('shows before the cast: no target for what only holds, and the preview says it resists', () => {
    const { s, m } = arena('fireHome');
    const h = place(s, 'arcanist', 13, 5);
    h.belt = { snare_net: 1 };
    h.schools = ['frost', 'storm'];
    expect(beltTargets(s, h, 'snare_net')).toContain(m.id);
    expect(spellTargets(s, h, 'frostbind')).toContain(m.id);
    expect(previewSpell(s, 'arcanist', 'frostbind', m.id)).toMatchObject({ takes: 'walk' });
    m.steady = s.round;
    expect(beltTargets(s, h, 'snare_net')).not.toContain(m.id);
    expect(canUse(s, h, 'snare_net')).toBe('err.steady');
    expect(spellTargets(s, h, 'frostbind')).not.toContain(m.id);
    // a gale still throws it
    expect(spellTargets(s, h, 'gale')).toContain(m.id);
    expect(previewSpell(s, 'arcanist', 'gale', m.id)).toMatchObject({ landChance: 0, steady: true });
  });

  it('any other foe still loses its whole turn', () => {
    const s = calm(ASHGATE, 2);
    const m = revive(s, s.monsters[0].id);
    const ctx = ctxOf(s);
    hold(ctx, m);
    expect(m.frozen).toBe(true);
  });
});

describe('saves', () => {
  it('a quest under way from before keeps its boss, which finds its moves by name', () => {
    const s = calm(THRONE, 3);
    const king = s.monsters.find((m) => m.name === 'boss.king')!;
    const mended = mendGame(structuredClone(s)).monsters.find((m) => m.id === king.id)!;
    expect(mended).toEqual(king);
    expect(moveOf(mended)).toBe(MOVES.sentence);
    expect(moveOf({ ...mended, phase: 2 })).toBe(MOVES.inPerson);
  });

  it('an omen or a resistance set for a round far off, or off the board, does not last', () => {
    const { s, m } = arena('fireHome');
    place(s, 'sellsword', 13, 4);
    announce(s, m);
    m.steady = s.round + 500;
    expect(mendGame(structuredClone(s)).monsters[0].steady).toBe(s.round + BOSS.steadyRounds);
    for (const bad of [{ due: s.round + 500 }, { tiles: [s.terrain.length] }, { tiles: [0.5] }]) {
      const c = structuredClone(s);
      Object.assign(c.monsters[0].omen!, bad);
      expect(mendGame(c).monsters[0].omen, JSON.stringify(bad)).toBeUndefined();
    }
  });

  it('a damaged omen or an unknown move is left out, a sound one kept', () => {
    const { s, m } = arena('fireHome');
    place(s, 'sellsword', 13, 5);
    announce(s, m);
    expect(mendGame(structuredClone(s)).monsters[0].omen).toEqual(m.omen);
    Object.assign(m, { move: 'nothing_known', omen: { due: 'soon' } });
    const mended = mendGame(structuredClone(s)).monsters[0];
    expect(mended.move).toBeUndefined();
    expect(mended.omen).toBeUndefined();
  });
});

describe('the library', () => {
  it('a kind’s own move is announced once a boss uses it, when it harms', () => {
    const own = MONSTERS.oilcoat_bountyhunter.signature!;
    expect(moveOf({ type: 'oilcoat_bountyhunter' })).toBe(own);
    expect(moveOf({ type: 'oilcoat_bountyhunter', boss: true })!.mark).toEqual(['under', 0]);
    // one that only calls comes at once, and so do stones, which show before they fall
    expect(moveOf({ type: 'wolfmantle_warlord', boss: true })!.mark).toBeUndefined();
    expect(moveOf({ type: 'fortress_dragon', boss: true })!.mark).toBeUndefined();
  });
});
