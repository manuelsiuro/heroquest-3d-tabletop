// What a company gains between quests: talents, runes on finds, blessings and the road.
import { describe, expect, it } from 'vitest';
import { BLESSING, BLESSING_COST, SOLD_BLESSINGS } from '../src/content/blessings';
import { DOWNED } from '../src/content/downed';
import { CLASS_TALENTS, TALENT } from '../src/content/growth';
import { FIND_IDS, FINDS } from '../src/content/finds/finds';
import { slotOf } from '../src/content/finds/powers';
import { QUESTS, questById } from '../src/content/quests';
import { ROAD, ROAD_IDS, ROAD_OPTIONS, roadOption } from '../src/content/road';
import { SKILL } from '../src/content/skills';
import { bless, canBless, companyGold, finishQuest, forgeUpgrade, learners, learnTalent, newCampaign, type Campaign } from '../src/engine/campaign';
import { damageHero } from '../src/engine/combat';
import { roundsLeft } from '../src/engine/downed';
import { heroStatParts } from '../src/engine/queries';
import { putOnFind, receiveFind, wearable } from '../src/engine/finds/carry';
import { canForge, forgeCost } from '../src/engine/gear';
import { campaignTalents } from '../src/engine/growth';
import { win } from '../src/engine/outcome';
import { heroAtk, heroDef, heroRanged } from '../src/engine/queries';
import { cannotChoose, chooseRoad, roadGold } from '../src/engine/road';
import { createGame } from '../src/engine/state';
import { en } from '../src/i18n/en';
import type { HeroClass, TalentId } from '../src/engine/types';
import { ASHGATE } from './fixtures/quests';
import { ctxOf, endRound, hero, kinds, of, ok, place, revive, sandbox } from './helpers';

const rich = (gold = 3000): Campaign => {
  const c = newCampaign();
  return { ...c, started: 7, party: c.party.map((h) => ({ ...h, gold })) };
};
const learnt = (cls: HeroClass, ...talents: TalentId[]) => {
  const s = sandbox(ASHGATE, 1, { quietEvents: true });
  hero(s, cls).talents = talents;
  return s;
};

describe('talents of the campaign', () => {
  it('one choice a hero after the third, sixth and ninth quest, each taken once and kept', () => {
    const after = (n: number): Campaign => ({ ...rich(), completed: QUESTS.slice(0, n).map((q) => q.id) });
    expect(learners(after(2))).toEqual([]);
    expect(learners(after(3))).toHaveLength(4);
    let c = after(3);
    c = learnTalent(c, 'ranger', 'keen_eye');
    expect(learners(c)).not.toContain('ranger');
    // none left to learn, and never another class's
    expect(learnTalent(c, 'ranger', 'fleetfoot')).toEqual(c);
    expect(learnTalent(c, 'arcanist', 'keen_eye').party).toEqual(c.party);
    c = { ...c, completed: after(9).completed };
    expect(campaignTalents(c.party.find((h) => h.cls === 'ranger')!, 9)).toEqual(CLASS_TALENTS.ranger.filter((x) => x !== 'keen_eye'));
    // a won quest keeps them
    const s = createGame(questById('lanterns'), c.party, 1);
    win(ctxOf(s));
    expect(finishQuest(c, s, 0).party.find((h) => h.cls === 'ranger')!.talents).toEqual(['keen_eye']);
  });

  it('Last Stand keeps the hero up once', () => {
    const s = learnt('sellsword', 'last_stand');
    const ctx = ctxOf(s);
    damageHero(ctx, hero(s, 'sellsword'), 99, 'hazard');
    expect(hero(s, 'sellsword')).toMatchObject({ alive: true, body: TALENT.standBody });
    damageHero(ctx, hero(s, 'sellsword'), 99, 'hazard');
    expect(hero(s, 'sellsword').downed).toBeDefined();
  });

  it('Vanguard, Wide Aegis and Field Medic reach the others', () => {
    let s = learnt('sellsword', 'vanguard');
    place(s, 'sellsword', 1, 1);
    place(s, 'ranger', 1, 2);
    s.active = 'sellsword';
    s = ok(s, { a: 'skill' }).state;
    expect(hero(s, 'ranger')).toMatchObject({ kindled: true, ward: TALENT.vanguardWard });

    s = learnt('runesmith', 'wide_aegis');
    place(s, 'runesmith', 1, 1);
    place(s, 'ranger', 1, 1 + TALENT.aegisReach);
    s.active = 'runesmith';
    expect(hero(ok(s, { a: 'skill' }).state, 'ranger').ward).toBe(SKILL.aegisWard);

    s = learnt('runesmith', 'field_medic');
    place(s, 'runesmith', 1, 1);
    place(s, 'ranger', 1, 2);
    damageHero(ctxOf(s), hero(s, 'ranger'), 99, 'hazard');
    s.active = 'runesmith';
    expect(hero(ok(s, { a: 'interact', id: 'ranger' }).state, 'ranger').body).toBe(DOWNED.body + TALENT.medicBody);
  });

  it('Barbed Shot and Cinder Step hurt more, Pathfinder sees traps, Ash Robe and Keen Eye add a die', () => {
    let s = learnt('ranger', 'barbed_shot');
    const m = revive(s, s.monsters[0].id, 3, 4);
    Object.assign(m, { body: 9, maxBody: 9 });
    place(s, 'ranger', 2, 2);
    expect(ok(s, { a: 'skill', target: m.id }).state.monsters.find((x) => x.id === m.id)!.body).toBe(9 - SKILL.pinDamage - TALENT.barbDamage);

    s = learnt('arcanist', 'cinder_step');
    const foe = revive(s, s.monsters[0].id, 2, 1);
    Object.assign(foe, { body: 9, maxBody: 9 });
    place(s, 'arcanist', 1, 1);
    expect(ok(s, { a: 'skill', x: 1, y: 4 }).state.monsters.find((x) => x.id === foe.id)!.body).toBe(9 - TALENT.cinderDamage);

    s = learnt('ranger', 'pathfinder');
    place(s, 'ranger', 1, 1);
    s.traps = [{ id: 't1', type: 'pit', x: 1, y: 4, found: false, spent: false }];
    hero(s, 'ranger').turn = { ...hero(s, 'ranger').turn, rolled: 6, moveLeft: 6 };
    const r = ok(s, { a: 'move', x: 1, y: 2 });
    expect(kinds(r.events)).toContain('found');
    expect(r.state.traps[0].found).toBe(true);

    const plain = hero(sandbox(ASHGATE), 'arcanist');
    expect(heroDef({ ...plain, talents: ['ash_robe'] })).toBe(heroDef(plain) + TALENT.robeDice);
    const bow = hero(sandbox(ASHGATE), 'ranger');
    expect(heroRanged({ ...bow, talents: ['keen_eye'] })).toBe(heroRanged(bow) + TALENT.eyeDice);
  });
});

