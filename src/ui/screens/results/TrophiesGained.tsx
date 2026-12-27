// The trophies a won quest put in the pouch, and how near they bring the goal.
import type { Campaign } from '../../../engine/campaign';
import { pouchOf } from '../../../engine/orders';
import { partsIn } from '../../../engine/pouch';
import type { GameState } from '../../../engine/types';
import { t } from '../../../i18n';
import { orderWords, PartCounts } from '../../orders/parts';

export function TrophiesGained({ end, campaign }: { end: GameState; campaign: Campaign }) {
  const got = end.hunt?.got ?? {};
  if (!partsIn(got)) return null;
  const { goal, held } = pouchOf(campaign);
  return (
    <section className="flex w-full flex-col items-center gap-1.5">
      <h2 className="f-kicker self-start">{t('result.trophies')}</h2>
      <PartCounts parts={got} label={t('result.trophies')} />
      {goal && (
        <p className="text-[0.84rem] text-[#e8c27a]">
          <span className="font-bold">{t(`item.${goal}.name`)}</span> · {orderWords(goal, held)}
        </p>
      )}
    </section>
  );
}
