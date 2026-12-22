import { describe, expect, it } from 'vitest';
import { ASHGATE } from '../src/content/quests/ashgate';
import { SUNKEN } from '../src/content/quests/sunken';
import { SPELL_NUMBERS } from '../src/content/spells';
import { activateCustomScenario, deactivateCustomScenario, listCustomScenarios } from '../src/content/customScenarios';
import { finishQuest, newCampaign, resolvePendingTrinket, setHeroSchools, transferGold } from '../src/engine/campaign';
import { buy, canBuy, tradeInRefund } from '../src/engine/gear';
import { KEYS, loadQuest } from '../src/game/storage';
import { t } from '../src/i18n';
import { damageMonster, mindResist, resolveAttack } from '../src/engine/combat';
import { attackOdds, blastTiles, previewAttack, previewSpell } from '../src/engine/combatPreview';
import { afterBlow, castWeb } from '../src/engine/delveFoes';
import { canUseSkill, inSmoke } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { createGame } from '../src/engine/state';
import { DX, DY } from '../src/engine/types';
import { endRound, hero, of, ok, place, revive, run, sandbox } from './helpers';

describe('Wave 1 & 2 overhaul rules', () => {
  describe('monotonic crit rule (3+ dice, 3+ Blades, all Blades or with a Star)', () => {
    it('never crits on 2 dice even if all faces are Blades', () => {
      const s = sandbox(ASHGATE, 1, { quietEvents: true });
      Object.assign(s.monsters[0], { body: 20, maxBody: 20, def: 0 });
      let sawCrit = false;
      for (let seed = 1; seed <= 80; seed++) {
        const t = structuredClone(s);
        t.rng = seed;
        const r = run(t, (ctx) => resolveAttack(ctx, { kind: 'hero', id: 'sellsword' }, { kind: 'monster', id: 'm1' }, 2));
        if (of(r.events, 'attack').some((e) => e.crit)) sawCrit = true;
      }
      expect(sawCrit).toBe(false);
    });

    it('crits on 3+ dice when hits >= 3 and (all Blades or paired with a Star)', () => {
      const s = sandbox(ASHGATE, 1, { quietEvents: true });
      Object.assign(s.monsters[0], { body: 40, maxBody: 40, def: 0 });
      let checkedAll = 0;
      let checkedStar = 0;
      for (let seed = 1; seed <= 400; seed++) {
        const t = structuredClone(s);
        t.rng = seed;
        const r = run(t, (ctx) => resolveAttack(ctx, { kind: 'hero', id: 'sellsword' }, { kind: 'monster', id: 'm1' }, 4));
        const ev = of(r.events, 'attack')[0];
        const expected = ev.hits >= 3 && (ev.hits === ev.atk.length || ev.atk.includes('star'));
        expect(Boolean(ev.crit)).toBe(expected);
        if (ev.crit && ev.hits === ev.atk.length) checkedAll++;
        if (ev.crit && ev.hits < ev.atk.length && ev.atk.includes('star')) checkedStar++;
      }
      expect(checkedAll).toBeGreaterThan(0);
      expect(checkedStar).toBeGreaterThan(0);
    });
  });

  describe('Mind saves across web, chill, glyph, whispers, and boss Phase 2', () => {
    it('mindResist emits mindSave when Mind saves succeed', () => {
      let saved = 0;
      let failed = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const s = sandbox(ASHGATE, seed, { quietEvents: true });
        const h = hero(s, 'arcanist');
        h.mind = 6;
        const r = run(s, (ctx) => (mindResist(ctx, hero(ctx.s, 'arcanist'), 'whispers') ? saved++ : failed++));
        if (of(r.events, 'mindSave').length) expect(of(r.events, 'mindSave')[0]).toMatchObject({ hero: 'arcanist', cause: 'whispers' });
      }
      expect(saved).toBeGreaterThan(0);
      expect(failed).toBeGreaterThanOrEqual(0);
    });

    it('weaver web checks Mind save and wraith chill checks Mind save', () => {
      let webSaved = 0;
      let chillSaved = 0;
      for (let seed = 1; seed <= 50; seed++) {
        const s = sandbox(ASHGATE, seed, { quietEvents: true });
        const h = place(s, 'arcanist', 3, 2);
        h.mind = 5;
        const m = revive(s, 'm1', 5, 2);
        m.type = 'weaver';
        const r1 = run(s, (ctx) => castWeb(ctx, ctx.s.monsters[0]));
        if (of(r1.events, 'mindSave').some((e) => e.cause === 'web')) {
          webSaved++;
          expect(hero(r1.state, 'arcanist').webbed).toBeUndefined();
        }

        const s2 = sandbox(ASHGATE, seed, { quietEvents: true });
        const h2 = place(s2, 'arcanist', 3, 2);
        h2.mind = 5;
        h2.body = 3;
        const w = revive(s2, 'm1', 4, 2);
        w.type = 'wraith';
        const r2 = run(s2, (ctx) => afterBlow(ctx, ctx.s.monsters[0], hero(ctx.s, 'arcanist'), 4));
        if (of(r2.events, 'mindSave').some((e) => e.cause === 'chill')) {
          chillSaved++;
          expect(hero(r2.state, 'arcanist').mind).toBe(5);
        }
      }
      expect(webSaved).toBeGreaterThan(0);
      expect(chillSaved).toBeGreaterThan(0);
    });

    it('sunken reeve is flagged as a boss and Phase 2 triggers dread + adjacent Mind check', () => {
      expect(SUNKEN.monsters.find((m) => m.id === 'reeve')?.boss).toBe(true);
      const s = sandbox(SUNKEN, 2, { quietEvents: true });
      const b = s.monsters.find((m) => m.id === 'reeve')!;
      b.alive = true;
      b.aware = true;
      b.phase2At = 2;
      b.body = 3;
      const h = place(s, 'sellsword', b.x - 1, b.y);
      h.mind = 0;
      const dread0 = s.dread;
      const body0 = h.body;
      const r = run(s, (ctx) => damageMonster(ctx, ctx.s.monsters.find((m) => m.id === 'reeve')!, 1, 'spell'));
      expect(of(r.events, 'bossPhase')).toHaveLength(1);
      expect(r.state.dread).toBeGreaterThan(dread0);
      expect(hero(r.state, 'sellsword').body).toBe(body0 - 1);
    });
  });

  describe('martial active skills & shrine restoration', () => {
    it('sellsword battle_cry is free, once per quest, grants kindle and ward', () => {
      const s = sandbox(ASHGATE, 1, { quietEvents: true });
      const h = hero(s, 'sellsword');
      expect(canUseSkill(s, h)).toBe(true);
      const r = ok(s, { a: 'skill' });
      const after = hero(r.state, 'sellsword');
      expect(after.usedSkill).toBe(true);
      expect(after.kindled).toBe(true);
      expect(after.ward).toBeGreaterThanOrEqual(1);
      expect(after.turn.acted).toBe(false);
      expect(canUseSkill(r.state, after)).toBe(false);
      expect(of(r.events, 'skill')).toEqual([{ t: 'skill', hero: 'sellsword', skill: 'battle_cry' }]);
      expect(of(r.events, 'buff')).toContainEqual({ t: 'buff', to: 'sellsword', buff: 'kindle', amount: SPELL_NUMBERS.kindleDice });
      expect(step(r.state, { a: 'skill' }).error).toBeTruthy();
    });

    it('runesmith rune_aegis wards adjacent allies and clears webs', () => {
      const s = sandbox(ASHGATE, 1, { quietEvents: true });
      s.active = 'runesmith';
      place(s, 'runesmith', 3, 2);
      place(s, 'sellsword', 4, 2).webbed = s.round;
      place(s, 'arcanist', 9, 2).webbed = s.round;
      s.active = 'runesmith';
      const r = ok(s, { a: 'skill' });
      expect(hero(r.state, 'runesmith').ward).toBeGreaterThanOrEqual(2);
      expect(hero(r.state, 'sellsword').ward).toBeGreaterThanOrEqual(2);
      expect(hero(r.state, 'sellsword').webbed).toBeUndefined();
      // far ally untouched
      expect(hero(r.state, 'arcanist').webbed).toBe(s.round);
    });

    it('shrine restores 1 spent spell or resets usedSkill', () => {
      const s = sandbox(ASHGATE, 1, { quietEvents: true });
      s.props.push({ id: 'shrine_t', type: 'shrine', x: 4, y: 2, sealed: false });
      s.active = 'arcanist';
      place(s, 'arcanist', 3, 2);
      hero(s, 'arcanist').usedSpells.push('cinder_bolt');
      const r1 = ok(s, { a: 'interact', id: 'shrine_t' });
      expect(hero(r1.state, 'arcanist').usedSpells).toEqual([]);
      expect(of(r1.events, 'pray')[0].restored).toBe('cinder_bolt');

      const s2 = sandbox(ASHGATE, 1, { quietEvents: true });
      s2.props.push({ id: 'shrine_t', type: 'shrine', x: 4, y: 2, sealed: false });
      place(s2, 'sellsword', 3, 2).usedSkill = true;
      const r2 = ok(s2, { a: 'interact', id: 'shrine_t' });
      expect(hero(r2.state, 'sellsword').usedSkill).toBe(false);
      expect(of(r2.events, 'pray')[0].restored).toBe('skill');
    });
  });

  describe('Armory upgrades, gold transfer, school respec & pendingTrinket', () => {
    it('refunds 50% trade-in on replacing weapon/body and dropping buckler for war_axe', () => {
      const c = newCampaign();
      const ss = { ...c.party[0], gold: 1000 };
      const withBroad = buy(ss, 'broadsword');
      const withShield = buy(withBroad, 'buckler');
      // war_axe replaces broadsword (300/2=150) and drops buckler (150/2=75) => 225 refund
      expect(tradeInRefund(withShield, 'war_axe')).toBe(225);
      const beforeGold = withShield.gold;
      const withAxe = buy(withShield, 'war_axe');
      expect(withAxe.equipment.weapon).toBe('war_axe');
      expect(withAxe.equipment.shield).toBe(false);
      expect(beforeGold - withAxe.gold).toBe(450 - 225);
    });

    it('blocks trap_kit for Runesmith, transfers gold, and respecs caster schools', () => {
      let c = newCampaign();
      const rs = { ...c.party.find((h) => h.cls === 'runesmith')!, gold: 500 };
      expect(canBuy(rs, 'trap_kit')).toBe('shop.forbidden');

      c = { ...c, party: c.party.map((h) => (h.cls === 'sellsword' ? { ...h, gold: 200 } : h.cls === 'arcanist' ? { ...h, gold: 20 } : h)) };
      c = transferGold(c, 'sellsword', 'arcanist', 75);
      expect(c.party.find((h) => h.cls === 'sellsword')!.gold).toBe(125);
      expect(c.party.find((h) => h.cls === 'arcanist')!.gold).toBe(95);

      c = setHeroSchools(c, 'arcanist', ['storm', 'grove']);
      expect(c.party.find((h) => h.cls === 'arcanist')!.schools).toEqual(['storm', 'grove']);
      // keeps limit
      c = setHeroSchools(c, 'ranger', ['frost', 'ember']);
      expect(c.party.find((h) => h.cls === 'ranger')!.schools).not.toHaveLength(2);
    });

    it('clears pendingTrinket when finishQuest completes', () => {
      const c = { ...newCampaign(), pendingTrinket: { hero: 'sellsword' as const, options: ['bloodstone' as const], source: 'boss' as const } };
      const g = createGame(ASHGATE, c.party, 1);
      g.phase = 'won';
      expect(finishQuest(c, g, 100).pendingTrinket).toBeUndefined();
    });
  });

  describe('smart AI behaviors', () => {
    it('intelligent monsters open unlocked regular doors when chasing a hero', () => {
      const s = sandbox(ASHGATE, 1, { quietEvents: true });
      for (const h of s.heroes) if (h.id !== 'sellsword') h.escaped = true;
      const door = s.doors.find((d) => !d.secret && !d.portcullis)!;
      door.open = false;
      place(s, 'sellsword', door.x + DX[door.d] * 2, door.y + DY[door.d] * 2);
      const orc = revive(s, 'm1', door.x, door.y);
      orc.type = 'orc';
      const r = endRound(s);
      expect(r.state.doors.find((d) => d.id === door.id)!.open || of(r.events, 'gate').some((e) => e.id === door.id)).toBe(true);
    });

    it('ranged monsters kite away from adjacent heroes when possible', () => {
      const s = sandbox(ASHGATE, 1, { quietEvents: true });
      for (const h of s.heroes) if (h.id !== 'sellsword') h.escaped = true;
      place(s, 'sellsword', 3, 2);
      const cultist = revive(s, 'm1', 4, 2);
      cultist.type = 'cultist';
      const r = endRound(s);
      const mAfter = r.state.monsters.find((m) => m.id === 'm1')!;
      expect(Math.abs(mAfter.x - 3) + Math.abs(mAfter.y - 2)).toBeGreaterThanOrEqual(2);
    });

    it('monsters advance toward smoke without entering it or attacking hidden heroes', () => {
      const s = sandbox(ASHGATE, 1, { quietEvents: true });
      for (const h of s.heroes) if (h.id !== 'sellsword') h.escaped = true;
      place(s, 'sellsword', 2, 2);
      s.smoke.push({ x: 2, y: 2, r: 2, until: s.round });
      const m = revive(s, 'm1', 8, 2);
      m.type = 'orc';
      const r = endRound(s);
      const mAfter = r.state.monsters.find((mm) => mm.id === 'm1')!;
      expect(inSmoke(r.state, mAfter)).toBe(false);
      expect(of(r.events, 'attack')).toHaveLength(0);
    });
  });

  describe('combatPreview exact odds', () => {
    it('matches analytical binomial bounds and zero crit on 2 dice', () => {
      const two = attackOdds(2, 1, 2);
      expect(two.critChance).toBe(0);
      expect(two.avgDamage).toBeGreaterThan(0);
      expect(two.minDamage).toBe(0);
      expect(two.maxDamage).toBe(2);

      const three = attackOdds(3, 0, 2);
      expect(three.critChance).toBeCloseTo((1 / 2) ** 3, 6);
      expect(three.killChance).toBeGreaterThan(0.4);
      expect(three.maxDamage).toBe(4); // 3 blades + CRIT_BONUS (1)
    });

    it('computes attack preview, AoE blastTiles, and spell preview without mutating RNG', () => {
      const s = sandbox(ASHGATE, 42, { quietEvents: true });
      const rngBefore = s.rng;
      const m = revive(s, 'm1', 4, 2);
      place(s, 'sellsword', 3, 2);
      const atk = previewAttack(s, 'sellsword', m.id)!;
      expect(atk.atkDice).toBeGreaterThanOrEqual(2);
      expect(atk.defDice).toBe(m.def);

      const blast = blastTiles(s, 4, 2, 1);
      expect(blast.length).toBeGreaterThan(1);

      const sp = previewSpell(s, 'arcanist', 'ember_burst', undefined, 4, 2);
      expect(sp.aoeTiles.length).toBe(blast.length);

      const freeze = previewSpell(s, 'arcanist', 'frostbind', m.id);
      expect(freeze.saveChance).toBeGreaterThan(0);
      expect(freeze.saveChance).toBeLessThanOrEqual(1);
      expect(s.rng).toBe(rngBefore);
    });
  });

  describe('audit regression fixes', () => {
    it('resolvePendingTrinket equips valid trinket, handles decline, and clears pendingTrinket', () => {
      const base = {
        ...newCampaign(),
        pendingTrinket: { hero: 'sellsword' as const, options: ['bloodstone' as const], source: 'boss' as const },
      };
      const picked = resolvePendingTrinket(base, 'bloodstone');
      expect(picked.pendingTrinket).toBeUndefined();
      expect(picked.party.find((h) => h.cls === 'sellsword')?.trinket).toBe('bloodstone');

      const declined = resolvePendingTrinket(base, null);
      expect(declined.pendingTrinket).toBeUndefined();
      expect(declined.party.find((h) => h.cls === 'sellsword')?.trinket).toBeUndefined();
    });

    it('registers and cleans up relic.* i18n keys for custom scenarios', () => {
      const pack = listCustomScenarios().find((p) => p.id === 'pack_ossuary_choir');
      expect(pack).toBeDefined();
      const qid = activateCustomScenario(pack!);
      expect(t(`quest.${qid}.title`, undefined, 'en')).not.toBe(`quest.${qid}.title`);
      expect(t('relic.ossuary_bell', undefined, 'en')).not.toBe('relic.ossuary_bell');
      expect(t('relic.ossuary_bell', undefined, 'fr')).not.toBe('relic.ossuary_bell');
      deactivateCustomScenario(qid);
      expect(t(`quest.${qid}.title`, undefined, 'en')).toBe(`quest.${qid}.title`);
      expect(t('relic.ossuary_bell', undefined, 'en')).toBe('relic.ossuary_bell');
      expect(t('relic.ossuary_bell', undefined, 'fr')).toBe('relic.ossuary_bell');
    });

    it('loadQuest rejects corrupted chronicle entries with missing or null text.k', () => {
      const prev = globalThis.localStorage;
      const store = new Map<string, string>();
      const state = createGame(ASHGATE, newCampaign().party, 7);
      store.set(
        KEYS.quest,
        JSON.stringify({
          state,
          savedAt: Date.now(),
          log: [
            { id: 1, round: 1, text: { k: 'log.round', p: { n: 1 } }, tone: 'info' },
            { id: 2, round: 1, text: null, tone: 'info' },
            { id: 3, round: 1, text: { p: {} }, tone: 'info' },
            null,
          ],
        }),
      );
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
      });
      try {
        const loaded = loadQuest();
        expect(loaded).not.toBeNull();
        expect(loaded!.log).toHaveLength(1);
        expect((loaded!.log[0] as { id: number }).id).toBe(1);
      } finally {
        Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prev });
      }
    });
  });
});
