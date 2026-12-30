import { describe, expect, it } from 'vitest';
import { exportI18nSnippets, exportQuestTs, importCampaignQuest, serializeScenario } from '../../editor/core/codec';
import { parseScenario } from '../../src/scenario/parseScenario';
import { dropUnused, exportCsv, fixAllFrench, importCsv, lacks, parseCsv, rowId, setRowText, textRows, type TextRow } from '../../editor/core/textTable';
import type { ScenarioPack } from '../../src/scenario/pack';
import { applyQuickFix, diagnoseChapter } from '../../editor/core/validate';
import { storyPack } from '../fixtures/storyPack';

const find = (pack: ScenarioPack, key: string, chapter: number | null = 0) => textRows(pack).find((r) => r.key === key && r.chapter === chapter)!;
const taken = (pack: ScenarioPack, csv: string) => {
  const res = importCsv(pack, csv);
  if ('error' in res) throw new Error(res.error);
  return res;
};

describe('the table of texts', () => {
  it('holds every text once, and lacks none in the sample', () => {
    const rows = textRows(storyPack());
    expect(new Set(rows.map(rowId)).size).toBe(rows.length);
    expect(rows.filter(lacks)).toEqual([]);
    expect(rows.filter((r) => r.unused)).toEqual([]);
    expect(find(storyPack(), 'folk.ferry.shepherd')).toMatchObject({ kind: 'name' });
    expect(find(storyPack(), 'line').value.fr).toBe('Tout le monde paie.');
  });

  it('asks for what the quest names and says what nothing uses', () => {
    const pack = storyPack();
    const [c] = pack.chapters;
    c.quest.objective = { kind: 'retrieve', relic: 'bell' };
    c.quest.triggers = [{ id: 'w', when: { kind: 'round', n: 3 }, spawn: [], message: 'msg.rope' }];
    c.quest.talks!.shepherd![0].replies.push({ id: 'new' });
    c.i18n.messages['msg.old'] = { en: 'x', fr: 'x' };
    c.i18n.bosses['boss.ferry.toll.phase'] = { en: 'It rises.', fr: 'Il se relève.' };
    c.i18n.talks!['talk.shepherd.gone'] = { en: 'y', fr: 'y' };
    expect(textRows(pack).filter(lacks).map((r) => r.key)).toEqual(['bell', 'msg.rope', 'talk.shepherd.fare.new']);
    expect(textRows(pack).filter((r) => r.unused).map((r) => r.key)).toEqual(['msg.old', 'talk.shepherd.gone']);
    // an answer the game has words for may stay empty
    expect(find(pack, 'talk.shepherd.aboard.bye')).toMatchObject({ optional: true, game: { en: 'Farewell.' } });
    const { pack: clean, count } = dropUnused(pack);
    expect([count, textRows(clean).some((r) => r.unused)]).toEqual([2, false]);
  });

  it('asks for what a boss with a lair says when it goes there', () => {
    const pack = storyPack();
    const [c] = pack.chapters;
    const boss = c.quest.monsters.find((m) => m.name === 'boss.ferry.toll')!;
    Object.assign(boss, { boss: true, phase2At: 2, lair: [boss.x, boss.y] });
    const key = 'boss.ferry.toll.lair';
    const asked = () => diagnoseChapter(c, pack).filter((i) => i.message.includes(key)).length;
    expect([textRows(pack).filter(lacks).map((r) => r.key), asked()]).toEqual([[key], 1]);
    c.i18n.bosses[key] = { en: 'Down it goes.', fr: 'Il plonge.' };
    expect([textRows(pack).filter(lacks), asked(), dropUnused(pack).count]).toEqual([[], 0, 0]);
  });

  it('writes a text where it belongs', () => {
    const v = { en: 'E', fr: 'F' };
    for (const r of textRows(storyPack())) expect(textRows(setRowText(storyPack(), r, v)).find((x) => rowId(x) === rowId(r))!.value, rowId(r)).toEqual(v);
    const pack = setRowText(storyPack(), find(storyPack(), 'line'), { en: '', fr: '' });
    expect(pack.chapters[0].i18n).not.toHaveProperty('line');
  });

  it('puts all the French right, as the quick fix does for a chapter', () => {
    const pack = storyPack();
    pack.chapters[0].i18n.spoken!.fr = "L'eau monte !";
    pack.chapters[1].i18n.talks!['talk.shepherd.cold'].fr = "Qu'est-ce ?";
    expect(diagnoseChapter(pack.chapters[1], pack).some((i) => i.fixId === 'fix-fr-typography')).toBe(true);
    const { pack: fixed, count } = fixAllFrench(pack);
    expect(count).toBeGreaterThanOrEqual(2);
    expect(find(fixed, 'spoken').value.fr).toBe('L’eau monte\u202f!');
    expect(find(fixed, 'talk.shepherd.cold', 1).value.fr).toBe('Qu’est-ce\u202f?');
    expect(applyQuickFix(pack.chapters[1], 'fix-fr-typography').i18n).toEqual(fixed.chapters[1].i18n);
    expect(fixAllFrench(fixed).count).toBe(0);
  });
});

