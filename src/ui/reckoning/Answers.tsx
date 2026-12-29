// What a Reckoning brings, in numbers: how much harder its foes are, what it pays, and its levels.
import type { ReactNode } from 'react';
import type { RegionId } from '../../content/world/region';
import { levelEvery } from '../../engine/campaign';
import { CAMPAIGN } from '../../content/growth';
import { RECKONING, answerOf, cyclePay, cycleOf, stepsHarder, type Again } from '../../content/reckoning';
import { t } from '../../i18n';

export const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="f-socket px-3.5 py-3">
    <h3 className="f-kicker mb-1">{title}</h3>
    <div className="flex flex-col gap-1.5 text-[0.92rem] leading-snug text-[#e3d3b4]">{children}</div>
  </section>
);

/** `land`: the levels come faster where there are fewer chapters. */
export function Answers({ again, land }: { again: Again; land?: RegionId }) {
  const answer = answerOf(again);
  if (!answer) return null;
  return (
    <div className="flex flex-col gap-2">
      <Part title={t('reckoning.foes')}>
        <p>{t('reckoning.foes.text', { atk: Math.round(answer.atk[0]), body: Math.round(answer.body[0]), elites: Math.round(answer.elites[0] * 100) })}</p>
        {cycleOf(again) >= RECKONING.hardest && <p className="text-[#cdbb98]">{t('reckoning.foes.steady')}</p>}
      </Part>
      <Part title={t('reckoning.pays')}>
        <p>{t('reckoning.pays.text', { pay: Math.round(cyclePay(again) * 100), luck: Math.round(stepsHarder(again) * RECKONING.luck * 100) })}</p>
        {cycleOf(again) <= RECKONING.hardest && <p>{t('reckoning.levels', { n: levelEvery({ region: land }), max: CAMPAIGN.maxLevel })}</p>}
      </Part>
    </div>
  );
}
