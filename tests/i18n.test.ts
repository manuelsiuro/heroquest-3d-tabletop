import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';
import { t } from '../src/i18n';
import { QUESTS } from '../src/content/quests';
import { SPELLS } from '../src/content/spells';
import { ITEMS } from '../src/content/items';
import { MONSTERS } from '../src/content/monsters';
import { CARDS } from '../src/content/treasure';
import { EVENT_CARDS } from '../src/content/events';
import { HERO_ORDER } from '../src/engine/types';

const placeholders = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(",");

describe('i18n', () => {
  it('French covers every English key and no more', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });
  it('every key has the same placeholders in both languages', () => {
    for (const k of Object.keys(en) as Array<keyof typeof en>) {
      expect(`${k}: ${placeholders(fr[k])}`).toBe(`${k}: ${placeholders(en[k])}`);
    }
  });
  it('French uses typographic apostrophes and narrow spaces', () => {
    for (const [k, v] of Object.entries(fr)) {
      expect(`${k}: ${/[a-zé]'[a-zéèàêô]/i.test(v)}`).toBe(`${k}: false`);
      expect(`${k}: ${/ [!?;:]/.test(v)}`).toBe(`${k}: false`);
    }
  });
  it('content has names in every language', () => {
    const keys = [
      ...QUESTS.flatMap((q) => [`quest.${q.id}.title`, `quest.${q.id}.brief`, `quest.${q.id}.goal`]),
      ...Object.keys(SPELLS).flatMap((s) => [`spell.${s}.name`, `spell.${s}.desc`]),
      ...Object.keys(ITEMS).flatMap((i) => [`item.${i}.name`, `item.${i}.desc`]),
      ...Object.keys(MONSTERS).flatMap((m) => [`monster.${m}`, `monster.${m}.lore`]),
      ...CARDS.filter((c) => !c.empty).map((c) => `card.${c.id}`),
      ...HERO_ORDER.flatMap((h) => [`hero.${h}.name`, `hero.${h}.class`, `hero.${h}.ability`]),
      ...QUESTS.flatMap((q) => [...(q.triggers ?? []).map((tr) => tr.message!), ...q.monsters.filter((m) => m.name).map((m) => m.name!)]),
      ...QUESTS.flatMap((q) => (q.objective.kind === 'retrieve' ? [`relic.${q.objective.relic}`] : [])),
      ...EVENT_CARDS.flatMap((c) => [`event.${c.id}`, `event.${c.id}.desc`]),
    ];
    for (const k of keys) expect(`${k} ${k in en}`).toBe(`${k} true`);
  });
  it('button labels stay short', () => {
    for (const [k, v] of Object.entries(fr)) if (k.startsWith('act.')) expect(v.length).toBeLessThanOrEqual(20);
  });
  it('plurals follow each language', () => {
    expect(t('hud.steps', { n: 1 }, 'en')).toBe('1 step left');
    expect(t('hud.steps', { n: 0 }, 'en')).toBe('0 steps left');
    expect(t('hud.steps', { n: 0 }, 'fr')).toBe('0 case restante');
    expect(t('hud.steps', { n: 3 }, 'fr')).toBe('3 cases restantes');
  });
});
