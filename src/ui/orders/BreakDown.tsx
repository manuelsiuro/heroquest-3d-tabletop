// The smith takes a hero's spare finds apart, for the fittings orders need: always asked about first.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { FindId } from '../../content/finds/finds';
import { gradeOf } from '../../content/finds/grades';
import { fittingsOf } from '../../content/trophies';
import type { Campaign } from '../../engine/campaign';
import { breakable, breakDown, breakWarnings } from '../../engine/orders';
import { sellPrice } from '../../engine/market';
import type { HeroClass } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { Confirm } from '../components/Modal';
import { GradeTag } from '../forge/grade';
import { FindArt } from '../forge/itemArt';
import { partName } from './parts';

export function BreakDown({ campaign, who, onChange }: { campaign: Campaign; who: HeroClass; onChange(c: Campaign): void }) {
  const [asked, setAsked] = useState<FindId | null>(null);
  const h = campaign.party.find((x) => x.cls === who)!;
  const ids = breakable(h).sort((a, b) => gradeOf(a) - gradeOf(b));
  const words = (id: FindId) => {
    const n = fittingsOf(gradeOf(id));
    return { item: t(`item.${id}.name`), n, what: partName('fitting', n) };
  };
  return (
    <>
      <li className="px-1 pt-2">
        <h4 className="f-kicker">{t('salvage.title')}</h4>
        <p className="text-[0.82rem] leading-snug text-[#cdbb98]">{t('salvage.desc')}</p>
      </li>
      {ids.map((id) => (
        <li key={id} className="f-socket flex items-center gap-2.5 px-2.5 py-2">
          <FindArt id={id} size={40} />
          <div className="min-w-0 flex-1">
            <h4 className="font-display text-[0.92rem] leading-tight font-bold text-[#f0dcb4]">{t(`item.${id}.name`)}</h4>
            <GradeTag grade={gradeOf(id)} />
          </div>
          <button className="f-btn shrink-0 !min-h-11 !px-2.5 !text-[0.82rem]" aria-label={t('salvage.for', words(id))} onClick={() => setAsked(id)}>
            {t('salvage.gain', words(id))}
          </button>
        </li>
      ))}
      {!ids.length && <li className="px-1 text-[0.76rem] text-[#a8977a]">{t('salvage.nothing', { hero: t(`hero.${who}.name`) })}</li>}
      {asked &&
        // (out of the stall's panel, which would cut it)
        createPortal(
          <Confirm
            title={t('salvage.title')}
            text={[...breakWarnings(campaign.party, asked).map((w) => t(`salvage.warn.${w}`, words(asked))), t('salvage.sure', { ...words(asked), gold: sellPrice(h, 'smith', { find: asked }) })].join(' ')}
            yes={t('salvage.yes')}
            onNo={() => setAsked(null)}
            onYes={() => {
              audio.play('break');
              setAsked(null);
              onChange(breakDown(campaign, who, asked));
            }}
          />,
          document.body,
        )}
    </>
  );
}
