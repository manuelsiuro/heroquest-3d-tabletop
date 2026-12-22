// The catalogue creatures' rules (content/bestiary, engine/traits): every one its own, every trait
// and every signature move doing what its text says, and fights with each of them played through.
import { describe, expect, it } from 'vitest';
import { CREATURE_IDS, CREATURE_RULES } from '../src/content/bestiary/creatures';
import { AIL_ROUNDS, type TraitId, type Traits } from '../src/content/bestiary/traits';
import { CATALOGUE } from '../src/content/catalogue';
import { MONSTERS } from '../src/content/monsters';
import { QUESTS } from '../src/content/quests';
import { ASHGATE } from '../src/content/quests/ashgate';
import { damageMonster, resolveAttack, slay } from '../src/engine/combat';
import { previewAttack } from '../src/engine/combatPreview';
import type { Ctx } from '../src/engine/ctx';
import { boardOfState, heroAtk, heroDef, heroSpeed, isFree, onBoard, terrainAt, terrainCode } from '../src/engine/queries';
import { passable } from '../src/engine/los';
import { afterWound, ailRound, leaveTrail, skims, traitTurn } from '../src/engine/traits/active';
import { foeDefence, foeDice, gloomOn, setAil, soak } from '../src/engine/traits/passive';
import { DX, DY, MONSTER_TYPES, type GameState, type MonsterState, type MonsterType } from '../src/engine/types';
import { foeBehaviour } from '../src/ui/contentText';
import { setLang } from '../src/i18n';
import { monsterFigures } from '../src/render/models';
import { ctxOf, endRound, hero, of, place, revive, sandbox } from './helpers';

/** A straight run of `n` free tiles, `n - 1` steps apart end to end. */
function lane(s: GameState, n: number): Array<[number, number]> {
  const b = boardOfState(s);
  for (let i = 0; i < b.w * b.h; i++) {
    const x = i % b.w;
    const y = (i - x) / b.w;
    for (const d of [1, 2] as const) {
      const run: Array<[number, number]> = [];
      for (let k = 0; k < n; k++) {
        const at: [number, number] = [x + DX[d] * k, y + DY[d] * k];
        if (!isFree(s, b, ...at) || s.terrain[at[1] * b.w + at[0]] || (k > 0 && !passable(b, s.doors, run[k - 1][0], run[k - 1][1], d))) break;
        run.push(at);
      }
      if (run.length === n) return run;
    }
  }
  throw new Error('no lane');
}

/** The sellsword and one foe of `type`, `gap` tiles apart in sight of each other, no one else on the board. */
function duel(type: MonsterType, gap = 1, seed = 1) {
  const s = sandbox(ASHGATE, seed, { quietEvents: true });
  for (const h of s.heroes) if (h.id !== 'sellsword') h.escaped = true;
  for (const m of s.monsters) m.alive = false;
  hero(s, 'sellsword').x = -9;
  const run = lane(s, gap + 1);
  const h = place(s, 'sellsword', ...run[0]);
  const m = revive(s, s.monsters[0].id, ...run[gap]);
  m.type = type;
  m.body = m.maxBody = MONSTERS[type].body;
  Object.assign(m, { mind: MONSTERS[type].mind, atk: MONSTERS[type].atk, def: MONSTERS[type].def, aware: true, lurking: false });
  s.phase = 'enemies';
  return { s, h, m, ctx: ctxOf(s) as Ctx, run };
}

/** A creature holding trait k (the plainest one, so that no other way of its own gets in first). */
const holder = (k: TraitId): MonsterType => {
  const all = CREATURE_IDS.filter((id) => CREATURE_RULES[id].traits?.[k] !== undefined);
  expect(all.length, `nobody has ${k}`).toBeGreaterThan(0);
  const weight = (id: (typeof all)[number]) => Object.keys(CREATURE_RULES[id].traits!).length + (CREATURE_RULES[id].signature ? 10 : 0);
  return all.sort((a, b) => weight(a) - weight(b))[0];
};
const rule = <K extends TraitId>(type: MonsterType, k: K) => MONSTERS[type].traits![k] as NonNullable<Traits[K]>;

