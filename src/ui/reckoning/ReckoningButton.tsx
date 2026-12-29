// At the camp of a company that has begun again: which Reckoning this is and the oaths it keeps, one of
// which may be laid down here, and the stories it ended before.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { cycleOf, type OathId } from '../../content/reckoning';
import { REGIONS } from '../../content/world/regions';
import { wayKey } from '../../content/world/regions/keys';
import type { CampDo } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import type { PastStory } from '../../engine/reckoning';
import { audio } from '../../game/audio';
import { getLang, landKey, t } from '../../i18n';
import { Confirm, Modal } from '../components/Modal';
import { Icon } from '../forge/icons';
import { landName } from '../lands';
import { companyTitle, pair, reckoningName } from '../text';
import { Answers } from './Answers';
import { OathWords, oathSum } from './oaths';

export function ReckoningButton({ campaign: c, act, onStory }: { campaign: Campaign; act: CampDo; /** Reads the ending of its nth story again. */ onStory(n: number): void }) {
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState<OathId | null>(null);
  const name = reckoningName(cycleOf(c));
  const oaths = c.oaths ?? [];
  return (
    <>
      <button className="f-btn !min-h-11 !px-3 !text-[0.84rem]" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Icon name="scroll" size={16} />
        {name}
        {oaths.length > 0 && <span className="text-[#e8c27a]">· {t('reckoning.oathsKept', { n: oaths.length })}</span>}
      </button>
      {open &&
        createPortal(
          <Modal title={name} kicker={companyTitle(cycleOf(c)) ?? undefined} onClose={() => setOpen(false)}>
            <Answers again={c} land={c.region} />
            <h3 className="f-kicker mt-4 mb-1.5">{t('oath.title')}</h3>
            <p className="mb-2 text-[0.9rem] leading-snug text-[#cdbb98]" role="status">{oathSum(oaths)}</p>
            <ul className="flex flex-col gap-1.5">
              {oaths.map((id) => (
                <li key={id} className="f-socket flex flex-col gap-2 px-3 py-2.5">
                  <OathWords id={id} />
                  <button className="f-btn !min-h-11 self-end !px-3 !text-[0.82rem]" aria-label={pair(t('oath.layDown'), t(`oath.${id}`))} onClick={() => setAsked(id)}>
                    {t('oath.layDown')}
                  </button>
                </li>
              ))}
            </ul>
            {Boolean(c.stories?.length) && (
              <>
                <h3 className="f-kicker mt-4 mb-1.5">{t('reckoning.stories')}</h3>
                <ul className="flex flex-col gap-1.5">{c.stories!.map((s, i) => <Story key={i} story={s} onRead={() => onStory(i)} />)}</ul>
              </>
            )}
          </Modal>,
          document.body,
        )}
      {asked &&
        createPortal(
          <Confirm
            title={t('oath.layDown.sure', { name: t(`oath.${asked}`) })}
            text={t('oath.layDown.text')}
            yes={t('oath.layDown')}
            onNo={() => setAsked(null)}
            onYes={() => {
              audio.play('page');
              act({ t: 'layDown', id: asked });
              setAsked(null);
            }}
          />,
          document.body,
        )}
    </>
  );
}

/** A story ended: its last word, what is known of it, and its epilogue to read again. */
function Story({ story: s, onRead }: { story: PastStory; onRead(): void }) {
  const land = s.region ?? 'vale';
  return (
    <li className="f-socket flex flex-col gap-1 px-3 py-2.5 text-[0.86rem] leading-snug text-[#cdbb98]">
      <span className="font-display text-[0.92rem] leading-tight font-bold text-[#f0dcb4]">{reckoningName(s.cycle)} · {landName(land)}</span>
      <span className="text-[#e8c27a]">{t('ending.lastWord')} · {t(wayKey(REGIONS[land], s.way))}</span>
      <span>
        {t(landKey('reckoning.story', land), { difficulty: t(`difficulty.${s.difficulty}`), days: s.days, vale: s.vale, works: s.works })}
        {s.ended > 0 && ` ${t('reckoning.story.date', { date: new Date(s.ended).toLocaleDateString(getLang(), { day: 'numeric', month: 'long', year: 'numeric' }) })}`}
      </span>
      {s.oaths.length > 0 && <span>{t('reckoning.story.oaths', { list: s.oaths.map((id) => t(`oath.${id}`)).join(', ') })}</span>}
      <button className="f-btn mt-1 !min-h-11 self-end !px-3 !text-[0.82rem]" onClick={onRead}>
        <Icon name="book" size={15} />
        {t('reckoning.story.read')}
      </button>
    </li>
  );
}
