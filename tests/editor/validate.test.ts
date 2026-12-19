import { describe, expect, it } from 'vitest';
import { QUESTS, questById } from '../../src/content/quests';
import { en } from '../../src/i18n/en';
import { fr } from '../../src/i18n/fr';
import { createBlankChapter } from '../../editor/core/grid';
import {
  applyQuickFix,
  computeReachability,
  diagnoseChapter,
  fixFrenchTypography,
  hasFrenchTypographyIssue,
} from '../../editor/core/validate';
import { registerEditorQuest } from '../../editor/runtime/questRegistry';

describe('editor/core/validate & runtime registry', () => {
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

    const reg = registerEditorQuest(ch, '__test_ephem_1');
    expect(questById(reg.questId).id).toBe('__test_ephem_1');
    expect((en as Record<string, string>)[`quest.${reg.questId}.title`]).toBe('Ephemeral Hall');
    expect((fr as Record<string, string>)[`quest.${reg.questId}.title`]).toBe('Salle éphémère');

    reg.dispose();
    expect(QUESTS.length).toBe(origCount);
    expect(Object.keys(en).length).toBe(origEnKeys);
    expect(Object.keys(fr).length).toBe(origFrKeys);
    expect(() => questById(reg.questId)).toThrow();
  });
});