describe('the creatures’ rules', () => {
  it('cover the catalogue, and no two share theirs', () => {
    expect([...CREATURE_IDS].sort()).toEqual(CATALOGUE.filter((e) => e.kind === 'creature').map((e) => e.id).sort());
    const seen = new Map<string, string>();
    for (const id of CREATURE_IDS) {
      // its ways and traits: numbers of Body or dice alone, or a signature, do not make a rule its own
      const { body, mind, atk, def, speed, traits, signature, ...ways } = CREATURE_RULES[id];
      const key = JSON.stringify(Object.entries({ ...ways, ...traits }).sort(([a], [b]) => (a < b ? -1 : 1)));
      expect(seen.get(key), `${id} has the rule of ${seen.get(key)}`).toBeUndefined();
      seen.set(key, id);
    }
  });

  it('call only kinds that exist, and every boss has a move of its own', () => {
    for (const id of CREATURE_IDS) {
      const { traits, signature } = CREATURE_RULES[id];
      const called = [traits?.summon?.[0], traits?.brood?.[0], ...(signature?.steps ?? []).map((st) => (st[0] === 'call' ? st[1] : undefined))];
      for (const k of called) if (k) expect(MONSTERS[k as MonsterType], `${id} calls ${k}`).toBeDefined();
      expect(monsterFigures(id)).toContain(`bestiary/${id}`);
    }
    for (const e of CATALOGUE) if (e.kind === 'creature' && e.boss) expect(MONSTERS[e.id as MonsterType].signature, e.id).toBeDefined();
  });

  it('never reach a written quest', () => {
    for (const q of QUESTS) for (const k of [q.wanderer, ...q.monsters.map((m) => m.type)]) expect(MONSTER_TYPES).toContain(k);
  });

  it('are told in full in both languages', () => {
    for (const lang of ['en', 'fr'] as const) {
      setLang(lang);
      for (const id of CREATURE_IDS) {
        const text = foeBehaviour(id) ?? '';
        expect(text.length, id).toBeGreaterThan(10);
        expect(text, id).not.toMatch(/[{}]|undefined|(?:trait|ail|step|sig|monster|school|terrain|hero)\.[a-z]/);
      }
    }
    setLang('en');
  });
});

