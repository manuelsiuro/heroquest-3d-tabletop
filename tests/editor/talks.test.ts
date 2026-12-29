import { describe, expect, it } from 'vitest';
import {
  addNode, addReply, applyDraft, deleteNode, deleteReply, deleteTalk, diagnoseTalks, duplicateNode, duplicateReply, factsFor, moveNode, moveReply, nodeIdError,
  nodesOf, patchNode, patchReply, renameNode, renameReply, setFolkName, setTalkText, talkFaults, talkGraph, talkText, ownDraft, withoutUnmet,
} from '../../editor/core/talks';
import { factChoices } from '../../editor/core/conditions';
import { TALK_TEMPLATES } from '../../editor/core/talkTemplates';
import { createBlankChapter } from '../../editor/core/grid';
import type { ScenarioChapter } from '../../src/scenario/pack';
import { hasFrenchTypographyIssue } from '../../editor/core/french';
import { diagnoseChapter } from '../../editor/core/validate';
import { FOLK_IDS } from '../../src/content/world/folk';
import { REGION_IDS } from '../../src/content/world/region';
import { type TalkNode, TALKS } from '../../src/content/world/talks';
import { holds } from '../../src/engine/folk';
import { storyPack } from '../fixtures/storyPack';

const [first] = storyPack().chapters;
const at = (c: ScenarioChapter, id: string) => nodesOf(c, 'shepherd').find((n) => n.id === id)!;
const en = (c: ScenarioChapter, key: string) => talkText(c, `talk.shepherd.${key}`).en;
const bye = { id: 'bye', bye: true } as const;