describe('the CSV of a translator', () => {
  const nasty = ['a, "b"\nc;d\te', '=1+1', "'=1+1", "''-x", '-5 gold', '@SUM(A1)', '\u002b33', "'tis", ' spaced ', '— Non.', '\n=2', '＝1'];

  it('goes out and comes back the same, formulas defused', () => {
    let pack = storyPack();
    const rows = textRows(pack).filter((r) => r.kind === 'talk');
    nasty.forEach((s, i) => (pack = setRowText(pack, rows[i], { en: s, fr: s })));
    const csv = exportCsv(pack);
    const read = parseCsv(csv);
    if ('error' in read) throw new Error(read.error);
    expect(read.rows).toHaveLength(textRows(pack).length + 1);
    for (const { cells } of read.rows) for (const c of cells) expect(c, c).not.toMatch(/^[=+\-@\t\r\n＝＋－＠]/);
    expect(taken(pack, csv)).toEqual({ pack, changed: 0, notes: [] });
    // onto the scenario as it was: every text comes over
    const back = taken(storyPack(), csv);
    expect([back.changed, textRows(back.pack)]).toEqual([nasty.length, textRows(pack).map((r) => ({ ...r }))]);
  });

  it('takes a spreadsheet’s own ways: “;”, columns moved, one language only, chapters put in another order', () => {
    const pack = storyPack();
    const moved = { ...pack, chapters: [pack.chapters[1], pack.chapters[0]] };
    const csv = 'Key;FR;Kind;Chapter\nline;"Payez ; tous.\r\nTous.";chapter;1 ferry\n;;;\ntitle;;chapter;1 ferry\n';
    const res = taken(moved, csv);
    expect(res.changed).toBe(1);
    expect(find(res.pack, 'line', 1).value).toEqual({ en: 'Everyone pays.', fr: 'Payez ; tous.\nTous.' });
    // an empty cell takes nothing away
    expect(find(res.pack, 'title', 1).value.fr).toBe('Caveau sans titre');
  });

  it('leaves out, and says, what is not the scenario’s', () => {
    const res = taken(storyPack(), 'chapter,kind,key,en,fr\n1 ferry,message,settings.reset,a,b\n9 nowhere,chapter,title,a,b\n1 ferry,chapter,__proto__,a,b\n1 ferry,chapter,goal,a,b,c\n1 ferry,chapter,brief,x,y\n1 ferry,chapter,brief,z,z\n');
    expect([res.changed, res.notes.length]).toEqual([1, 5]);
    expect(find(res.pack, 'brief').value).toEqual({ en: 'x', fr: 'y' });
    expect(res.notes[0]).toContain('Line 2');
  });

  it.each([
    ['', 'empty'],
    ['a,b\n1,2', 'must name the columns'],
    ['chapter,kind,key\n', 'neither'],
    ['chapter,kind,key,en\n1,chapter,title,"never', 'Line 2: a quoted text is never closed'],
    ['chapter,kind,key,en\n1,chapter,title,"a"b', 'after a closing quote'],
    ['\u0000PNG', 'must name the columns'],
    ['x'.repeat(4_000_001), 'too large'],
  ])('refuses a file that is no such table (%#)', (csv, why) => {
    expect(importCsv(storyPack(), csv)).toEqual({ error: expect.stringContaining(why) });
  });
});