describe('traits on its turn', () => {
  it('regen heals, never past its Body', () => {
    const k = holder('regen');
    const { ctx, m } = duel(k, 1);
    m.body = 1;
    traitTurn(ctx, m);
    expect(m.body).toBe(Math.min(m.maxBody, 1 + rule(k, 'regen')));
  });

  it('breath reaches a hero in sight, then rests', () => {
    const k = holder('breath');
    const { ctx, m, s } = duel(k, 2);
    expect(traitTurn(ctx, m)).toBe(true);
    expect(of(ctx.ev, 'attack')).toHaveLength(1);
    expect(of(ctx.ev, 'attack')[0].atk).toHaveLength(rule(k, 'breath')[0]);
    ctx.ev.length = 0;
    traitTurn(ctx, m);
    expect(of(ctx.ev, 'attack')).toHaveLength(0);
    s.round += rule(k, 'breath')[2];
    hero(s, 'sellsword').body = hero(s, 'sellsword').maxBody;
    traitTurn(ctx, m);
    expect(of(ctx.ev, 'attack')).toHaveLength(1);
  });

  it('summon calls its kind, no more than it may', () => {
    const k = holder('summon');
    const { ctx, m, s } = duel(k, 2);
    const [kind, every, most] = rule(k, 'summon');
    for (let i = 0; i < most + 3; i++) {
      traitTurn(ctx, m);
      s.round += every;
    }
    expect(of(ctx.ev, 'spawn')).toHaveLength(most);
    expect(s.monsters.filter((o) => o.alive && o !== m && o.type === kind).length).toBeGreaterThan(0);
  });

  it('mend heals another foe', () => {
    const k = holder('mend');
    const { ctx, m, s, run } = duel(k, 2);
    const other = revive(s, s.monsters[1].id, ...run[1]);
    Object.assign(other, { body: 1, maxBody: 9, aware: true, lurking: false });
    expect(traitTurn(ctx, m)).toBe(true);
    expect(other.body).toBe(1 + rule(k, 'mend')[0]);
  });

  it('hex and gaze are resisted by Mind, and take hold otherwise', () => {
    const k = holder('hex');
    const a = duel(k, 2);
    a.h.mind = 0;
    traitTurn(a.ctx, a.m);
    expect(a.h.ails?.[rule(k, 'hex')[0]]?.n).toBe(rule(k, 'hex')[1]);
    const g = duel(holder('gaze'), 2);
    g.h.mind = 0;
    traitTurn(g.ctx, g.m);
    expect(g.h.webbed).toBe(g.s.round + 1);
    // held already: it does not hold them again before they had a turn
    g.s.round += 1;
    g.m.did = {};
    g.ctx.ev.length = 0;
    traitTurn(g.ctx, g.m);
    expect(of(g.ctx.ev, 'root')).toHaveLength(0);
  });

  it('pull brings the hero next to it, blink brings it next to the hero', () => {
    for (const k of ['pull', 'blink'] as const) {
      const { ctx, m, h } = duel(holder(k), 3);
      const was = k === 'pull' ? [m.x, m.y] : [h.x, h.y];
      expect(traitTurn(ctx, m)).toBe(false);
      expect(Math.abs(m.x - h.x) + Math.abs(m.y - h.y), k).toBe(1);
      expect(k === 'pull' ? [m.x, m.y] : [h.x, h.y]).toEqual(was);
    }
  });

  it('flurry strikes again; the whole monster turn runs', () => {
    const k = holder('flurry');
    const { s, h } = duel(k, 1);
    s.phase = 'heroes';
    h.body = h.maxBody = 90;
    expect(of(endRound(s).events, 'attack').filter((e) => e.from.kind === 'monster')).toHaveLength(1 + rule(k, 'flurry'));
  });
});

