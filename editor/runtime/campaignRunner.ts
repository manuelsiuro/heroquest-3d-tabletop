// Many simulated campaigns at once, in Web Workers; on the page itself, one at a time, where there are none.

import type { ScenarioPack } from '../../src/scenario/pack';
import { playCampaign, type CampaignOptions, type CampaignRun } from './campaignSimulator';
import type { Answer, Job } from './campaignWorker';

const MOST_WORKERS = 4;

/** Plays every job; `onRun` is told of each one as it ends, by its index. Aborting stops at once and resolves. */
export async function runCampaigns(jobs: readonly Job[], onRun: (job: number, run: CampaignRun) => void, signal?: AbortSignal): Promise<void> {
  const workers: Worker[] = [];
  let next = 0;
  const lane = async () => {
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('./campaignWorker.ts', import.meta.url), { type: 'module' });
      workers.push(worker);
    } catch {
      // no workers here: played on the page
    }
    while (next < jobs.length && !signal?.aborted) {
      const k = next++;
      const run = await (worker ? ask(worker, jobs[k], signal) : playHere(jobs[k]));
      if (run && !signal?.aborted) onRun(k, run);
    }
  };
  const lanes = typeof Worker === 'undefined' ? 1 : Math.max(1, Math.min(MOST_WORKERS, jobs.length, (navigator.hardwareConcurrency || 2) - 1));
  try {
    await Promise.all(Array.from({ length: lanes }, lane));
  } finally {
    for (const w of workers) w.terminate();
  }
}

function ask(worker: Worker, job: Job, signal?: AbortSignal): Promise<CampaignRun | null> {
  return new Promise((resolve, reject) => {
    const stop = () => resolve(null);
    signal?.addEventListener('abort', stop, { once: true });
    worker.onmessage = (e: MessageEvent<Answer>) => {
      signal?.removeEventListener('abort', stop);
      if ('run' in e.data) resolve(e.data.run);
      else reject(new Error(e.data.error));
    };
    worker.onerror = (e) => reject(new Error(e.message || 'The simulation could not be loaded.'));
    worker.postMessage(job);
  });
}

async function playHere(job: Job): Promise<CampaignRun> {
  // the page may draw and answer between two campaigns
  await new Promise((r) => setTimeout(r, 0));
  return playCampaign(job.pack, job.options, job.seed);
}

/** The company the bot brings to chapter `index` of the pack, and what it remembers; null when it is beaten on the way. */
export async function companyAt(pack: ScenarioPack, index: number, options: Omit<CampaignOptions, 'until'>, seed: number, signal?: AbortSignal): Promise<CampaignRun | null> {
  let found: CampaignRun | null = null;
  await runCampaigns([{ pack, options: { ...options, until: index }, seed }], (_, run) => (found = run), signal);
  return (found as CampaignRun | null)?.lostAt === null ? found : null;
}