describe('changing a talk', () => {
  it('a renamed line keeps its words, its answers’ words and the links to it', () => {
    const c = renameNode(renameNode(first, 'shepherd', 'aboard', 'boat'), 'shepherd', 'fare', 'price');
    expect(at(c, 'price').replies[0].to).toBe('boat');
    expect(en(c, 'boat')).toMatch(/^Get in/);
    expect(en(c, 'price.pay')).toBe('Here is your gold.');
    expect(Object.keys(c.i18n.talks!).filter((k) => /fare|aboard/.test(k))).toEqual([]);
    expect(renameNode(renameNode(c, 'shepherd', 'boat', 'aboard'), 'shepherd', 'price', 'fare').quest).toEqual(first.quest);
  });

  it('refuses names that would share or lose a text', () => {
    const nodes = nodesOf(first, 'shepherd');
    for (const bad of ['debt', '', 'two words', 'fare.pay', 'a|b']) {
      expect(nodeIdError(nodes, bad, nodes[1]), bad).toBeTruthy();
      expect(renameNode(first, 'shepherd', 'aboard', bad)).toBe(first);
    }
    expect(renameReply(first, 'shepherd', 'fare', 0, 'refuse')).toBe(first);
    // the line "a" with an answer "b" meets a line "a.b"
    const c = renameNode(first, 'shepherd', 'again', 'x.bye');
    expect(renameNode(c, 'shepherd', 'aboard', 'x')).toBe(c);
  });

  it('a deleted line takes its words along, and what led to it goes back to the first words', () => {
    const { chapter: c, freed } = deleteNode(first, 'shepherd', 'aboard');
    expect(freed).toBe(1);
    expect(at(c, 'fare').replies[0]).not.toHaveProperty('to');
    expect(c.i18n.talks).not.toHaveProperty(['talk.shepherd.aboard']);
  });

  it('a copy has words of its own', () => {
    const { chapter, id } = duplicateNode(first, 'shepherd', 'fare');
    const c = setTalkText(chapter, `talk.shepherd.${id}`, { en: 'Ten.', fr: 'Dix.' });
    expect([en(c, id), en(c, `${id}.pay`), en(c, 'fare')]).toEqual(['Ten.', 'Here is your gold.', first.i18n.talks!['talk.shepherd.fare'].en]);
    const twice = duplicateReply(first, 'shepherd', 'fare', 0);
    expect(at(twice, 'fare').replies.map((r) => r.id)).toEqual(['pay', 'pay_copy', 'refuse', 'think']);
    expect(en(twice, 'fare.pay_copy')).toBe('Here is your gold.');
  });

  it('answers are added before the farewell, renamed, moved and deleted with their words', () => {
    let c = addReply(first, 'shepherd', 'aboard');
    expect(at(c, 'aboard').replies.map((r) => r.id)).toEqual(['answer', 'bye']);
    c = setTalkText(c, 'talk.shepherd.aboard.answer', { en: 'Why?', fr: 'Pourquoi ?' });
    c = moveReply(renameReply(c, 'shepherd', 'aboard', 0, 'why'), 'shepherd', 'aboard', 0, 1);
    expect(at(c, 'aboard').replies.map((r) => r.id)).toEqual(['bye', 'why']);
    expect(en(c, 'aboard.why')).toBe('Why?');
    c = deleteReply(c, 'shepherd', 'aboard', 1);
    expect(c.quest).toEqual(first.quest);
    expect(c.i18n.talks).toEqual(first.i18n.talks);
  });

  it('two answers of one name share their words until one is renamed', () => {
    const c = applyDraft(first, 'reeve', ownDraft('reeve'), 'replace');
    const hello = (x: ScenarioChapter) => nodesOf(x, 'reeve').find((n) => n.id === 'hello')!;
    expect(hello(c).replies.slice(0, 2).map((r) => r.id)).toEqual(['who', 'who']);
    const renamed = renameReply(c, 'reeve', 'hello', 0, 'name');
    expect(talkText(renamed, 'talk.reeve.hello.name')).toEqual(talkText(c, 'talk.reeve.hello.who'));
    expect(talkText(deleteReply(renamed, 'reeve', 'hello', 0), 'talk.reeve.hello.who')).toEqual(talkText(c, 'talk.reeve.hello.who'));
  });

  it('leaves no empty field behind, nor an empty talk', () => {
    let c = patchReply(first, 'shepherd', 'fare', 0, { cost: undefined, items: [], facts: [], to: undefined, when: { has: [], not: [] } });
    expect(at(c, 'fare').replies[0]).toEqual({ id: 'pay' });
    c = patchNode(c, 'shepherd', 'fare', { when: { has: [], not: [] }, sub: undefined });
    expect(at(c, 'fare')).toEqual({ id: 'fare', replies: at(c, 'fare').replies });
    expect(patchNode(deleteReply(first, 'shepherd', 'again', 0), 'shepherd', 'again', { sub: true }).quest.talks!.shepherd!.at(-1)).toEqual({ id: 'again', sub: true, replies: [] });
    c = deleteTalk(first, 'shepherd');
    expect(c.quest).not.toHaveProperty('talks');
    expect(Object.keys(c.i18n.talks!)).toEqual(['folk.ferry.shepherd']);
    expect(first.quest.talks!.shepherd).toHaveLength(4);
  });

  it('a first line, and the order of lines', () => {
    const { chapter, id } = addNode(createBlankChapter(), 'pell');
    expect(id).toBe('hello');
    const two = addNode(chapter, 'pell', true).chapter;
    expect(nodesOf(moveNode(two, 'pell', 'line', -1), 'pell').map((n) => n.id)).toEqual(['line', 'hello']);
    expect(nodesOf(moveNode(two, 'pell', 'hello', -1), 'pell').map((n) => n.id)).toEqual(['hello', 'line']);
  });

  it('a villager is renamed, and has the game’s name back when the field is emptied', () => {
    const c = setFolkName(storyPack().chapters[1], 'shepherd', 'name', { en: 'Marl', fr: '' });
    expect(c.quest.folk![0].name).toBe('folk.far_bank.shepherd');
    const titled = setFolkName(c, 'shepherd', 'title', { en: 'Ferryman', fr: 'Passeur' });
    const plain = setFolkName(titled, 'shepherd', 'name', { en: '', fr: '' });
    expect(plain.quest.folk![0].name).toBe('folk.far_bank.shepherd');
    expect(setFolkName(plain, 'shepherd', 'title', { en: '', fr: '' }).quest.folk![0]).not.toHaveProperty('name');
  });
});

