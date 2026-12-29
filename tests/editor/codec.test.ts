import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../../src/content/quests';
import { validateQuest } from '../../src/engine/validate';
import { exportAsciiOverview, exportI18nSnippets, exportQuestTs, importCampaignQuest, importGeneratedDelve, serializeScenario } from '../../editor/core/codec';
import { parseScenario } from '../../src/scenario/parseScenario';
import { createBlankScenario } from '../../editor/core/grid';

describe('editor/core/codec', () => {
  it('imports every land’s campaign quests with valid data and real EN/FR text', () => {
    for (const q of CHAPTERS.values()) {
      const ch = importCampaignQuest(q.id);
      expect(ch).not.toBeNull();
      expect(validateQuest(ch!.quest)).toEqual([]);
      expect(ch!.i18n.title.en.length).toBeGreaterThan(0);
      expect(ch!.i18n.title.fr.length).toBeGreaterThan(0);
      expect(ch!.i18n.brief.en.length).toBeGreaterThan(0);
      expect(ch!.i18n.goal.en.length).toBeGreaterThan(0);
    }
  });

  it('imports generated Deep Vaults delve floors cleanly', () => {
    const ch = importGeneratedDelve({ size: 'long', floors: 2, floor: 0, seed: 3 });
    expect(ch.quest.id).toBe('delve-long-2-0-3');
    expect(validateQuest(ch.quest)).toEqual([]);
  });

  it('generates clean TypeScript quest files, i18n snippets, and ASCII overview', () => {
    const ch = importCampaignQuest('ashgate')!;
    const ts = exportQuestTs(ch);
    expect(ts).toContain('export const ASHGATE: QuestDef =');
    expect(ts).toContain("id: 'ashgate'");
    expect(ts).toContain("biome: 'gate'");

    const i18n = exportI18nSnippets(ch);
    expect(i18n.en).toContain("'quest.ashgate.title':");
    expect(i18n.fr).toContain("'quest.ashgate.title':");

    const ascii = exportAsciiOverview(ch.quest);
    expect(ascii).toContain('== ashgate');
    expect(ascii).toContain('valid');
  });

  it('round-trips full ScenarioPack JSON and standalone QuestDef JSON', () => {
    const pack = createBlankScenario();
    const raw = serializeScenario(pack);
    const parsed = parseScenario(raw);
    expect(parsed.error).toBeUndefined();
    expect(parsed.pack?.id).toBe(pack.id);
    expect(parsed.pack?.chapters).toHaveLength(1);

    const questOnly = parseScenario(JSON.stringify(pack.chapters[0].quest));
    expect(questOnly.error).toBeUndefined();
    expect(questOnly.pack?.chapters[0].quest.id).toBe(pack.chapters[0].quest.id);

    const bad = parseScenario('{ not valid json');
    expect(bad.error).toBeTruthy();
    const unknown = parseScenario('{"hello":"world"}');
    expect(unknown.error).toBeTruthy();

    // Preserves updatedAt timestamp
    const tsPack = { ...pack, updatedAt: 1700000000000 };
    const reparsed = parseScenario(JSON.stringify(tsPack));
    expect(reparsed.pack?.updatedAt).toBe(1700000000000);
  });

  it('escapes quotes, JSDoc terminators, and numeric quest IDs in TS export', () => {
    const ch = importCampaignQuest('ashgate')!;
    ch.quest.id = '01_test';
    ch.i18n.title.en = "King's */ Vault";
    ch.quest.triggers = [{ id: 'w1', when: { kind: 'round', n: 3 }, spawn: [], message: 'msg "a": 1' }];
    const ts = exportQuestTs(ch);
    expect(ts).toContain('export const QUEST_01_TEST: QuestDef =');
    expect(ts).not.toContain("King's */");
    expect(ts).toContain('*\\/');
    expect(ts).toContain('"a": 1');

    // Guard ASCII overview on empty/0-start maps
    const emptyAscii = exportAsciiOverview({ ...ch.quest, map: [], start: [] });
    expect(emptyAscii).toContain('empty map');
  });
});
