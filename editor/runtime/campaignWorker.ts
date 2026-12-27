// Plays campaigns away from the page (./campaignRunner.ts): one message in, one campaign out.

import type { ScenarioPack } from '../../src/scenario/pack';
import { playCampaign, type CampaignOptions, type CampaignRun } from './campaignSimulator';

export interface Job {
  pack: ScenarioPack;
  options: CampaignOptions;
  seed: number;
}
export type Answer = { run: CampaignRun } | { error: string };

self.onmessage = (e: MessageEvent<Job>) => {
  const { pack, options, seed } = e.data;
  let answer: Answer;
  try {
    answer = { run: playCampaign(pack, options, seed) };
  } catch (err) {
    answer = { error: err instanceof Error ? err.message : String(err) };
  }
  self.postMessage(answer);
};
