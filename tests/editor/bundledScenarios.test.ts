import { describe, expect, it, vi } from 'vitest';
import { QUESTS } from '../../src/content/quests';
import { validateQuest } from '../../src/engine/validate';
import { playQuest } from '../bot';
import { BUNDLED_SCENARIOS, getBundledScenarios } from '../../editor/core/bundledScenarios';
import { exportAsciiOverview, exportQuestTs, parseScenario, serializeScenario } from '../../editor/core/codec';
import { createBlankScenario } from '../../editor/core/grid';
import { deleteLibraryPack, EDITOR_KEYS, loadLibrary, restoreBundledLibrary, upsertLibraryPack } from '../../editor/core/storage';
import { ALL_BIOMES } from '../../editor/core/types';
import { diagnoseChapter } from '../../editor/core/validate';
import { registerEditorQuest } from '../../editor/runtime/questRegistry';
import { partyForPreset } from '../../editor/runtime/simulator';

describe('editor/core/bundledScenarios', () => {
  it('speak French to the player as the game does ("tu")', () => {
    const french = [JSON.stringify(BUNDLED_SCENARIOS)].flatMap((s) => [...s.matchAll(/"fr":"([^"]*)"/g)].map((m) => m[1]));
    expect(french.length).toBeGreaterThan(50);
    expect(french.filter((s) => /\b(vous|votre|vos)\b|[a-z]{2}ez\b/i.test(s))).toEqual([]);
  });

  it('provides 10 unique scenario packs covering all 10 biomes and all 6 objectives', () => {
    expect(BUNDLED_SCENARIOS).toHaveLength(10);
    const campaignIds = new Set(QUESTS.map((q) => q.id));
    const packIds = new Set<string>();
    const questIds = new Set<string>();
    const biomes = new Set<string>();
    const objectives = new Set<string>();

    for (const pack of BUNDLED_SCENARIOS) {
      expect(packIds.has(pack.id)).toBe(false);
      packIds.add(pack.id);
      const q = pack.chapters[0].quest;
      expect(questIds.has(q.id)).toBe(false);
      expect(campaignIds.has(q.id)).toBe(false);
      questIds.add(q.id);
      biomes.add(q.biome);
      objectives.add(q.objective.kind);
    }

    for (const b of ALL_BIOMES) {
      expect(biomes.has(b)).toBe(true);
    }
    for (const obj of ['escape', 'retrieve', 'slayEscape', 'seal', 'rescue', 'slay']) {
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

  it('seeds the library once on first load and restores deleted starter packs without overwriting user packs', () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: (i: number) => [...store.keys()][i] ?? null,
      get length() {
        return store.size;
      },
    } as Storage;

    vi.stubGlobal('localStorage', mockStorage);
    try {
      const seeded = loadLibrary();
      expect(seeded).toHaveLength(10);
      expect(store.get(EDITOR_KEYS.seeded)).toBe('v1');

      const userPack = createBlankScenario();
      userPack.id = 'user_custom_pack';
      upsertLibraryPack(userPack);
      deleteLibraryPack('pack_watchfire_gate');

      const afterDel = loadLibrary();
      expect(afterDel.some((p) => p.id === 'user_custom_pack')).toBe(true);
      expect(afterDel.some((p) => p.id === 'pack_watchfire_gate')).toBe(false);

      const restored = restoreBundledLibrary();
      expect(restored.added).toBe(1);
      expect(restored.packs.some((p) => p.id === 'user_custom_pack')).toBe(true);
      expect(restored.packs.some((p) => p.id === 'pack_watchfire_gate')).toBe(true);
      expect(restored.packs).toHaveLength(11);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('achieves healthy AI-bot balance across all 10 scenarios (5 seeds each)', () => {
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
          const party = partyForPreset(pack.partyPreset, ch.quest.order);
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
