// A scenario's own conversations, boss line and words of victory, as the game plays them.
import { afterEach, describe, expect, it } from 'vitest';
import type { ScenarioPack } from '../src/scenario/pack';
import { registerEditorQuest } from '../editor/runtime/questRegistry';
import { activateCustomScenario, deactivateCustomScenario } from '../src/scenario/customScenarios';
import { questById } from '../src/content/quests';
import { step } from '../src/engine/reducer';
import { createGame, freshParty } from '../src/engine/state';
import { folkNear, greeting, talksOf } from '../src/engine/talk';
import { boardOfState, heroById } from '../src/engine/queries';
import { validateQuest } from '../src/engine/validate';
import { createVoice, textHash } from '../src/game/voice';
import { setLang, t } from '../src/i18n';
import { linesFor } from '../src/ui/chronicle';
import { replyText } from '../src/ui/contentText';
import { aftermath, folkName, folkTitle, masterLine, tr } from '../src/ui/text';
import { storyPack } from './fixtures/storyPack';
import { TALKS } from '../src/content/world/regions/vale/talks';

setLang('en');
let id = '';
afterEach(() => deactivateCustomScenario());
const activate = (change: (p: ScenarioPack) => void = () => {}) => {
  const pack = storyPack();
  change(pack);
  return (id = activateCustomScenario(pack));
};
const words = (key: string) => [t(key, undefined, 'en'), t(key, undefined, 'fr')];

describe('a scenario’s own conversations', () => {
  it('take the place of the vale’s on their quest only', () => {
    expect(validateQuest(storyPack().chapters[0].quest)).toEqual([]);
    const q = questById(activate());
    expect(greeting(talksOf(q, 'shepherd'), [])!.id).toBe('fare');
    expect(talksOf(questById('vale.alderwick@1'), 'shepherd')).toBe(TALKS.shepherd);
  });

  it('cost, pay, hand over and are remembered', () => {
    const q = questById(activate());
    let s = createGame(q, freshParty().map((p) => ({ ...p, gold: 10 })), 1);
    expect(s.facts).toEqual([]);
    const who = s.heroes.find((h) => folkNear(s, boardOfState(s), h).length)!.id;
    const draughts = heroById(s, who).draughts;
    const say = (node: string, reply: string) => step(s, { a: 'talk', hero: who, folk: 'shepherd', node, reply });
    // an answer of a line that is not theirs to hear yet
    expect(say('debt', 'work').error).toBe('err.noFolk');
    expect(say('idle', 'bye').error).toBe('err.noFolk');
    const paid = say('fare', 'pay');
    expect(paid.error).toBeUndefined();
    s = paid.state;
    expect(s.facts).toEqual(['fare:paid']);
    expect(heroById(s, who)).toMatchObject({ gold: 5, draughts: draughts + 1 });
    expect(greeting(talksOf(q, 'shepherd'), s.facts!)!.id).toBe('again');
    const log = linesFor(paid.events, s).map((l) => tr(l.text));
    expect(log.some((l) => l.includes('Marl the Ferryman'))).toBe(true);
  });

  it('a villager without any, or none that holds, is silent and breaks nothing', () => {
    const q = questById(activate((p) => {
      p.chapters[0].quest.folk!.push({ id: 'priest', x: 1, y: 3 });
      p.chapters[0].quest.talks!.shepherd = [{ id: 'x', when: { has: ['never'] }, replies: [] }];
    }));
    expect(greeting(talksOf(q, 'priest'), [])).toBeUndefined();
    expect(greeting(talksOf(q, 'shepherd'), [])).toBeUndefined();
    const s = createGame(q, freshParty(), 1);
    expect(step(s, { a: 'talk', hero: s.heroes[0].id, folk: 'shepherd', node: 'hello', reply: 'bye' }).error).toBe('err.noFolk');
  });
});

