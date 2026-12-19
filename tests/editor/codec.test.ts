import { describe, expect, it } from 'vitest';
import { QUESTS } from '../../src/content/quests';
import { validateQuest } from '../../src/engine/validate';
import {
  exportAsciiOverview,
  exportI18nSnippets,
  exportQuestTs,
  importCampaignQuest,
  importGeneratedDelve,
  parseScenario,
  serializeScenario,
} from '../../editor/core/codec';
import { createBlankScenario } from '../../editor/core/grid';

describe('editor/core/codec', () => {
  it('imports every official campaign quest with valid data and real EN/FR text', () => {
    for (const q of QUESTS) {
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
  });
});
