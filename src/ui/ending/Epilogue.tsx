// What became of everybody: one card after the other (content/ending.ts), over the map of the place each
// is told of.
import type { Ref } from 'react';
import type { EpiloguePage } from '../../engine/ending';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { FramedPortrait } from '../forge/parts';
import { TraderPortrait } from '../market/Trader';
import { StoryFrame, StorySheet } from './StorySheet';

/** `onTurn`: to another page; past the last one the book is closed. */
export function Epilogue({ pages, n, onTurn, panel }: { pages: readonly EpiloguePage[]; n: number; onTurn(n: number): void; panel: Ref<HTMLElement> }) {
  useLang();
  const { card, lines, heroes } = pages[n];
  const last = n === pages.length - 1;
  return (
    <StoryFrame panel={panel}>
      <StorySheet
        kicker={t('ending.epilogue')}
        title={t(`epilogue.${card.id}`)}
        face={card.face && <TraderPortrait id={card.face} size={72} hot />}
        lines={lines}
        page={n}
        of={pages.length}
        next={t(last ? 'ending.toCredits' : 'ending.next')}
        skip={t('ending.skip')}
        onBack={n ? () => onTurn(n - 1) : undefined}
        onNext={() => onTurn(n + 1)}
        onSkip={() => onTurn(pages.length)}
      >
        {heroes.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1.5">
            {heroes.map(({ cls, line }) => (
              <li key={cls} className="f-socket flex items-center gap-3 px-3 py-2">
                <FramedPortrait cls={cls} size={52} />
                <p className="min-w-0 text-[0.94rem] leading-snug text-[#e8d6b2]">{t(line)}</p>
              </li>
            ))}
          </ul>
        )}
      </StorySheet>
    </StoryFrame>
  );
}