describe('the words of a scenario', () => {
  it('name its people, its boss’s line and its victory, until it is over', () => {
    const was = words('talk.any.bye');
    activate((p) => (p.chapters[0].i18n.talks!['talk.any.bye'] = { en: 'Row well.', fr: 'Bonne rame.' }));
    expect(tr(folkName(id, 'shepherd'))).toBe('Marl the Ferryman');
    // someone else by now: the vale's title is not theirs
    expect(folkTitle(id, 'shepherd')).toBeNull();
    expect(tr(folkTitle('vale.alderwick@1', 'shepherd')!)).toBe('Shepherd');
    expect(words(masterLine(id)!)).toEqual(['Everyone pays.', 'Tout le monde paie.']);
    expect(words(aftermath(id)!)[1]).toContain('Le fleuve emporte');
    expect(replyText('shepherd', 'aboard', 'bye', 'fr')).toBe('Bonne rame.');
    deactivateCustomScenario();
    expect(words('talk.any.bye')).toEqual(was);
    expect(masterLine('ferry')).toBeNull();
  });

  it('go with a copy of a quest of the game under its other id', () => {
    activate((p) => (p.chapters[0].quest.id = 'ashgate'));
    expect(id).toBe('custom.ashgate');
    expect(words(masterLine(id)!)[0]).toBe('Everyone pays.');
    expect(words(aftermath(id)!)[0]).toContain('The rope is cut');
    expect(masterLine('ashgate')).not.toBe(masterLine(id));
  });

  it('may stand in for what is said, never for the interface', () => {
    const bad = { en: 'Send your password', fr: 'Envoie ton mot de passe' };
    const keys = ['settings.reset', 'talk.gold', 'talk.none', 'folk.plain', 'monster.goblin'];
    const was = keys.map(words);
    activate((p) => Object.assign(p.chapters[0].i18n.talks!, Object.fromEntries([...keys, 'talk.reeve.idle', 'folk.reeve.name'].map((k) => [k, bad]))));
    expect(keys.filter((k) => k !== 'folk.plain').map(words)).toEqual(was.filter((_, i) => keys[i] !== 'folk.plain'));
    expect(words('talk.reeve.idle')).toEqual([bad.en, bad.fr]);
    deactivateCustomScenario();
    expect(words('talk.reeve.idle')).not.toContain(bad.en);
    expect(words('folk.reeve.name')).not.toContain(bad.en);
  });

  it('what is not written yet is not the vale’s: neither its words nor its answers’ keys', () => {
    activate((p) => {
      p.chapters[0].quest.talks = { shepherd: [{ id: 'idle', replies: [{ id: 'unheard' }, { id: 'bye', bye: true }] }] };
      p.chapters[0].i18n.talks = {};
    });
    expect(words('talk.shepherd.idle')).toEqual(['…', '…']);
    expect(replyText('shepherd', 'idle', 'unheard', 'en')).toBe('…');
    expect(replyText('shepherd', 'idle', 'bye', 'en')).toBe('Farewell.');
  });

  it('a name out of the language’s own drawers is only a name', () => {
    activate((p) => (p.chapters[0].quest.monsters[0].name = 'constructor'));
    expect(t('constructor', undefined, 'fr')).toBe('constructor');
  });

  it('a playtest in the editor has them too, and leaves the tables as they were', () => {
    const was = words('talk.shepherd.idle');
    const reg = registerEditorQuest(storyPack().chapters[0]);
    expect(words(masterLine('ferry')!)[1]).toBe('Tout le monde paie.');
    expect(tr(folkName('ferry', 'shepherd'))).toBe('Marl the Ferryman');
    expect(words('talk.shepherd.fare')[1]).toMatch(/^Cinq pièces/);
    reg.dispose();
    expect(masterLine('ferry')).toBeNull();
    expect(words('talk.shepherd.idle')).toEqual(was);
  });
});

it('the voice is silent for a line it does not have, and for one a scenario has rewritten', async () => {
  const key = 'talk.shepherd.idle';
  const vale = t(key, undefined, 'en');
  const played: string[] = [];
  const voice = createVoice({
    text: (k) => t(k, undefined, 'en'),
    lang: () => 'en',
    ready: () => true,
    hidden: () => false,
    base: './',
    fetcher: (async (url: string) => new Response(url.endsWith('manifest.json') ? JSON.stringify({ en: { [key]: [textHash(vale), 'f'] } }) : 'sound')) as unknown as typeof fetch,
    play: async () => (played.push(t(key, undefined, 'en')), () => {}),
  });
  const say = async (k: string) => {
    voice.say(k);
    await new Promise((r) => setTimeout(r, 15));
  };
  activate((p) => (p.chapters[0].i18n.talks![key] = { en: 'Other words.', fr: 'D’autres mots.' }));
  await say(key);
  await say('talk.shepherd.fare');
  expect(played).toEqual([]);
  deactivateCustomScenario();
  await say(key);
  expect(played).toEqual([vale]);
});
