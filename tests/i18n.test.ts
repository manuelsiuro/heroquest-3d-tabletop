import { describe, expect, it, vi } from 'vitest';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';
import { LANGS, setLang, t } from '../src/i18n';
import { QUESTS } from '../src/content/quests';
import { SPELLS } from '../src/content/spells';
import { ITEMS } from '../src/content/items';
import { CARDS } from '../src/content/treasure';
import { EVENT_CARDS } from '../src/content/events';
import { eventDesc, itemDesc, spellDesc } from '../src/ui/contentText';
import { PLACES } from '../src/ui/screens/help/pages';
import { ELITE_TRAITS, HERO_ORDER, MONSTER_TYPES, PIECE_TYPES, TERRAINS, TRINKETS, type ItemId, type SpellId } from '../src/engine/types';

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
    // each family of content ids, and the keys every id of it needs (a new id needs its texts)
    const FAMILIES: Array<[readonly string[], (id: string) => string[]]> = [
      [QUESTS.map((q) => q.id), (id) => [`quest.${id}.title`, `quest.${id}.brief`, `quest.${id}.goal`]],
      [Object.keys(SPELLS), (id) => [`spell.${id}.name`, `spell.${id}.desc`]],
      [Object.keys(ITEMS), (id) => [`item.${id}.name`, `item.${id}.desc`]],
      [TRINKETS, (id) => [`item.${id}.name`, `tip.trinket.${id}`]],
      [MONSTER_TYPES, (id) => [`monster.${id}`, `monster.${id}.lore`]],
      [CARDS.filter((c) => !c.empty).map((c) => c.id), (id) => [`card.${id}`]],
      [HERO_ORDER, (id) => [`hero.${id}.name`, `hero.${id}.class`, `hero.${id}.ability`]],
      [EVENT_CARDS.map((c) => c.id), (id) => [`event.${id}`, `event.${id}.desc`]],
      [TERRAINS, (id) => [`terrain.${id}`, `terrain.${id}.desc`]],
      [ELITE_TRAITS, (id) => [`elite.${id}`]],
      [PIECE_TYPES, (id) => [`piece.${id}`]],
      // the places Help lists
      [PLACES, (id) => [`help.place.${id}`, `help.place.${id}.body`]],
      // what the quests name: trigger messages, named monsters, relics
      [QUESTS.flatMap((q) => [...(q.triggers ?? []).map((tr) => tr.message!), ...q.monsters.filter((m) => m.name).map((m) => m.name!)]), (k) => [k]],
      [QUESTS.flatMap((q) => (q.objective.kind === 'retrieve' ? [q.objective.relic] : [])), (id) => [`relic.${id}`]],
    ];
    for (const [ids, keysOf] of FAMILIES) for (const k of ids.flatMap(keysOf)) expect(`${k} ${k in en}`).toBe(`${k} true`);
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

  it('a language is spoken once its words are here, and the last one asked for stays', async () => {
    vi.resetModules();
    const fresh = await import('../src/i18n');
    await fresh.setLang('en');
    const coming = fresh.setLang('fr');
    // (a screen that works out its words for "fr" now would keep them in English)
    expect(fresh.getLang()).toBe('en');
    await coming;
    expect([fresh.getLang(), fresh.t('act.undo')]).toEqual(['fr', fr['act.undo']]);

    vi.resetModules();
    const again = await import('../src/i18n');
    const late = again.setLang('fr');
    await again.setLang('en');
    await late;
    expect(again.getLang()).toBe('en');
  });

  it('event, spell and item texts get every number they show', () => {
    for (const lang of LANGS) {
      setLang(lang);
      const texts = [
        ...EVENT_CARDS.map((c) => eventDesc(c.id)),
        ...(Object.keys(SPELLS) as SpellId[]).map(spellDesc),
        ...(Object.keys(ITEMS) as ItemId[]).map(itemDesc),
      ];
      for (const text of texts) expect(text, `${lang}: ${text}`).not.toMatch(/\{\w+\}/);
    }
    setLang('en');
  });
});
