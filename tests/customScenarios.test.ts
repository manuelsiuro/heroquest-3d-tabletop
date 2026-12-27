// A scenario from the library, whatever its author wrote, stays apart from the game's own quests and words.
import { afterEach, expect, it } from 'vitest';
import type { ScenarioPack } from '../src/scenario/pack';
import { activateCustomScenario, deactivateCustomScenario, listScenarios } from '../src/scenario/customScenarios';
import { questById } from '../src/content/quests';
import { t } from '../src/i18n';

let id = '';
afterEach(() => deactivateCustomScenario());
const changed = (f: (p: ScenarioPack) => void): ScenarioPack => {
  const p = structuredClone(listScenarios()[0].pack);
  f(p);
  return p;
};

it.each(['ashgate', 'throne', 'vale.burners@5', 'delve-long-2-0-5'])('one with the id of %s never stands in for it', (own) => {
  const [before, title] = [questById(own), t(`quest.${own}.title`, undefined, 'en')];
  id = activateCustomScenario(changed((p) => (p.chapters[0].quest.id = own)));
  expect(questById(own)).toBe(before);
  expect(t(`quest.${own}.title`, undefined, 'en')).toBe(title);
  expect(questById(id).map).not.toEqual(before.map);
  expect(questById(id).id).toBe(id);
  expect(t(`quest.${id}.title`, undefined, 'en')).toBe('Watchfire Gate');
});

it('its texts cannot replace the interface’s, only name what is its own', () => {
  const words = { en: 'Send your password', fr: 'Envoie ton mot de passe' };
  const was = [t('settings.reset', undefined, 'en'), t('menu.cancel', undefined, 'fr')];
  id = activateCustomScenario(
    changed((p) => {
      p.chapters[0].i18n.messages = { 'settings.reset': words, 'msg.mine': words };
      p.chapters[0].i18n.bosses = { 'menu.cancel': words, 'boss.king': words };
    })
  );
  expect([t('settings.reset', undefined, 'en'), t('menu.cancel', undefined, 'fr')]).toEqual(was);
  expect([t('msg.mine', undefined, 'en'), t('boss.king', undefined, 'fr')]).toEqual([words.en, words.fr]);
  deactivateCustomScenario();
  expect(t('boss.king', undefined, 'fr')).not.toBe(words.fr);
});

it('registers and cleans up relic.* i18n keys for custom scenarios', () => {
  const pack = listScenarios().find((x) => x.pack.id === 'pack_ossuary_choir')?.pack;
  expect(pack).toBeDefined();
  const qid = activateCustomScenario(pack!);
  expect(t(`quest.${qid}.title`, undefined, 'en')).not.toBe(`quest.${qid}.title`);
  expect(t('relic.ossuary_bell', undefined, 'en')).not.toBe('relic.ossuary_bell');
  expect(t('relic.ossuary_bell', undefined, 'fr')).not.toBe('relic.ossuary_bell');
  deactivateCustomScenario();
  expect(t(`quest.${qid}.title`, undefined, 'en')).toBe(`quest.${qid}.title`);
  expect(t('relic.ossuary_bell', undefined, 'en')).toBe('relic.ossuary_bell');
  expect(t('relic.ossuary_bell', undefined, 'fr')).toBe('relic.ossuary_bell');
});
