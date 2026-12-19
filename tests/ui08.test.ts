// 0.8 interface helpers: trinket, elite, piece and behaviour rules quote the content's numbers; the
// inventory's stat parts add up without the conditional ones; the Use button names what it does.
import { describe, expect, it } from 'vitest';
import { BEHAVIOUR } from '../src/content/monsters';
import { PIECE } from '../src/content/pieces';
import { ELITE } from '../src/content/elites';
import { TRINKET } from '../src/content/trinkets';
import { ASHGATE } from '../src/content/quests/ashgate';
import { heroAtk, heroDef, heroRanged, heroSpeed, heroStatParts } from '../src/engine/queries';
import { createGame, freshParty } from '../src/engine/state';
import { ELITE_TRAITS, PIECE_TYPES, TRINKETS, type HeroState } from '../src/engine/types';
import { hasKey, LANGS, setLang } from '../src/i18n';
import { eliteRule, foeBehaviour, percent, pieceRule, trinketRule } from '../src/ui/contentText';
import { interactKind } from '../src/ui/hud/ActionBar';
import { partText, statTotal } from '../src/ui/statParts';

const s = createGame(ASHGATE, freshParty(), 1);

describe('0.8 rules in the interface', () => {
  it('quote every trinket’s number from the data', () => {
    const n: Record<string, number> = {
      wayfarer_buckle: TRINKET.buckleMove,
      bloodstone: TRINKET.bloodstoneHeal,
      owl_lens: TRINKET.owlRange,
      iron_knot: TRINKET.knotDice,
      cinder_ring: TRINKET.ringPierce,
      ward_sigil: TRINKET.sigilBody,
      hunters_fang: TRINKET.fangDice,
      lantern_shard: -TRINKET.shardTide,
      quickdraw_glove: TRINKET.gloveDice,
    };
    for (const lang of LANGS) {
      setLang(lang);
      for (const id of TRINKETS) {
        expect(hasKey(`item.${id}.name`)).toBe(true);
        expect(trinketRule(id)).not.toMatch(/\{\w+\}/);
        if (id in n) expect(trinketRule(id), id).toContain(`${n[id]}`);
      }
      expect(trinketRule('gamblers_coin')).toContain(percent(TRINKET.coinShare, lang));
    }
    setLang('en');
  });

  it('quote elites, things in a room and monsters’ ways from the data', () => {
    const traitN = { burning: ELITE.burningDamage, armoured: ELITE.armouredDef, swift: ELITE.swiftMove, vampiric: ELITE.vampiricHeal };
    for (const lang of LANGS) {
      setLang(lang);
      for (const k of ELITE_TRAITS) {
        expect(eliteRule(k)).toContain(`${traitN[k]}`);
        expect(hasKey(`elite.${k}`)).toBe(true);
      }
      for (const k of PIECE_TYPES) {
        expect(pieceRule(k)).not.toMatch(/\{\w+\}/);
        expect(hasKey(`piece.${k}`)).toBe(true);
      }
      expect(pieceRule('barrel')).toContain(`${PIECE.barrelDamage}`);
      expect(pieceRule('chandelier')).toContain(`${PIECE.chandelierRange}`);
      expect(pieceRule('chandelier')).toContain(`${PIECE.chandelierDamage}`);
      expect(foeBehaviour('skeleton')).toContain(`${BEHAVIOUR.riseBody}`);
      expect(foeBehaviour('hound')).toContain(`${BEHAVIOUR.packDice}`);
      expect(foeBehaviour('cultist')).toContain(`${BEHAVIOUR.ritualTide}`);
      expect(foeBehaviour('cultist')).toContain(percent(BEHAVIOUR.ritualChance, lang));
      expect(foeBehaviour('ghoul')).toBeTruthy();
      expect(foeBehaviour('goblin')).toBeNull();
    }
    setLang('en');
  });

  it('adds a trinket’s conditional dice to no total, and says when they count', () => {
    for (const base of s.heroes)
      for (const trinket of TRINKETS)
        for (const weapon of [undefined, 'crossbow'] as const) {
          const h: HeroState = { ...base, trinket, equipment: { ...base.equipment, weapon } };
          const p = heroStatParts(h);
          expect(statTotal(p.attack)).toBe(heroAtk(h));
          expect(statTotal(p.defence)).toBe(heroDef(h));
          expect(statTotal(p.speed)).toBe(heroSpeed(h));
          expect(statTotal(p.ranged)).toBe(heroRanged(h));
        }
    const fang = heroStatParts({ ...s.heroes[0], trinket: 'hunters_fang' }).attack.find((x) => x.when)!;
    expect(partText(fang, false)).toBe(`Hunter’s Fang +${TRINKET.fangDice} vs a foe at full Body`);
    const knot = heroStatParts({ ...s.heroes[0], trinket: 'iron_knot' }).defence.find((x) => x.when)!;
    expect(partText(knot, false)).toBe(`Iron Knot +${TRINKET.knotDice} vs ranged attacks`);
    expect(partText({ from: 'base', n: 3 }, true)).toBe('Base 3');
  });

  it('names what the Use button does with each thing in a room', () => {
    const st = structuredClone(s);
    st.pieces = [
      { id: 's1', type: 'barrel', x: 1, y: 1 },
      { id: 's2', type: 'chandelier', x: 1, y: 1 },
      { id: 's3', type: 'lever', x: 1, y: 1, door: 'd1' },
      { id: 's4', type: 'statue', x: 1, y: 1 },
      { id: 's5', type: 'bridge', x: 1, y: 1, tiles: [1] },
    ];
    // the engine's kinds (interactTargets) name the button; a barrel is never a thing to use
    const kinds = ['chandelier', 'lever', 'statue', 'bridge'] as const;
    expect(kinds.map((kind, i) => interactKind(st, { id: `s${i + 2}`, kind }))).toEqual(['chandelier', 'lever', 'statue', 'bridge']);
    expect(interactKind(st, { id: 'f0', kind: 'brazier' })).toBe('kindle');
    expect(interactKind(st, { id: 'a1', kind: 'shrine' })).toBe('pray');
    st.chests = [{ id: 'c1', x: 1, y: 1, gold: 0, items: [], trap: 0, opened: false, kind: 'strongbox', locked: true }];
    expect(interactKind(st, { id: 'c1', kind: 'chest' })).toBe('picklock');
    st.chests[0].locked = false;
    expect(interactKind(st, { id: 'c1', kind: 'chest' })).toBe('interact');
    for (const k of ['chandelier', 'lever', 'statue', 'bridge']) {
      expect(hasKey(`act.${k}`)).toBe(true);
      expect(hasKey(`tip.${k}`)).toBe(true);
    }
    expect(interactKind(st, undefined)).toBe('interact');
  });

  it('has the offer, help and inventory texts', () => {
    const keys = [
      'offer.title',
      'offer.kicker.boss',
      'offer.kicker.reliquary',
      'offer.for',
      'offer.worn',
      'offer.replaces',
      'offer.leave',
      'offer.take',
      'help.trinkets.title',
      'help.trinkets.body',
      'help.elites.title',
      'help.elites.body',
      'help.pieces.title',
      'help.pieces.body',
      'inv.noTrinket',
      'inv.when.fullBody',
      'inv.when.ranged',
      'trinket.slot',
      'err.gate',
      'err.onBridge',
      'hud.confirmTap',
    ];
    for (const k of keys) expect(`${k} ${hasKey(k)}`).toBe(`${k} true`);
  });
});
