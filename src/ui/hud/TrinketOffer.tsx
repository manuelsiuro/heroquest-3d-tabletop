// A fallen boss's or a reliquary's trinkets: the hero takes one (it replaces the one they wear) or
// leaves them. Shown in a quest once the step's animation is over, and on the results screen when
// the quest ended with the choice still open. Phones: the three cards stack; wider: side by side.
import type { TrinketId, TrinketOffer as Offer } from '../../engine/types';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Modal } from '../components/Modal';
import { trinketRule } from '../contentText';
import { ItemArt } from '../forge/itemArt';
import { FramedPortrait } from '../forge/parts';

export function TrinketOffer({ offer, worn, onPick }: { offer: Offer; worn?: TrinketId; onPick(id: TrinketId | null): void }) {
  useLang();
  const hero = t(`hero.${offer.hero}.name`);
  return (
    <Modal
      title={t('offer.title')}
      kicker={t(`offer.kicker.${offer.source}`)}
      wide
      footer={
        <button className="f-btn" onClick={() => onPick(null)}>
          {t('offer.leave')}
        </button>
      }
    >
      <div className="mb-3 flex items-center gap-3">
        <FramedPortrait cls={offer.hero} size={44} hot />
        <p className="min-w-0 text-[0.9rem] leading-snug text-[#cdbb98] italic">{t('offer.for', { hero })}</p>
      </div>
      {worn && (
        <div className="f-socket mb-3 flex items-center gap-2.5 px-3 py-2">
          <ItemArt id={worn} size={40} />
          <div className="min-w-0">
            <p className="f-kicker !text-[0.66rem]">{t('offer.worn')}</p>
            <p className="font-display text-[0.86rem] leading-tight font-bold text-[#f0dcb4]">{t(`item.${worn}.name`)}</p>
            <p className="text-[0.76rem] leading-snug text-[#a8977a]">{t('offer.replaces')}</p>
          </div>
        </div>
      )}
      <ul className="grid gap-2 sm:grid-cols-3">
        {offer.options.map((id, i) => (
          <li key={id} className="min-w-0">
            <button
              className="f-socket f-slot h-full w-full !flex-row !items-center !justify-start !gap-3 px-3 py-2.5 text-left sm:!flex-col sm:!gap-2 sm:px-4 sm:py-4 sm:text-center"
              onClick={() => onPick(id)}
              aria-label={t('offer.take', { item: t(`item.${id}.name`) })}
              data-autofocus={i === 0 ? true : undefined}
            >
              <ItemArt id={id} size={60} />
              <span className="min-w-0">
                <span className="block text-[0.92rem] leading-tight text-[#f0dcb4]">{t(`item.${id}.name`)}</span>
                <span className="mt-0.5 block font-[family-name:var(--font-book)] text-[0.82rem] leading-snug font-normal tracking-normal text-[#cdbb98] normal-case">
                  {trinketRule(id)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