describe('traits in a blow', () => {
  it('dice: rage, charge, scent, lone, hunts, night, rally', () => {
    const more = (k: TraitId, set: (d: ReturnType<typeof duel>) => void, walked = 0) => {
      const d = duel(holder(k), 1);
      set(d);
      return foeDice(d.s, d.m, d.h, walked);
    };
    expect(more('rage', ({ m }) => (m.body = 1))).toBeGreaterThanOrEqual(rule(holder('rage'), 'rage')[1]);
    expect(more('charge', () => {}, 9)).toBeGreaterThanOrEqual(rule(holder('charge'), 'charge')[1]);
    expect(more('charge', () => {}, 0)).toBeLessThan(more('charge', () => {}, 9));
    expect(more('scent', ({ h }) => (h.body = 1))).toBeGreaterThanOrEqual(rule(holder('scent'), 'scent'));
    expect(more('lone', () => {})).toBeGreaterThanOrEqual(rule(holder('lone'), 'lone'));
    expect(more('night', ({ s }) => (s.dread = 99))).toBeGreaterThan(more('night', ({ s }) => (s.dread = 0)));
    const { s, m, h, run } = duel('goblin', 2);
    expect(foeDice(s, m, h)).toBe(0);
    const chief = revive(s, s.monsters[1].id, ...run[1]);
    chief.type = holder('rally');
    chief.lurking = false;
    expect(foeDice(s, m, h)).toBe(rule(chief.type, 'rally')[0]);
    chief.type = holder('bulwark');
    expect(foeDefence(s, m)).toBe(m.def + rule(chief.type, 'bulwark')[0]);
  });

  it('gloom takes dice from the hero, in the roll and in the preview', () => {
    const { ctx, s, m, h } = duel(holder('gloom'), 1);
    s.phase = 'heroes';
    const n = gloomOn(s, h);
    expect(n).toBeGreaterThan(0);
    const dice = previewAttack(s, h.id, m.id)!.atkDice;
    resolveAttack(ctx, { kind: 'hero', id: h.id }, { kind: 'monster', id: m.id }, dice + n);
    expect(of(ctx.ev, 'attack')[0].atk).toHaveLength(dice);
  });

  it('a wound leaves its ailment, takes gold and draughts, heals and raises the tide', () => {
    for (const [k, ail] of [['poison', 'poison'], ['burn', 'burn'], ['slow', 'slow'], ['weaken', 'weak'], ['sunder', 'sunder']] as const) {
      const { ctx, m, h } = duel(holder(k), 1);
      afterWound(ctx, m, h, h.body);
      expect(h.ails, `${k}: no wound, no harm`).toBeUndefined();
      afterWound(ctx, m, h, h.body + 1);
      expect(h.ails?.[ail], k).toBeDefined();
    }
    const rob = duel(holder('rob'), 1);
    rob.h.gold = 1000;
    afterWound(rob.ctx, rob.m, rob.h, 99);
    expect(rob.h.gold).toBe(1000 - rule(rob.m.type, 'rob'));
    const pil = duel(holder('pilfer'), 1);
    pil.h.draughts = 1;
    afterWound(pil.ctx, pil.m, pil.h, 99);
    expect(pil.h.draughts).toBe(0);
    const leech = duel(holder('leech'), 1);
    leech.m.body = 1;
    leech.m.maxBody = 9;
    afterWound(leech.ctx, leech.m, leech.h, 99);
    expect(leech.m.body).toBe(1 + rule(leech.m.type, 'leech'));
    const tide = duel(holder('tide'), 1);
    const was = tide.s.dread;
    afterWound(tide.ctx, tide.m, tide.h, 99);
    expect(tide.s.dread).toBe(was + rule(tide.m.type, 'tide'));
    const root = duel(holder('root'), 1);
    afterWound(root.ctx, root.m, root.h, 99);
    expect(root.h.webbed).toBe(root.s.round + 1);
    const fin = duel(holder('finish'), 1);
    fin.h.maxBody = 30;
    fin.h.body = rule(fin.m.type, 'finish')[0] + 20;
    afterWound(fin.ctx, fin.m, fin.h, 99);
    expect(fin.h.body).toBe(rule(fin.m.type, 'finish')[0] + 20);
    fin.h.body = rule(fin.m.type, 'finish')[0];
    afterWound(fin.ctx, fin.m, fin.h, 99);
    expect(fin.h.body).toBeLessThan(rule(fin.m.type, 'finish')[0]);
  });
});

