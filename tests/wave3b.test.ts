import { describe, expect, it } from 'vitest';
import {
  DIFFICULTY_DEFS,
  MAX_WOUNDS,
  MUTATOR_DEFS,
  rewardMultiplier,
  WOUND_HEAL_COST,
} from '../src/content/difficulty';
import { DREAD } from '../src/content/dread';
import { HEROES } from '../src/content/heroes';
import { buyMerchantOffer, merchantStock } from '../src/content/delve/merchant';
import { DELVE_BOSSES, DELVE_GEN, delveId, delveObjective } from '../src/content/delve/spec';
import { MONSTERS } from '../src/content/monsters';
import { questById } from '../src/content/quests';
import { CACHE_POOL, cachePoolFor, chapterGoldScale, scaleTreasureGold } from '../src/content/treasure';
import { SPELLS } from '../src/content/spells';
import { validateQuest } from '../src/engine/validate';
import { boardOf } from '../src/engine/board';
import { canHealWound, finishQuest, forgeUpgrade, healWound, newCampaign } from '../src/engine/campaign';
import { FOCUS_FORGE_COST, RUNE_FORGE_COST, buy, canForge, tradeInRefund } from '../src/engine/gear';
import { spellDice } from '../src/engine/growth';
import { heroAtk, heroDef } from '../src/engine/queries';
import { runEnemyPhase } from '../src/engine/ai';
import { playEvent, tideRound } from '../src/engine/tide';
import { computeVisible } from '../src/engine/los';
import { createGame } from '../src/engine/state';

describe('Wave 3B: difficulty modes', () => {
  it('story mode boosts maxBody, gives a free draught when empty, slows dread, and reduces reward', () => {
    const camp = newCampaign(undefined, 'story');
    expect(camp.difficulty).toBe('story');
    const q = questById('lanterns');
    const party = camp.party.map((h) => ({ ...h, draughts: 0 }));
    const s = createGame(q, party, 11, { difficulty: 'story' });
    expect(s.difficulty).toBe('story');
    for (const h of s.heroes) {
      expect(h.maxBody).toBe(HEROES[h.cls].body + 2);
      expect(h.body).toBe(h.maxBody);
      expect(h.draughts).toBe(1);
    }
    expect(rewardMultiplier('story')).toBeCloseTo(DIFFICULTY_DEFS.story.rewardMult);

    // Dread advances only on even rounds (roundFrom=2, dreadEvery=2)
    s.round = 2;
    s.dread = 0;
    tideRound({ s, b: boardOf(q), q, ev: [] });
    expect(s.dread).toBe(DREAD.round);
    s.round = 3;
    s.dread = 0;
    tideRound({ s, b: boardOf(q), q, ev: [] });
    expect(s.dread).toBe(0);
    s.round = 4;
    s.dread = 0;
    tideRound({ s, b: boardOf(q), q, ev: [] });
    expect(s.dread).toBe(DREAD.round);
  });

  it('standard mode leaves difficulty omitted and reward multiplier at 1', () => {
    const camp = newCampaign();
    expect(camp.difficulty).toBeUndefined();
    const s = createGame(questById('lanterns'), camp.party, 11);
    expect(s.difficulty).toBeUndefined();
    expect(s.mutators).toBeUndefined();
    expect(s.dread).toBe(0);
    expect(rewardMultiplier('standard')).toBe(1);
  });

  it('grimdark starts at dread 2, scales reward +25%, applies wounds on fall, and heals wounds for gold', () => {
    const camp = newCampaign(undefined, 'grimdark');
    const q = questById('lanterns');
    const s = createGame(q, camp.party, 11, { difficulty: 'grimdark' });
    expect(s.difficulty).toBe('grimdark');
    expect(s.dread).toBe(2);
    expect(DIFFICULTY_DEFS.grimdark.allowUndo).toBe(false);

    // Simulate win with one fallen hero
    s.phase = 'won';
    const fallenHero = s.heroes[0];
    fallenHero.alive = false;
    const after = finishQuest(camp, s, 400);
    // 400 * 1.25 = 500 split among 3 survivors -> 166 each
    const survivorGold = Math.floor(Math.round(400 * 1.25) / 3);
    expect(after.party.find((h) => h.cls !== fallenHero.cls)!.gold).toBe(survivorGold);
    const wounded = after.party.find((h) => h.cls === fallenHero.cls)!;
    expect(wounded.wounds).toBe(1);

    // Wound reduces starting maxBody in next quest
    const s2 = createGame(q, after.party, 12, { difficulty: 'grimdark' });
    expect(s2.heroes.find((h) => h.cls === fallenHero.cls)!.maxBody).toBe(HEROES[fallenHero.cls].body - 1);

    // Wounds cap at MAX_WOUNDS
    s2.phase = 'won';
    s2.heroes[0].alive = false;
    const after2 = finishQuest(after, s2, 400);
    const w2 = after2.party.find((h) => h.cls === fallenHero.cls)!;
    expect(w2.wounds).toBe(MAX_WOUNDS);

    // Too poor to heal when gold=0
    expect(canHealWound(w2)).toBe('shop.tooPoor');
    const richParty = after2.party.map((h) => (h.cls === fallenHero.cls ? { ...h, gold: WOUND_HEAL_COST + 20 } : h));
    const richCamp = { ...after2, party: richParty };
    const healed = healWound(richCamp, fallenHero.cls);
    const hw = healed.party.find((h) => h.cls === fallenHero.cls)!;
    expect(hw.gold).toBe(20);
    expect(hw.wounds).toBe(MAX_WOUNDS - 1);

    // No wounds error when healthy
    const healthy = healed.party.find((h) => h.cls !== fallenHero.cls)!;
    expect(canHealWound(healthy)).toBe('shop.noWounds');
  });
});

