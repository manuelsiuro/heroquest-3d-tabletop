// The first pages of a campaign, before the camp: what happened, what is happening, and who was hired.
import { useState } from 'react';
import { OPENING, OPENING_AGAIN } from '../../content/ending';
import { t, useLang } from '../../i18n';
import type { MenuStage } from '../../render/title';
import { StoryFrame, StorySheet } from '../ending/StorySheet';
import { useMenuStage } from '../stage/menuStage';
import { reckoningName } from '../text';

/** What stands behind each page. */
const STAGE: Record<(typeof OPENING | typeof OPENING_AGAIN)[number], MenuStage> = { fall: 'gate', spring: 'map', four: 'company', again: 'gate' };

export function OpeningScreen({ cycle, onDone }: { cycle: number; onDone(): void }) {
  useLang();
  const [n, setN] = useState(0);
  const pages = cycle > 1 ? OPENING_AGAIN : OPENING;
  const id = pages[n];
  const last = n === pages.length - 1;
  useMenuStage(STAGE[id], { quest: 0, wide: [-0.2, 0], tall: [0, -0.25] });
  return (
    <StoryFrame>
      <StorySheet
        kicker={cycle > 1 ? reckoningName(cycle) : t('opening.kicker')}
        title={t(`opening.${id}`)}
        lines={[`opening.${id}.text`]}
        page={n}
        of={pages.length}
        next={t(last ? 'opening.begin' : 'ending.next')}
        skip={t('opening.skip')}
        onBack={n ? () => setN(n - 1) : undefined}
        onNext={last ? onDone : () => setN(n + 1)}
        onSkip={onDone}
      />
    </StoryFrame>
  );
}