describe('runes on finds', () => {
  it('a find worn in the hand takes two, dearer each time, for its bearer alone', () => {
    let c = rich();
    const h0 = structuredClone(c.party[0]);
    const blade = FIND_IDS.find((id) => slotOf(FINDS[id]) === 'weapon' && wearable(h0.cls, id))!;
    receiveFind(h0, blade);
    putOnFind(h0, blade);
    c = { ...c, party: [h0, ...c.party.slice(1)] };
    expect(h0.finds.worn.weapon).toBe(blade);
    const first = forgeCost(h0, 'weaponRune');
    c = forgeUpgrade(c, h0.cls, 'weaponRune');
    expect(heroAtk(c.party[0])).toBe(heroAtk(h0) + 1);
    expect(forgeCost(c.party[0], 'weaponRune')).toBeGreaterThan(first);
    c = forgeUpgrade(c, h0.cls, 'weaponRune');
    expect(heroAtk(c.party[0])).toBe(heroAtk(h0) + 2);
    expect(canForge(c.party[0], 'weaponRune')).toBe('shop.owned');
  });
});

describe('blessings', () => {
  it('the company pays together; one rests on it until it wins', () => {
    let c = rich(60);
    expect(canBless(c, 'vigour')).toBeNull();
    c = bless(c, 'vigour');
    expect(companyGold(c)).toBe(240 - BLESSING_COST);
    expect(canBless(c, 'vigour')).toBe('shop.owned');
    expect(bless(c, 'calm')).toBe(c);
    const s = createGame(questById('lanterns'), c.party, 1, { blessing: c.blessing });
    expect(s.heroes[0].maxBody).toBe(createGame(questById('lanterns'), c.party, 1).heroes[0].maxBody + BLESSING.body);
    // a lost quest leaves it; a won one does not
    s.phase = 'lost';
    expect(finishQuest(c, s, 0).blessing).toBe('vigour');
    s.phase = 'won';
    expect(finishQuest(c, s, 0).blessing).toBeUndefined();
  });

  it('calm holds the tide, an omen starts it, mercy gives time', () => {
    const tide = (blessing?: 'calm' | 'omen') => {
      let s = createGame(questById('lanterns'), newCampaign().party, 1, { blessing });
      for (const m of s.monsters) m.alive = m.boss;
      s.events = s.events.map(() => 0);
      const at0 = s.dread;
      const rises: number[] = [];
      for (let k = 0; k < 7; k++) {
        const r = endRound(s);
        s = r.state;
        rises.push(...of(r.events, 'dread').filter((e) => e.cause === 'round').map(() => s.round));
      }
      return { at0, rises };
    };
    expect(tide('omen').at0).toBe(BLESSING.dread);
    expect(Math.min(...tide('calm').rises)).toBe(BLESSING.calmRounds + 1);
    expect(Math.min(...tide().rises)).toBeLessThan(4);

    const down = (blessing?: 'mercy') => {
      const s = createGame(ASHGATE, newCampaign().party, 1, { blessing });
      damageHero(ctxOf(s), s.heroes[2], 99, 'hazard');
      return roundsLeft(s, s.heroes[2]);
    };
    expect(down('mercy')).toBe(down() + BLESSING.mercyRounds);
  });
});