describe('Wave 3B: delve mutators', () => {
  it('stacks reward multipliers cleanly across difficulty and mutators', () => {
    expect(rewardMultiplier('grimdark', ['darker_vaults', 'rising_tide', 'elite_patrols'])).toBeCloseTo(1.25 + 0.15 + 0.15 + 0.2);
    expect(rewardMultiplier('standard', ['darker_vaults', 'darker_vaults'])).toBeCloseTo(1 + MUTATOR_DEFS.darker_vaults.rewardBonus);
  });

  it('darker_vaults caps vision radius to 5 tiles and disables full-room auto-light', () => {
    const q = questById('cinders');
    const b = boardOf(q);
    const s = createGame(q, newCampaign().party, 5, { mutators: ['darker_vaults'] });
    const h = s.heroes[0];
    // Move all heroes to one corner of a room/corridor so we can test distance cap accurately
    for (const hh of s.heroes) {
      hh.x = h.x;
      hh.y = h.y;
    }
    const vis = computeVisible(b, s);
    for (let i = 0; i < vis.length; i++) {
      if (!vis[i]) continue;
      const dist = Math.max(Math.abs((i % b.w) - h.x), Math.abs(Math.floor(i / b.w) - h.y));
      expect(dist).toBeLessThanOrEqual(MUTATOR_DEFS.darker_vaults.visionRange!);
    }
  });

  it('rising_tide accelerates dread gain by +1 and spawns wanderers every 4 rounds', () => {
    const q = questById('lanterns');
    const b = boardOf(q);
    const s = createGame(q, newCampaign().party, 7, { mutators: ['rising_tide'] });
    s.round = 2;
    s.dread = 0;
    tideRound({ s, b, q, ev: [] });
    expect(s.dread).toBe(DREAD.round + 1);

    // At high dread (level >= 2), round 4 spawns a tide wanderer
    s.round = 4;
    s.dread = 12;
    const before = s.monsters.length;
    tideRound({ s, b, q, ev: [] });
    expect(s.monsters.length).toBe(before + 1);
  });

  it('elite_patrols guarantees at least 2 non-boss elites on multi-monster non-tutorial quests', () => {
    const q = questById('lanterns');
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = createGame(q, newCampaign().party, seed, { mutators: ['elite_patrols'] });
      const elites = s.monsters.filter((m) => !m.boss && m.elite);
      expect(elites.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('Wave 3B-2: Deep Vaults expansion', () => {
  it('has moved DELVE_GEN on and includes graveyard, sunken, and ruin biomes', () => {
    expect(DELVE_GEN).toBeGreaterThanOrEqual(4);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const q = questById(delveId({ size: 'long', floors: 3, floor: 0, seed }));
      seen.add(q.biome);
      expect(validateQuest(q), q.id).toEqual([]);
    }
    expect(seen.has('graveyard')).toBe(true);
    expect(seen.has('sunken')).toBe(true);
    expect(seen.has('ruin')).toBe(true);
  });

  it('rotates Delve final-floor bosses while keeping id deep_warden', () => {
    const bossNames = new Set<string>();
    // one seed after the other walks the whole list
    for (let seed = 1; seed <= DELVE_BOSSES.length; seed++) {
      const q = questById(delveId({ size: 'long', floors: 2, floor: 1, seed }));
      const boss = q.monsters.find((m) => m.boss)!;
      expect(boss.id).toBe('deep_warden');
      expect(boss.name).toBeDefined();
      bossNames.add(boss.name!);
      expect(validateQuest(q), q.id).toEqual([]);
    }
    expect(bossNames.size).toBe(DELVE_BOSSES.length);
  });

  it('rotates valid objectives on middle Delve floors (seal, retrieve, rescue, escape)', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const spec = { size: 'long' as const, floors: 3, floor: 1, seed };
      const q = questById(delveId(spec));
      expect(validateQuest(q), q.id).toEqual([]);
      kinds.add(q.objective.kind);
      expect(['seal', 'retrieve', 'rescue', 'escape']).toContain(delveObjective(spec));
    }
    expect(kinds.has('seal')).toBe(true);
    expect(kinds.has('retrieve')).toBe(true);
    expect(kinds.has('rescue')).toBe(true);
    expect(kinds.has('escape')).toBe(true);
  });

  it('scales enemy stats on deeper floors and validates lever/portcullis & chasm/bridge setpieces', () => {
    let scaled = 0;
    let levers = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const q = questById(delveId({ size: 'vast', floors: 4, floor: 3, seed }));
      expect(validateQuest(q), q.id).toEqual([]);
      for (const m of q.monsters) {
        if (m.boss) continue;
        const base = MONSTERS[m.type];
        if ((m.body ?? base.body) > base.body || (m.atk ?? base.atk) > base.atk || (m.def ?? base.def) > base.def) scaled++;
      }
      if ((q.pieces ?? []).some((p) => p.type === 'lever')) levers++;
    }
    expect(scaled).toBeGreaterThan(0);
    expect(levers).toBeGreaterThan(0);
  });

  it('merchantStock is deterministic, discounted, includes draught, and buyMerchantOffer updates gold & inventory', () => {
    const id = delveId({ size: 'long', floors: 3, floor: 1, seed: 42 });
    const stockA = merchantStock(id);
    const stockB = merchantStock(id);
    expect(stockA).toEqual(stockB);
    expect(stockA.length).toBe(4);
    expect(stockA[0].item).toBe('draught');
    for (const offer of stockA) {
      expect(offer.price).toBeLessThan(offer.basePrice);
    }

    const camp = newCampaign();
    const rich = {
      ...camp,
      party: camp.party.map((h) => (h.cls === 'sellsword' ? { ...h, gold: 200, draughts: 0 } : h)),
    };
    const after = buyMerchantOffer(rich, 'sellsword', stockA[0]);
    const ss = after.party.find((h) => h.cls === 'sellsword')!;
    expect(ss.gold).toBe(200 - stockA[0].price);
    expect(ss.draughts).toBe(1);
  });
});

describe('Wave 3B-3: gold sinks, treasure scaling, boss signatures, mini-bosses & biome events', () => {
  it('supports +1 weapon/armour runes, trade-in refund, and caster arcane focus', () => {
    const camp = newCampaign();
    const funded = {
      ...camp,
      party: camp.party.map((h) =>
        h.cls === 'sellsword'
          ? { ...h, gold: 1200, equipment: { ...h.equipment, weapon: 'broadsword' as const, body: 'chain_mail' as const } }
          : h.cls === 'arcanist'
            ? { ...h, gold: 500 }
            : h
      ),
    };
    const ss0 = funded.party.find((h) => h.cls === 'sellsword')!;
    const baseAtk = heroAtk(ss0);
    const baseDef = heroDef(ss0);
    expect(canForge(ss0, 'focus')).toBe('shop.forbidden');

    let next = forgeUpgrade(funded, 'sellsword', 'weaponRune');
    next = forgeUpgrade(next, 'sellsword', 'armorRune');
    const ss1 = next.party.find((h) => h.cls === 'sellsword')!;
    expect(ss1.gold).toBe(1200 - 2 * RUNE_FORGE_COST);
    expect(heroAtk(ss1)).toBe(baseAtk + 1);
    expect(heroDef(ss1)).toBe(baseDef + 1);
    expect(canForge(ss1, 'weaponRune')).toBe('shop.owned');
    expect(tradeInRefund(ss1, 'war_axe')).toBeGreaterThanOrEqual(Math.floor(RUNE_FORGE_COST / 2));

    const replaced = buy({ ...ss1, gold: 1000 }, 'war_axe');
    expect(replaced.equipment.weaponRune).toBeUndefined();

    const arcCamp = forgeUpgrade(next, 'arcanist', 'focus');
    const arc = arcCamp.party.find((h) => h.cls === 'arcanist')!;
    expect(arc.gold).toBe(500 - FOCUS_FORGE_COST);
    const s = createGame(questById('lanterns'), arcCamp.party, 1);
    const hArc = s.heroes.find((h) => h.id === 'arcanist')!;
    expect(spellDice(hArc, SPELLS.cinder_bolt)).toBe(SPELLS.cinder_bolt.dice! + 1);
  });

  it('scales treasure gold and cache pool by quest chapter order', () => {
    expect(chapterGoldScale(1)).toBe(1);
    expect(chapterGoldScale(2)).toBe(1);
    expect(chapterGoldScale(3)).toBe(1.25);
    expect(chapterGoldScale(5)).toBe(1.5);
    expect(chapterGoldScale(7)).toBe(1.75);
    expect(scaleTreasureGold(40, 5)).toBe(60);
    expect(cachePoolFor(4)).toEqual(CACHE_POOL);
    expect(cachePoolFor(5)).toContain('war_axe');
    expect(cachePoolFor(5)).toContain('plate');
  });

  it('adds valid mini-bosses to Quests 2-4', () => {
    for (const [qid, bossId] of [
      ['bellfield', 'bellringer'],
      ['cartographer', 'vaultkeeper'],
      ['galleries', 'gorgath'],
    ] as const) {
      const q = questById(qid);
      expect(validateQuest(q), qid).toEqual([]);
      const boss = q.monsters.find((m) => m.id === bossId);
      expect(boss?.boss).toBe(true);
    }
  });

  it('triggers telegraphed boss signature ability on cooldown without skipping boss turn', () => {
    const q = questById('bellfield');
    const s = createGame(q, newCampaign().party, 3);
    const boss = s.monsters.find((m) => m.boss)!;
    boss.aware = true;
    boss.phase = 2;
    s.round = 4;
    // Place hero within 4 tiles and in sight of boss
    const h = s.heroes[0];
    h.x = boss.x - 1;
    h.y = boss.y;
    const ev: any[] = [];
    runEnemyPhase({ s, b: boardOf(q), q, ev });
    expect(boss.sigRound).toBe(4);
    expect(ev.some((e) => e.t === 'vents' || e.t === 'masonry')).toBe(true);

    // Next round (round 5) should still be on 3-round cooldown
    s.round = 5;
    const ev2: any[] = [];
    runEnemyPhase({ s, b: boardOf(q), q, ev: ev2 });
    expect(boss.sigRound).toBe(4);
  });

  it('applies distinct secondary effects for biome event cards', () => {
    const q = questById('bellfield');
    const b = boardOf(q);

    // collapse: +1 dread
    const s1 = createGame(q, newCampaign().party, 11);
    s1.dread = 0;
    playEvent({ s: s1, b, q, ev: [] }, 'collapse');
    expect(s1.dread).toBe(1);

    // rockfall: marks masonry under a hero
    const s2 = createGame(q, newCampaign().party, 11);
    const ev2: any[] = [];
    playEvent({ s: s2, b, q, ev: ev2 }, 'rockfall');
    expect(s2.masonry.length).toBeGreaterThanOrEqual(1);
    expect(ev2.some((e) => e.t === 'masonry')).toBe(true);

    // echoes: wakes nearest unaware non-lurking monster
    const s3 = createGame(q, newCampaign().party, 11);
    for (const m of s3.monsters) {
      m.aware = false;
      m.lurking = false;
    }
    playEvent({ s: s3, b, q, ev: [] }, 'echoes');
    expect(s3.monsters.filter((m) => m.aware).length).toBe(1);

    // quake: strips 1 ward from heroes
    const s4 = createGame(q, newCampaign().party, 11);
    s4.heroes[0].ward = 2;
    playEvent({ s: s4, b, q, ev: [] }, 'quake');
    expect(s4.heroes[0].ward).toBe(1);

    // restless_graves: stirs nearby lurking ghouls
    const s5 = createGame(q, newCampaign().party, 11);
    const ghoul = s5.monsters.find((m) => m.type === 'ghoul')!;
    ghoul.lurking = true;
    ghoul.aware = false;
    ghoul.x = s5.heroes[0].x + 2;
    ghoul.y = s5.heroes[0].y;
    const ev5: any[] = [];
    playEvent({ s: s5, b, q, ev: ev5 }, 'restless_graves');
    expect(ghoul.lurking).toBe(false);
    expect(ghoul.aware).toBe(true);
    expect(ev5.some((e) => e.t === 'lurk' && e.id === ghoul.id)).toBe(true);
  });
});