describe('facts', () => {
  it('finds facts for one condition against others, or says there are none', () => {
    const cases: Array<[Parameters<typeof factsFor>[0], Parameters<typeof factsFor>[1]]> = [
      [undefined, []],
      [{ has: ['a'] }, [{ not: ['b'] }]],
      [{ not: ['a'] }, [{ not: ['b'] }, { has: ['b', 'c'] }]],
      [{ has: ['a'] }, [{ has: ['a', 'b'] }, { has: ['c'], not: ['d'] }]],
    ];
    for (const [when, fail] of cases) {
      const facts = factsFor(when, fail)!;
      expect(holds(when, facts)).toBe(true);
      expect(fail.some((f) => holds(f, facts))).toBe(false);
    }
    expect(factsFor({ has: ['a'], not: ['a'] }, [])).toBeNull();
    expect(factsFor(undefined, [{}])).toBeNull();
    expect(factsFor(undefined, [{ has: ['a'] }, { not: ['a'] }])).toBeNull();
    expect(factsFor({ has: ['a', 'b'] }, [{ has: ['a'] }])).toBeNull();
  });

  it('those of the whole scenario are known, with what only comes later told apart', () => {
    const pack = storyPack();
    const of = (i: number) => Object.fromEntries(factChoices(pack, i, true).map((k) => [k.fact, k.later]));
    expect(of(0)).toEqual({ 'fare:paid': false, 'fare:owed': false, 'won:ferry': true, 'won:far_bank': true });
    expect(of(1)).toEqual({ 'fare:paid': false, 'fare:owed': false, 'won:ferry': false, 'won:far_bank': true });
  });
});

describe('what is wrong with a talk', () => {
  const faults = (...nodes: TalkNode[]) => talkFaults(nodes).map((f) => `${f.node ?? ''}: ${f.message}`);

  it('nothing, with those of the lands, the templates and the sample', () => {
    for (const folk of FOLK_IDS) expect(talkFaults(TALKS[folk]), folk).toEqual([]);
    for (const x of TALK_TEMPLATES) expect(talkFaults(x.make('pell').nodes), x.id).toEqual([]);
    const pack = storyPack();
    for (const c of pack.chapters) expect(diagnoseTalks(c, pack)).toEqual([]);
  });

  it('finds lines never said, dead links, no way out and silences', () => {
    expect(faults({ id: 'a', replies: [bye] }, { id: 'b', replies: [bye] })).toEqual([expect.stringMatching(/^b: is never said: a line before/)]);
    expect(faults({ id: 'a', replies: [bye] }, { id: 'b', sub: true, replies: [bye] })).toEqual([expect.stringMatching(/^b: is never said: no answer/)]);
    expect(faults({ id: 'a', replies: [{ id: 'x', to: 'gone' }, bye] })).toEqual([expect.stringContaining('leads to “gone”')]);
    expect(faults({ id: 'a', replies: [] })).toEqual(['a: has no answer']);
    // round and round, or out for gold only
    expect(faults({ id: 'a', replies: [{ id: 'x' }] })).toEqual([expect.stringContaining('no way out')]);
    expect(faults({ id: 'a', replies: [{ id: 'x', to: 'b' }] }, { id: 'b', sub: true, replies: [{ id: 'y', to: 'a' }] })).toHaveLength(2);
    expect(faults({ id: 'a', replies: [{ id: 'x', cost: 5, bye: true }] })).toEqual([expect.stringContaining('no way out')]);
    // gold without end, until the line knows it has been given
    const gift = (when: TalkNode['when']): TalkNode[] => [{ id: 'a', when, replies: [{ id: 'x', gold: 5, facts: ['f'] }, bye] }, { id: 'b', replies: [bye] }];
    expect(faults(...gift({ has: ['g'] }))).toEqual([expect.stringContaining('as often as one asks')]);
    expect(faults(...gift({ not: ['f'] }))).toEqual([]);
    expect(faults({ id: 'a', when: { has: ['f'] }, replies: [bye] })).toEqual([expect.stringContaining('when nothing has happened yet')]);
    expect(faults({ id: 'a', when: { not: ['f'] }, replies: [bye] })).toEqual([expect.stringContaining('once “f” holds')]);
    expect(faults({ id: 'a', replies: [{ ...bye, when: { has: ['f'] } }] })).toEqual([expect.stringContaining('may leave nothing to answer')]);
  });

  it('and in its scenario: facts nobody gives, texts missing, people missing; with a way there', () => {
    const pack = storyPack();
    const c = (pack.chapters[1] = patchNode(pack.chapters[1], 'shepherd', 'thanks', { when: { has: ['fare:payed', 'won:far_bank'] } }));
    c.i18n.talks!['talk.shepherd.cold'].fr = '';
    c.quest.folk!.push({ id: 'pell', x: 1, y: 1 });
    c.quest.talks!.odo = [{ id: 'hello', replies: [bye] }];
    const issues = diagnoseChapter(c, pack).filter((i) => i.source === 'story');
    const say = (part: string) => issues.find((i) => i.message.includes(part));
    expect(say('“fare:payed”, which nobody gives')?.story).toEqual({ tab: 'talks', folk: 'shepherd', node: 'thanks' });
    expect(say('“won:far_bank”, which is only given in a later chapter')).toBeTruthy();
    expect(say('no French for what is said')?.story).toMatchObject({ node: 'cold' });
    expect(say('Pell Oversleeve: stands on the map with nothing to say')?.story).toEqual({ tab: 'talks', folk: 'pell' });
    expect(say('Odo Wren: has a talk, but does not stand on the map')).toBeTruthy();
    expect(issues.every((i) => i.severity === 'warning')).toBe(true);
    // alone, a chapter does not know what the others give
    expect(diagnoseTalks(storyPack().chapters[1]).map((f) => f.message).join()).toContain('“fare:paid”, which nobody gives');
  });
});

