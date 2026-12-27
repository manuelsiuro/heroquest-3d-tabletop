// What the simulated games did on the maps, drawn over the plan, and the campaigns being simulated.

import { useMemo, useState } from 'react';
import type { QuestDef } from '../../../src/engine/types';
import { mapSize } from '../../core/grid';
import type { Trace } from '../../runtime/trace';
import { useCampaignSim } from '../campaign/useCampaignSim';
import { heatOf, type HeatKind } from '../HeatBar';

/** Some games' trace, and the map they were played on. */
interface Measured {
  quest: QuestDef;
  trace: Trace;
  games: number;
}

function sameSize(a: QuestDef, b: QuestDef): boolean {
  const [s, t] = [mapSize(a), mapSize(b)];
  return s.w === t.w && s.h === t.h;
}

export function useMeasures(quest: QuestDef) {
  const [byQuest, setByQuest] = useState<Record<string, Measured>>({});
  const [kind, setKind] = useState<HeatKind | null>(null);
  /** The answers a simulated company gives in conversations (the facts they add). */
  const [said, setSaid] = useState<string[]>([]);
  const sim = useCampaignSim(([{ pack, chapters }]) => {
    const played = chapters.flatMap((c, i): Array<[string, Measured]> => {
      const { quest } = pack.chapters[i];
      return c.games ? [[quest.id, { quest, trace: c.trace, games: c.games }]] : [];
    });
    setByQuest((was) => ({ ...was, ...Object.fromEntries(played) }));
  });

  const last = byQuest[quest.id];
  // a map of another size has other tiles
  const measured = last && sameSize(last.quest, quest) ? last : null;
  return {
    measured,
    kind,
    setKind,
    heat: useMemo(() => (measured && kind ? heatOf(measured.trace, kind) : null), [measured, kind]),
    record: (trace: Trace, games: number) => setByQuest((was) => ({ ...was, [quest.id]: { quest, trace, games } })),
    said,
    setSaid,
    sim,
    /** Another scenario is open: this says nothing of it, whatever its quests are called. */
    forget: () => {
      setByQuest({});
      setSaid([]);
      sim.clear();
    },
  };
}
