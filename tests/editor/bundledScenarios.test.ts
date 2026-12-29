import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../../src/content/quests';
import { REGION_LIST } from '../../src/content/world/regions';
import { validateQuest } from '../../src/engine/validate';
import { playQuest } from '../../bot/bot';
import { BUNDLED_SCENARIOS, getBundledScenarios } from '../../src/scenario/bundled';
import { exportAsciiOverview, exportQuestTs, serializeScenario } from '../../editor/core/codec';
import { parseScenario } from '../../src/scenario/parseScenario';
import { ALL_BIOMES } from '../../editor/core/types';
import { isOpenAir } from '../../editor/runtime/previewCatalog';
import { diagnoseChapter } from '../../editor/core/validate';
import { registerEditorQuest } from '../../editor/runtime/questRegistry';
import { partyForPreset } from '../../editor/runtime/simulator';

describe('the bundled scenarios', () => {
  it('speak French to the player as the game does ("tu")', () => {
    const french = [JSON.stringify(BUNDLED_SCENARIOS)].flatMap((s) => [...s.matchAll(/"fr":"([^"]*)"/g)].map((m) => m[1]));
    expect(french.length).toBeGreaterThan(50);
    expect(french.filter((s) => /\b(vous|votre|vos)\b|[a-z]{2}ez\b/i.test(s))).toEqual([]);
  });

  it('provides unique scenario packs covering all 10 biomes under ground, the lands beyond the vale and all 7 objectives', () => {
    expect(BUNDLED_SCENARIOS).toHaveLength(14);
    const packIds = new Set<string>();
    const questIds = new Set<string>();
    const biomes = new Set<string>();
    const objectives = new Set<string>();

    for (const pack of BUNDLED_SCENARIOS) {
      expect(packIds.has(pack.id)).toBe(false);
      packIds.add(pack.id);
      const q = pack.chapters[0].quest;
      expect(questIds.has(q.id)).toBe(false);
      expect(CHAPTERS.has(q.id)).toBe(false);
      questIds.add(q.id);
      biomes.add(q.biome);
      objectives.add(q.objective.kind);
    }

    for (const b of ALL_BIOMES.filter((b) => !isOpenAir(b))) {
      expect(biomes.has(b)).toBe(true);
    }
    for (const { id, lands } of REGION_LIST) if (id !== 'vale') expect(lands.some((l) => biomes.has(l)), id).toBe(true);
    for (const obj of ['escape', 'retrieve', 'slayEscape', 'seal', 'rescue', 'slay', 'hold']) {
      expect(objectives.has(obj)).toBe(true);
    }
  });

  it('passes validateQuest and diagnoseChapter with 0 errors and 0 warnings on every scenario', () => {
    const failures: string[] = [];
    for (const pack of getBundledScenarios()) {
      const ch = pack.chapters[0];
      const vErrs = validateQuest(ch.quest);
      const issues = diagnoseChapter(ch);
      if (vErrs.length > 0 || issues.length > 0) {
        failures.push(
          `${pack.id}:\n  validate: ${JSON.stringify(vErrs)}\n  diagnose: ${JSON.stringify(issues.map((i) => `${i.severity}:${i.message}`))}`
        );
      }

      // Verify clean export & JSON round-trip
      const ts = exportQuestTs(ch);
      expect(ts).toContain('export const ');
      const ascii = exportAsciiOverview(ch.quest);
      if (vErrs.length === 0) expect(ascii).toContain('valid');
      const parsed = parseScenario(serializeScenario(pack));
      expect(parsed.error).toBeUndefined();
      expect(parsed.pack?.id).toBe(pack.id);
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });

  it('achieves healthy AI-bot balance across all the scenarios (5 seeds each)', () => {
    const summary: string[] = [];
    const low: string[] = [];
    for (const pack of getBundledScenarios()) {
      const ch = pack.chapters[0];
      const reg = registerEditorQuest(ch);
      try {
        let wins = 0;
        let totalRounds = 0;
        let totalDeaths = 0;
        const seeds = 5;
        for (let seed = 1; seed <= seeds; seed++) {
          const party = partyForPreset(pack.partyPreset, ch.quest.order, seed);
          const run = playQuest(reg.questId, party, seed, 60);
          const s = run.state;
          if (s.phase === 'won') wins++;
          totalRounds += s.round;
          totalDeaths += s.heroes.filter((h) => !h.alive).length;
        }
        const winRate = wins / seeds;
        const avgR = (totalRounds / seeds).toFixed(1);
        const avgD = (totalDeaths / seeds).toFixed(2);
        const line = `  #${ch.quest.order} ${pack.title.en.padEnd(22)} (${ch.quest.biome.padEnd(9)} / ${ch.quest.objective.kind.padEnd(10)}) -> win ${Math.round(winRate * 100)}% | avg ${avgR}r | deaths ${avgD}`;
        summary.push(line);
        if (winRate < 0.4) low.push(line);
      } finally {
        reg.dispose();
      }
    }
    console.log('\n=== Bundled Scenario Balance Report ===\n' + summary.join('\n') + '\n');
    expect(low, `win rate too low:\n${low.join('\n')}`).toEqual([]);
  }, 60000);
});