describe('traits when it is struck or falls', () => {
  it('hide and wards lessen harm, a weakness adds to it', () => {
    const hide = duel(holder('hide')).m;
    expect(soak(hide, 9, undefined, true)).toBe(9 - rule(hide.type, 'hide'));
    expect(soak(hide, 1, undefined, true)).toBe(1);
    const ward = duel(holder('ward')).m;
    const [school, n] = rule(ward.type, 'ward');
    expect(soak(ward, n, school, false)).toBe(0);
    const weak = duel(holder('weak')).m;
    expect(soak(weak, 1, rule(weak.type, 'weak'), false)).toBe(2);
    const plain = duel('goblin').m;
    expect(soak(plain, 3, 'ember', true)).toBe(3);
  });

  it('dodge: about as often as it says, and only it draws the die', () => {
    const k = holder('dodge');
    let hits = 0;
    let missed = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const { ctx, m, h, s } = duel(k, 1, 1);
      s.rng = seed * 7919;
      m.body = m.maxBody = 99;
      m.def = 0;
      resolveAttack(ctx, { kind: 'hero', id: h.id }, { kind: 'monster', id: m.id }, 5);
      if (of(ctx.ev, 'trait').some((e) => e.trait === 'dodge')) missed++;
      else if (m.body < 99) hits++;
    }
    expect(Math.abs((missed / (missed + hits)) * 100 - rule(k, 'dodge'))).toBeLessThan(9);
  });

  it('thorns bite a hand to hand attacker who wounds it, not an archer', () => {
    for (const ranged of [false, true]) {
      const { ctx, m, h } = duel(holder('thorns'), 1);
      m.body = m.maxBody = 99;
      m.def = 0;
      h.body = h.maxBody = 50;
      resolveAttack(ctx, { kind: 'hero', id: h.id }, { kind: 'monster', id: m.id }, 12, { ranged });
      expect(m.body).toBeLessThan(99);
      expect(50 - h.body).toBe(ranged ? 0 : rule(m.type, 'thorns'));
    }
  });

  it('split shares its Body with a twin, twice at most', () => {
    const { ctx, m, s } = duel(holder('split'), 2);
    m.body = m.maxBody = 40;
    const count = () => s.monsters.filter((o) => o.alive && o.type === m.type).length;
    damageMonster(ctx, m, 1, 'hazard');
    expect(count()).toBe(2);
    const twin = s.monsters.find((o) => o.alive && o !== m && o.type === m.type)!;
    expect(m.body + twin.body).toBe(39);
    damageMonster(ctx, m, 1, 'hazard');
    damageMonster(ctx, m, 1, 'hazard');
    damageMonster(ctx, twin, 1, 'hazard');
    expect(count()).toBe(3);
  });

  it('slip takes it away from the hero, once a round', () => {
    const { ctx, m, h } = duel(holder('slip'), 1);
    m.body = m.maxBody = 40;
    damageMonster(ctx, m, 1, 'hazard');
    expect(of(ctx.ev, 'blink')).toHaveLength(1);
    expect(Math.max(Math.abs(m.x - h.x), Math.abs(m.y - h.y))).toBeGreaterThan(1);
  });

  it('second: it gets up once', () => {
    const { ctx, m } = duel(holder('second'), 1);
    damageMonster(ctx, m, 99, 'hazard');
    expect(m.alive).toBe(true);
    expect(m.body).toBe(Math.min(m.maxBody, rule(m.type, 'second')));
    damageMonster(ctx, m, 99, 'hazard');
    expect(m.alive).toBe(false);
  });

  it('death: burst, brood, ground and curse', () => {
    const burst = duel(holder('burst'), 1);
    burst.h.body = burst.h.maxBody = 50;
    slay(burst.ctx, burst.m, burst.h.id, false);
    expect(50 - burst.h.body).toBe(rule(burst.m.type, 'burst')[0]);
    const brood = duel(holder('brood'), 1);
    slay(brood.ctx, brood.m, brood.h.id, false);
    expect(of(brood.ctx.ev, 'spawn')).toHaveLength(rule(brood.m.type, 'brood')[1]);
    const leaves = duel(holder('leaves'), 1);
    slay(leaves.ctx, leaves.m, leaves.h.id, false);
    expect(terrainAt(leaves.s, leaves.m.x, leaves.m.y)).toBe(rule(leaves.m.type, 'leaves'));
    const curse = duel(holder('curse'), 1);
    slay(curse.ctx, curse.m, curse.h.id, false);
    expect(curse.h.ails?.[rule(curse.m.type, 'curse')[0]]).toBeDefined();
  });

  it('trail and wings', () => {
    const { ctx, m, run } = duel(holder('trail'), 3);
    leaveTrail(ctx, m, run[1][1] * ctx.b.w + run[1][0]);
    expect(terrainAt(ctx.s, ...run[1])).toBe(rule(m.type, 'trail'));
    expect(skims(ctx, duel(holder('flies')).m, run[1][1] * ctx.b.w + run[1][0])).toBe(true);
    expect(skims(ctx, m, run[1][1] * ctx.b.w + run[1][0])).toBe(Boolean(MONSTERS[m.type].traits!.flies));
  });
});