describe('a talk brought from elsewhere', () => {
  it('each template comes whole, in both languages and every land’s voice, and beside another without a clash', () => {
    let c = createBlankChapter();
    c.quest.folk = [{ id: 'odo', x: 1, y: 1 }];
    for (const x of TALK_TEMPLATES) for (const voice of REGION_IDS) {
      const draft = x.make('odo', voice);
      // a voice changes words of the template: it adds none that nobody says
      expect(Object.keys(draft.texts).sort(), `${x.id} ${voice}`).toEqual(Object.keys(x.make('odo').texts).sort());
      if (voice !== 'vale') expect(draft.nodes.filter((n) => draft.texts[n.id].en === x.make('odo').texts[n.id].en), `${x.id} ${voice}`).toEqual([]);
      const one = applyDraft(c, 'odo', draft, 'replace');
      expect(diagnoseTalks(one), x.id).toEqual([]);
      for (const v of Object.values(one.i18n.talks!)) expect(hasFrenchTypographyIssue(v.fr.replaceAll(' ?', '')), v.fr).toBe(false);
    }
    c = applyDraft(c, 'odo', TALK_TEMPLATES[0].make('odo'), 'replace');
    c = applyDraft(c, 'odo', TALK_TEMPLATES[0].make('odo'), 'add');
    const ids = nodesOf(c, 'odo').map((n) => n.id);
    expect(new Set(ids).size).toBe(6);
    expect(nodesOf(c, 'odo').find((n) => n.id === 'hello_2')!.replies[0].to).toBe('who_2');
    expect(talkText(c, 'talk.odo.who_2').fr).toBeTruthy();
  });

  it.each(FOLK_IDS)('what %s says at home, without the story of their land, is whole', (folk) => {
    const base = createBlankChapter();
    base.quest.folk = [{ id: folk, x: 1, y: 1 }];
    const c = applyDraft(base, folk, withoutUnmet(ownDraft(folk), []), 'replace');
    expect(nodesOf(c, folk).length).toBeGreaterThan(1);
    expect(diagnoseTalks(c)).toEqual([]);
    expect(JSON.stringify(c.quest.talks)).not.toMatch(/won:|bless:/);
    // and with it, all of it
    expect(nodesOf(applyDraft(base, folk, ownDraft(folk), 'replace'), folk)).toHaveLength(TALKS[folk].length);
  });
});

it('the graph gives each line a place of its own, and each link its two ends', () => {
  for (const folk of FOLK_IDS) {
    const g = talkGraph(TALKS[folk]);
    const boxes = [...g.boxes.values()];
    expect(boxes).toHaveLength(TALKS[folk].length);
    expect(new Set(boxes.map((b) => `${b.x},${b.y}`)).size).toBe(boxes.length);
    expect(g.links).toHaveLength(TALKS[folk].flatMap((n) => n.replies.filter((r) => r.to)).length);
    expect(boxes.every((b) => b.y + b.h <= g.h && b.x < g.w)).toBe(true);
  }
  expect(talkGraph([]).links).toEqual([]);
});
