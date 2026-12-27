// The simulated campaigns: it goes on while the author looks elsewhere in the editor.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PartyPreset, ScenarioPack } from '../../../src/scenario/pack';
import { runCampaigns } from '../../runtime/campaignRunner';
import { campaignReport, type CampaignOptions, type CampaignReport, type CampaignRun } from '../../runtime/campaignSimulator';

export interface SimRequest {
  /** One report for each. */
  presets: PartyPreset[];
  runs: number;
  startSeed: number;
  options: Omit<CampaignOptions, 'preset' | 'until'>;
}

export function useCampaignSim(onReports: (reports: CampaignReport[]) => void) {
  const [reports, setReports] = useState<CampaignReport[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const tell = useRef(onReports);
  tell.current = onReports;
  useEffect(() => () => abort.current?.abort(), []);

  const start = useCallback(async (pack: ScenarioPack, req: SimRequest) => {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    const jobs = req.presets.flatMap((preset) => Array.from({ length: req.runs }, (_, i) => ({ pack, options: { ...req.options, preset }, seed: req.startSeed + i })));
    const runs: Array<CampaignRun | undefined> = jobs.map(() => undefined);
    // by seed, whichever worker was the quickest
    const reportsNow = () =>
      req.presets.flatMap((preset, p) => {
        const mine = runs.slice(p * req.runs, (p + 1) * req.runs).filter((r) => r !== undefined);
        return mine.length ? [campaignReport(pack, { ...req.options, preset }, mine)] : [];
      });
    let done = 0;
    setError(null);
    setProgress({ done, total: jobs.length });
    try {
      await runCampaigns(
        jobs,
        (k, run) => {
          runs[k] = run;
          setProgress({ done: ++done, total: jobs.length });
          setReports(reportsNow());
        },
        ac.signal,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    // another run took its place: that one speaks from now on
    if (abort.current !== ac) return;
    if (done) tell.current(reportsNow());
    setProgress(null);
  }, []);
  const stop = useCallback(() => abort.current?.abort(), []);
  /** Stops and forgets: another scenario is open. */
  const clear = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
    setReports([]);
    setProgress(null);
    setError(null);
  }, []);
  return { reports, progress, error, start, stop, clear };
}
export type CampaignSim = ReturnType<typeof useCampaignSim>;