describe('ailments', () => {
  it('poison bites its number of rounds, a stat ailment holds for AIL_ROUNDS hero turns', () => {
    const { ctx, h, s } = duel('goblin', 2);
    s.phase = 'heroes';
    h.body = h.maxBody = 20;
    const stats = () => ({ attack: heroAtk(h), defence: heroDef(h), speed: heroSpeed(h) });
    const base = stats();
    setAil(ctx, h, 'poison', 1, 3);
    setAil(ctx, h, 'weak', 1, AIL_ROUNDS);
    setAil(ctx, h, 'sunder', 99, AIL_ROUNDS);
    setAil(ctx, h, 'slow', 99, AIL_ROUNDS);
    let held = 0;
    for (let i = 0; i < 6; i++) {
      ailRound(ctx);
      if (h.ails?.weak) {
        held++;
        const st = stats();
        expect(st.attack).toBe(Math.max(1, base.attack - 1));
        expect(st.defence).toBe(0);
        expect(st.speed).toBe(1);
      }
    }
    expect(20 - h.body).toBe(3);
    expect(held).toBe(AIL_ROUNDS);
    expect(h.ails).toBeUndefined();
    expect(stats()).toEqual(base);
  });

  it('water puts a burning hero out', () => {
    const { ctx, h, s } = duel('goblin', 2);
    s.phase = 'heroes';
    setAil(ctx, h, 'burn', 1, 3);
    s.terrain[h.y * ctx.b.w + h.x] = terrainCode('water');
    const was = h.body;
    ailRound(ctx);
    expect(h.body).toBe(was);
    expect(h.ails).toBeUndefined();
  });
});

describe('signature moves', () => {
  it.each(CREATURE_IDS.filter((id) => CREATURE_RULES[id].signature))('%s uses its own', (id) => {
    const { ctx, m, h, s } = duel(id, Math.min(2, MONSTERS[id].signature!.range));
    h.body = h.maxBody = 60;
    h.mind = 6;
    m.body = Math.max(1, m.maxBody - 3);
    const before = JSON.stringify({ ...s, rng: 0 });
    expect(traitTurn(ctx, m)).toBe(true);
    expect(of(ctx.ev, 'signature')).toHaveLength(1);
    expect(ctx.ev.length, 'it does something').toBeGreaterThan(1);
    expect(JSON.stringify({ ...s, rng: 0 })).not.toBe(before);
    // and rests before it comes again
    ctx.ev.length = 0;
    s.round += 1;
    if (MONSTERS[id].signature!.every > 1) {
      traitTurn(ctx, m);
      expect(of(ctx.ev, 'signature')).toHaveLength(0);
    }
  });
});

describe('fights', () => {
  it('every creature plays eight rounds against the company without breaking the state', () => {
    for (const id of CREATURE_IDS) {
      const start = sandbox(ASHGATE, 3, { quietEvents: true });
      const [x, y] = lane(start, 3)[2];
      const m: MonsterState = revive(start, start.monsters[0].id, x, y);
      const def = MONSTERS[id];
      Object.assign(m, { type: id, body: def.body, maxBody: def.body, atk: def.atk, def: def.def, mind: def.mind, aware: true, lurking: false });
      let s = start;
      for (const h of s.heroes) h.body = h.maxBody = 40;
      for (let r = 0; r < 8 && s.phase === 'heroes'; r++) s = endRound(s).state;
      const b = boardOfState(s);
      const taken = new Set<number>();
      for (const o of [...s.monsters.filter((o) => o.alive && !o.lurking), ...s.heroes.filter(onBoard)]) {
        const i = o.y * b.w + o.x;
        expect(b.region[i], `${id}: off the board`).toBeGreaterThanOrEqual(0);
        expect(taken.has(i), `${id}: two on tile ${i}`).toBe(false);
        taken.add(i);
      }
      for (const o of s.monsters) expect(o.body <= o.maxBody && (o.alive ? o.body > 0 : true), `${id}: body`).toBe(true);
    }
  }, 60_000);
});
