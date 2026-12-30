import { describe, expect, it } from 'vitest';
import { parseDelveId } from '../../src/content/delve/spec';
import { QUESTS, questById } from '../../src/content/quests';
import { en } from '../../src/i18n/en';
import { fr } from '../../src/i18n/fr';
import { createBlankChapter } from '../../editor/core/grid';
import { placeMonster, updateMonster } from '../../editor/core/ops';
import {
  applyQuickFix,
  computeReachability,
  diagnoseChapter,
} from '../../editor/core/validate';
import { fixFrenchTypography, hasFrenchTypographyIssue } from '../../editor/core/french';
import { registerEditorQuest } from '../../editor/runtime/questRegistry';

describe('editor/core/validate & runtime registry', () => {
  it('points at the boss whose lair is not on the floor', () => {
    const ch = createBlankChapter();
    const q = placeMonster(ch.quest, 13, 5, 'orc', { boss: true }).quest;
    const index = q.monsters.length - 1;
    const issue = diagnoseChapter({ ...ch, quest: updateMonster(q, index, { phase2At: 1, lair: [0, 0] }) }).find((i) => i.message.includes('lair'));
    expect(issue).toMatchObject({ severity: 'error', tile: [13, 5], selection: { kind: 'monster', index } });
    expect(updateMonster(updateMonster(q, index, { lair: [13, 6] }), index, { lair: undefined }).monsters[index]).not.toHaveProperty('lair');
  });

  it('diagnoses valid blank chapter with zero errors', () => {
    const ch = createBlankChapter();
    const issues = diagnoseChapter(ch);
    expect(issues.filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('detects and fixes French typography issues matching game i18n rules', () => {
    const bad = "L'escalier est ferme !";
    expect(hasFrenchTypographyIssue(bad)).toBe(true);
    const fixed = fixFrenchTypography(bad);
    expect(hasFrenchTypographyIssue(fixed)).toBe(false);
    expect(fixed).toBe('L’escalier est ferme\u202f!');

    const ch = createBlankChapter();
    ch.i18n.goal.fr = bad;
    const issues = diagnoseChapter(ch);
    expect(issues.some((i) => i.fixId === 'fix-fr-typography')).toBe(true);
    const repaired = applyQuickFix(ch, 'fix-fr-typography');
    expect(hasFrenchTypographyIssue(repaired.i18n.goal.fr)).toBe(false);
  });

  it('warns of an id that is some land’s chapter', () => {
    for (const id of ['ashgate', 'lampfall', 'noonthrone', 'icenave', 'sawpit']) {
      const ch = createBlankChapter();
      ch.quest.id = id;
      expect(diagnoseChapter(ch).some((i) => i.message.includes('matches an official campaign quest')), id).toBe(true);
    }
  });

  it('applies quick fixes for unused themes and missing start tiles', () => {
    const ch = createBlankChapter();
    ch.quest.themes.Z = 'forge';
    ch.quest.start = [];
    const issues = diagnoseChapter(ch);
    expect(issues.some((i) => i.fixId === 'prune-unused-themes')).toBe(true);
    expect(issues.some((i) => i.fixId === 'fill-missing-starts')).toBe(true);

    const fixed1 = applyQuickFix(ch, 'prune-unused-themes');
    expect(fixed1.quest.themes.Z).toBeUndefined();
    const fixed2 = applyQuickFix(fixed1, 'fill-missing-starts');
    expect(fixed2.quest.start).toHaveLength(4);
  });

  it('computeReachability returns valid reachable mask for starter dungeon', () => {
    const ch = createBlankChapter();
    const r = computeReachability(ch.quest);
    expect(r).not.toBeNull();
    const [ex, ey] = ch.quest.exit!;
    expect(r!.strictReach[ey * r!.w + ex]).toBe(1);
  });

  it('registerEditorQuest temporarily registers and cleanly restores QUESTS, en, and fr', () => {
    const origCount = QUESTS.length;
    const origEnKeys = Object.keys(en).length;
    const origFrKeys = Object.keys(fr).length;

    const ch = createBlankChapter('ephemeral_test_vault', 0);
    ch.i18n.title = { en: 'Ephemeral Hall', fr: 'Salle éphémère' };

    const reg = registerEditorQuest(ch);
    expect(questById(reg.questId).id).toBe('ephemeral_test_vault');
    expect((en as Record<string, string>)[`quest.${reg.questId}.title`]).toBe('Ephemeral Hall');
    expect((fr as Record<string, string>)[`quest.${reg.questId}.title`]).toBe('Salle éphémère');

    reg.dispose();
    expect(QUESTS.length).toBe(origCount);
    expect(Object.keys(en).length).toBe(origEnKeys);
    expect(Object.keys(fr).length).toBe(origFrKeys);
    expect(() => questById(reg.questId)).toThrow();
  });

  it('handles stacked concurrent registerEditorQuest overlays without leaking i18n keys', () => {
    const origEnKeys = Object.keys(en).length;
    const ch1 = createBlankChapter('ov_one', 0);
    ch1.i18n.bosses = { 'boss.shared': { en: 'First', fr: 'Premier' } };
    const ch2 = createBlankChapter('ov_two', 0);
    ch2.i18n.bosses = { 'boss.shared': { en: 'Second', fr: 'Second' } };

    const r1 = registerEditorQuest(ch1);
    const r2 = registerEditorQuest(ch2);
    expect((en as Record<string, string>)['boss.shared']).toBe('Second');
    r1.dispose();
    expect((en as Record<string, string>)['boss.shared']).toBe('Second');
    r2.dispose();
    expect((en as Record<string, string>)['boss.shared']).toBeUndefined();
    expect(Object.keys(en).length).toBe(origEnKeys);
  });

  it('preserves valid parseDelveId when registering delve floors', () => {
    const ch = createBlankChapter('delve-long-3-1-42', 0);
    const reg = registerEditorQuest(ch);
    expect(parseDelveId(reg.questId)).toEqual(
      expect.objectContaining({ size: 'long', floors: 3, floor: 1 })
    );
    reg.dispose();
  });

  it('detects chasm conflicts, seal-altar errors, and fixes strongbox locks', () => {
    const ch = createBlankChapter();
    ch.quest.chests = [{ x: 14, y: 9, gold: 50, kind: 'ornate', locked: true }];
    const lockIssues = diagnoseChapter(ch);
    expect(lockIssues.some((i) => i.fixId === 'sync-strongbox-locks')).toBe(true);
    const lockFixed = applyQuickFix(ch, 'sync-strongbox-locks');
    expect(lockFixed.quest.chests[0].locked).toBeUndefined();

    const chChasm = createBlankChapter();
    chChasm.quest.terrain = [{ type: 'chasm', x: 14, y: 2 }]; // under exit
    const chasmIssues = diagnoseChapter(chChasm);
    expect(chasmIssues.some((i) => i.fixId === 'clear-chasm-conflicts')).toBe(true);
    const chasmFixed = applyQuickFix(chChasm, 'clear-chasm-conflicts');
    expect(chasmFixed.quest.terrain).toBeUndefined();

    const chSeal = createBlankChapter();
    chSeal.quest.objective = { kind: 'seal' };
    chSeal.quest.props = [{ id: 's1', type: 'shrine', x: 7, y: 2 }];
    expect(diagnoseChapter(chSeal).some((i) => i.message.includes('ward_altar'))).toBe(true);


    const reach = computeReachability(ch.quest);
    expect(reach?.foundReach).toBeDefined();
  });
});