describe('the road', () => {
  const on = (won: number, gold = 3000): Campaign => ({ ...rich(gold), completed: QUESTS.slice(0, won).map((q) => q.id) });

  it('a scene after each first victory but the last, never the same one twice', () => {
    let c = rich(0);
    const met: string[] = [];
    for (const q of QUESTS) {
      const s = createGame(q, c.party, 1);
      s.phase = 'won';
      c = finishQuest(c, s, 0);
      if (c.road) met.push(c.road);
      const again = finishQuest(c, s, 0);
      expect(again.road).toBe(c.road);
      c = chooseRoad(c, null).campaign;
      expect(c.road).toBeUndefined();
    }
    expect(met).toHaveLength(QUESTS.length - 1);
    expect(new Set(met).size).toBe(met.length);
  });

  it('every choice does what it says, takes its price, and ends the same way each time', () => {
    for (const id of ROAD_IDS)
      for (const choice of ROAD_OPTIONS) {
        const o = roadOption(id, choice);
        const seen = new Set<boolean>();
        for (let started = 1; started < 30; started++) {
          const c: Campaign = { ...on(4), started, road: id, party: on(4).party.map((h) => ({ ...h, draughts: 1 })) };
          const r = chooseRoad(c, choice);
          expect(chooseRoad(c, choice)).toEqual(r);
          seen.add(r.ok);
          const got = r.gains.reduce((n, g) => n + (g.t === 'gold' ? g.n : 0), 0);
          expect(companyGold(r.campaign)).toBe(companyGold(c) - (o.gold ? roadGold(c, o.gold) : 0) + got);
          expect(r.gains.length > 0).toBe((r.ok ? o.ok : (o.bad ?? [])).length > 0);
          expect(r.campaign.road).toBeUndefined();
        }
        expect(seen.size).toBe(o.odds === undefined ? 1 : 2);
      }
  });

  it('what the company cannot pay is refused, and there is always a scene text', () => {
    const poor: Campaign = { ...on(1, 0), road: 'toll_bridge' };
    expect(cannotChoose(poor, 'toll_bridge', 'a')).toBe('shop.tooPoor');
    expect(chooseRoad(poor, 'a').campaign).toBe(poor);
    for (const id of ROAD_IDS)
      for (const o of ROAD_OPTIONS) {
        const opt = ROAD[id][o];
        for (const k of [`road.${id}`, `road.${id}.text`, `road.${id}.${o}`, `road.${id}.${o}.ok`, ...('odds' in opt ? [`road.${id}.${o}.bad`] : [])]) expect(k in en, k).toBe(true);
      }
    expect(SOLD_BLESSINGS).not.toContain('omen');
  });

  it('an omen lifts a blessing instead of joining it', () => {
    const c: Campaign = { ...on(3), road: 'gallows', blessing: 'vigour' };
    expect(chooseRoad(c, 'b').campaign.blessing).toBeUndefined();
    expect(chooseRoad({ ...c, blessing: undefined }, 'b').campaign.blessing).toBe('omen');
  });
});

describe('runes and the ranger', () => {
  it('runes on a blade do not reach the bow', () => {
    const ranger = structuredClone(newCampaign().party.find((h) => h.cls === 'ranger')!);
    ranger.finds.worn.weapon = 'oathblade';
    const dice = () => heroStatParts({ ...ranger, id: 'ranger' } as unknown as Parameters<typeof heroStatParts>[0]);
    const sum = (k: 'attack' | 'ranged') => dice()[k].reduce((n, p) => n + p.n, 0);
    const [melee, shot] = [sum('attack'), sum('ranged')];
    ranger.honed = { oathblade: 2 };
    expect(sum('attack')).toBe(melee + 2);
    expect(sum('ranged')).toBe(shot);
  });
});
