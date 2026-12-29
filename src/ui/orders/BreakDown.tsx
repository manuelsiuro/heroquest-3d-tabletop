// The smith takes a hero's spare finds apart, for the fittings orders need: always asked about first.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { FindId } from '../../content/finds/finds';
import { gradeOf } from '../../content/finds/grades';
import { fittingsOf } from '../../content/trophies';
import type { CampDo } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import { breakable, breakWarnings } from '../../engine/orders';
import { sellPrice } from '../../engine/market';
import type { HeroClass } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { Confirm } from '../components/Modal';
import { GradeTag } from '../forge/grade';
import { FindArt, PartArt } from '../forge/itemArt';

export function BreakDown({ campaign, who, act }: { campaign: Campaign; who: HeroClass; act: CampDo }) {
  const [asked, setAsked] = useState<FindId | null>(null);
  const h = campaign.party.find((x) => x.cls === who)!;
  const ids = breakable(h).sort((a, b) => gradeOf(a) - gradeOf(b));
  const words = (id: FindId) => ({ item: t(`item.${id}.name`), n: fittingsOf(gradeOf(id)) });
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
            <span className="f-num">+{fittingsOf(gradeOf(id))}</span>
            <PartArt id="fitting" size={28} />
          </button>
        </li>
      ))}
      {!ids.length && <li className="px-1 text-[0.76rem] text-[#a8977a]">{t('salvage.nothing', { hero: t(`hero.${who}.name`) })}</li>}
      {asked &&
        // (out of the stall's panel, which would cut it)
        createPortal(
          <Confirm
            title={t('salvage.title')}
            warnings={breakWarnings(campaign.party, asked).map((w) => t(`salvage.warn.${w}`, words(asked)))}
            text={t('salvage.sure', { ...words(asked), gold: sellPrice(h, 'smith', { find: asked }) })}
            yes={t('salvage.yes')}
            onNo={() => setAsked(null)}
            onYes={() => {
              audio.play('break');
              setAsked(null);
              act({ t: 'breakDown', hero: who, id: asked });
            }}
          />,
          document.body,
        )}
    </>
  );
}
