// The first pages of a campaign, before the camp: what happened, what is happening, and who was hired.
import { useState } from 'react';
import { OPENING } from '../../content/ending';
import { t, useLang } from '../../i18n';
import type { MenuStage } from '../../render/title';
import { StoryFrame, StorySheet } from '../ending/StorySheet';
import { useMenuStage } from '../stage/menuStage';

/** What stands behind each page. */
const STAGE: Record<(typeof OPENING)[number], MenuStage> = { fall: 'gate', spring: 'map', four: 'company' };

export function OpeningScreen({ onDone }: { onDone(): void }) {
  useLang();
  const [n, setN] = useState(0);
  const id = OPENING[n];
  const last = n === OPENING.length - 1;
  useMenuStage(STAGE[id], { quest: 0, wide: [-0.2, 0], tall: [0, -0.25] });
  return (
    <StoryFrame>
      <StorySheet
        kicker={t('opening.kicker')}
        title={t(`opening.${id}`)}
        lines={[`opening.${id}.text`]}
        page={n}
        of={OPENING.length}
        next={t(last ? 'opening.begin' : 'ending.next')}
        skip={t('opening.skip')}
        onBack={n ? () => setN(n - 1) : undefined}
        onNext={last ? onDone : () => setN(n + 1)}
        onSkip={onDone}
      />
    </StoryFrame>
  );
}
