// Async AI balance simulator powered by the game's real bot (tests/bot.ts).

import { freshParty } from '../../src/engine/state';
import type { PartyHero } from '../../src/engine/types';
import { kitFor, playQuest } from '../../tests/bot';
import type { PartyPreset, ScenarioChapter } from '../core/types';
import { registerEditorQuest } from './questRegistry';

export interface SeedRunResult {
  seed: number;
  won: boolean;
  rounds: number;
  deaths: number;
  slain: number;
  totalMonsters: number;
  gold: number;
}

export interface SimulationReport {
  seeds: SeedRunResult[];
  winRate: number;
  avgRounds: number;
  avgDeaths: number;
  avgSlain: number;
  difficulty: 'Trivial' | 'Fair' | 'Challenging' | 'Brutal' | 'Impossible';
}

export function partyForPreset(preset: PartyPreset, questOrder: number): PartyHero[] {
  switch (preset) {
    case 'fresh':
      return freshParty();
    case 'mid':
      return kitFor(4);
    case 'veteran':
      return kitFor(9);
    case 'chapter':
    default:
      return kitFor(questOrder);
  }
}

export function classifyDifficulty(winRate: number): SimulationReport['difficulty'] {
  if (winRate >= 0.95) return 'Trivial';
  if (winRate >= 0.72) return 'Fair';
  if (winRate >= 0.45) return 'Challenging';
  if (winRate > 0.05) return 'Brutal';
  return 'Impossible';
}

function summarize(seeds: SeedRunResult[]): SimulationReport {
  const n = Math.max(1, seeds.length);
  const wins = seeds.filter((s) => s.won);
  const winRate = wins.length / n;
  const avgRounds = wins.length ? wins.reduce((a, b) => a + b.rounds, 0) / wins.length : seeds.reduce((a, b) => a + b.rounds, 0) / n;
  const avgDeaths = seeds.reduce((a, b) => a + b.deaths, 0) / n;
  const avgSlain = seeds.reduce((a, b) => a + b.slain, 0) / n;
  return {
    seeds,
    winRate,
    avgRounds,
    avgDeaths,
    avgSlain,
    difficulty: classifyDifficulty(winRate),
  };
}

export async function runBalanceSimulation(
  chapter: ScenarioChapter,
  opts: {
    preset: PartyPreset;
    runs: number;
    maxRounds?: number;
    onProgress?(done: number, total: number, partial: SimulationReport): void;
    signal?: AbortSignal;
  }
): Promise<SimulationReport> {
  const total = Math.max(1, Math.min(40, opts.runs));
  const maxRounds = opts.maxRounds ?? 60;
  const reg = registerEditorQuest(chapter, `__ed_sim_${Date.now()}`);
  const results: SeedRunResult[] = [];
  try {
    for (let seed = 1; seed <= total; seed++) {
      if (opts.signal?.aborted) break;
      const party = partyForPreset(opts.preset, reg.quest.order);
      const run = playQuest(reg.questId, party, seed, maxRounds);
      const s = run.state;
      results.push({
        seed,
        won: s.phase === 'won',
        rounds: s.round,
        deaths: s.heroes.filter((h) => !h.alive).length,
        slain: s.monsters.filter((m) => !m.alive).length,
        totalMonsters: s.monsters.length,
        gold: s.heroes.reduce((a, h) => a + h.gold, 0),
      });
      const partial = summarize(results);
      opts.onProgress?.(seed, total, partial);
      // Yield to browser event loop between runs so progress updates smoothly
      await new Promise((r) => setTimeout(r, 0));
    }
    return summarize(results);
  } finally {
    reg.dispose();
  }
}
