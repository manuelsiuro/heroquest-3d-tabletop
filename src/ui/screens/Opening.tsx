// The first pages of a campaign, before anything else: what happened, what is happening, and who was hired.
import { useState } from 'react';
import { cycleOf } from '../../content/reckoning';
import type { Campaign } from '../../engine/campaign';
import { openingOf } from '../../engine/ending';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { StoryFrame, StorySheet } from '../ending/StorySheet';
import { landName, landPicture } from '../lands';
import { useMenuStage } from '../stage/menuStage';
import { reckoningName } from '../text';

/** What stands behind each page of Harrow Vale's (another land's: its picture, then the company). */
const STAGE = ['gate', 'map'] as const;

export function OpeningScreen({ campaign, onDone }: { campaign: Campaign; onDone(): void }) {
  useLang();
  const [n, setN] = useState(0);
  const pages = openingOf(campaign);
  const cycle = cycleOf(campaign);
  const page = pages[n];
  const last = n === pages.length - 1;
  const land = campaign.region;
  useMenuStage(last && pages.length > 1 ? 'company' : STAGE[Math.min(n, land ? 0 : 1)], { quest: 0, land, wide: [-0.2, 0], tall: [0, -0.25] });
  return (
    <>
      {land && !(last && pages.length > 1) && <div className="land-sky" style={{ backgroundImage: `url(${landPicture(land)})` }} aria-hidden="true" />}
      <StoryFrame>
        <StorySheet
          kicker={cycle > 1 ? reckoningName(cycle) : land ? landName(land) : t('opening.kicker')}
          title={t(page)}
          lines={[`${page}.text`]}
          page={n}
          of={pages.length}
          next={t(last ? (land ? 'opening.road' : 'opening.begin') : 'ending.next')}
          skip={t('opening.skip')}
          onBack={n ? () => setN(n - 1) : undefined}
          onNext={last ? onDone : () => setN(n + 1)}
          onSkip={onDone}
        />
      </StoryFrame>
    </>
  );
}