describe('the story in a file', () => {
  it('comes back as it went, and an older file without it too', () => {
    const pack = storyPack();
    const { pack: back } = parseScenario(serializeScenario(pack));
    expect(back!.chapters.map((c) => c.quest)).toEqual(pack.chapters.map((c) => c.quest));
    const texts = (p: ScenarioPack) => textRows(p).map((r: TextRow) => [rowId(r), r.value]);
    expect(texts(back!)).toEqual(texts(pack));
    const old = storyPack();
    for (const c of old.chapters) delete c.i18n.talks, delete c.i18n.line, delete c.i18n.spoken, delete c.quest.talks;
    const { i18n } = parseScenario(serializeScenario(old)).pack!.chapters[0];
    expect(['line', 'spoken', 'talks'].filter((k) => k in i18n)).toEqual([]);
  });

  it.each([
    [{ nobody: [] }, 'talks: unknown "nobody"'],
    [{ constructor: [] }, 'unknown "constructor"'],
    [[], 'talks must be a table'],
    [{ pell: {} }, 'talks pell must be a list'],
    [{ pell: [{ id: 'a' }] }, 'talks pell: step 1: replies must be a list'],
    [{ pell: [{ id: 'a', replies: [] }, { id: 'a', replies: [] }] }, 'two lines are named "a"'],
    [{ pell: [{ id: 'a', when: { has: 'x' }, replies: [] }] }, 'has must be a list'],
    [{ pell: [{ id: 'a', replies: [{ id: 'r', gold: -5 }] }] }, 'gold must be a whole number'],
    [{ pell: [{ id: 'a', replies: [{ id: 'r', items: ['crown'] }] }] }, 'unknown "crown"'],
    [{ pell: [{ id: 'a', replies: [{ id: 'r', to: 4 }] }] }, 'to must be one line of text'],
    [{ pell: [{ id: 'a', replies: [{ id: 'r', bye: 'yes' }] }] }, 'bye can only be true'],
  ])('a hostile conversation is refused with its place (%#)', (talks, why) => {
    const raw = JSON.parse(serializeScenario(storyPack())) as { chapters: Array<{ quest: { talks: unknown } }> };
    raw.chapters[0].quest.talks = talks;
    expect(parseScenario(JSON.stringify(raw)).error).toContain(why);
  });

  it('texts of the wrong shape are only empty', () => {
    const raw = JSON.parse(serializeScenario(storyPack())) as { chapters: Array<{ i18n: Record<string, unknown> }> };
    Object.assign(raw.chapters[0].i18n, { line: 'x', spoken: { en: 5 }, talks: { 'talk.shepherd.fare': null } });
    const { i18n } = parseScenario(JSON.stringify(raw)).pack!.chapters[0];
    expect(i18n).not.toHaveProperty('line');
    expect([i18n.spoken, i18n.talks!['talk.shepherd.fare']]).toEqual([{ en: '', fr: '' }, { en: '', fr: '' }]);
  });

  it('is in the exported code', () => {
    const [c] = storyPack().chapters;
    const { en, fr } = exportI18nSnippets(c);
    expect(en).toContain(`'foe.ferry.line': "Everyone pays."`);
    expect(fr).toContain(`'result.ferry.spoken': "La corde`);
    expect(fr).toContain(`'talk.shepherd.again': "Attention à la marche."`);
    expect(exportQuestTs(c)).toContain(`{ id: 'debt', when: { has: ['fare:owed'], not: ['fare:paid'] }, replies:`);
  });

  it('a chapter of the campaign brings its own spoken words', () => {
    const { i18n } = importCampaignQuest('throne')!;
    expect(i18n.spoken!.fr).toBeTruthy();
    expect(i18n.line!.en).toBeTruthy();
  });
});
