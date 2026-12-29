// The scenarios of the host, for a table of several: which one the company plays beside its story.
import { useState } from 'react';
import { talePaused } from '../../table/plays';
import type { Shown } from '../../table/protocol';
import type { PackNote } from '../../table/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { Confirm } from '../components/Modal';
import { Icon } from '../forge/icons';
import { SetOut } from '../scenario/SetOut';
import { said } from '../scenario/words';
import { Page } from './parts';
import type { LanSession } from './session';

export function Tales({ session, room, packs }: { session: LanSession; room: Shown; packs: PackNote[] }) {
  /** Half played: at the table now, or put aside. */
  const begun = room.at === 'tale' || talePaused(room) ? room.run!.pack : null;
  const [picked, setPicked] = useState(begun ?? packs[0]?.id);
  const [ask, setAsk] = useState<null | 'again' | 'setOut'>(null);
  const sel = packs.find((p) => p.id === picked) ?? packs[0];
  const several = Boolean(sel && sel.chapters > 1);
  const begin = () => (several ? setAsk('setOut') : void session.order({ o: 'tale', pack: sel.id }));
  const back = () => session.go({ id: 'table' });
  if (!sel) return <Page kicker={t('lan.kicker')} title={t('custom.title')} onBack={back}>{t('custom.empty')}</Page>;
  const half = sel.id === begun;
  return (
    <>
      <Page
        kicker={t('lan.kicker')}
        title={t('custom.title')}
        onBack={back}
        wide
        footer={
          <>
            {half && (
              <button className="f-btn !min-h-12" onClick={() => setAsk('again')}>
                {t('scenario.again')}
              </button>
            )}
            <button
              className="f-btn f-btn-ember !min-h-12 flex-1 sm:flex-none sm:px-10"
              disabled={sel.faulty}
              onClick={() => {
                audio.play('select');
                if (!half) return begun ? setAsk('again') : begin();
                if (room.at === 'tale') session.goOn();
                else void session.order({ o: 'turn', to: 'tale' });
              }}
            >
              {t(half ? 'menu.continue' : several ? 'scenario.play' : 'custom.play')}
            </button>
          </>
        }
      >
        <div className="grid gap-5 sm:grid-cols-[2fr_3fr]">
          <ul className="flex flex-col gap-1.5 max-sm:max-h-[30dvh] max-sm:overflow-y-auto">
            {packs.map((p) => (
              <li key={p.id}>
                <button
                  className={`f-choice flex min-h-12 w-full flex-col justify-center px-3 py-1.5 text-left ${p === sel ? 'is-on' : ''}`}
                  aria-current={p === sel || undefined}
                  onClick={() => {
                    audio.play('page');
                    setPicked(p.id);
                  }}
                >
                  <span className="font-display leading-tight font-bold break-words text-[#f0dcb4]">{said(p.title)}</span>
                  <span className="text-[0.8rem] text-[#cdbb98]">{p.id === begun ? t('scenario.progress', { n: room.run!.tales.length }) : t('scenario.chapters', { n: p.chapters })}</span>
                </button>
              </li>
            ))}
          </ul>
          <section className="flex flex-col gap-3">
            {sel.author && <p className="f-kicker">{sel.author}</p>}
            <h2 className="f-title text-[1.4rem] leading-tight break-words">{said(sel.title)}</h2>
            <div className="f-sheet px-4 py-3">
              <p className="leading-relaxed whitespace-pre-line">{said(sel.about)}</p>
            </div>
            <p className="flex items-center gap-2 text-[0.88rem] text-[#e8cf9f]">
              <Icon name="swords" size={15} />
              {t('custom.foes', { n: sel.foes })}
            </p>
            {sel.faulty && <p className="text-[0.88rem] text-[#ffb05a]">{t('lan.err.noPack')}</p>}
            <p className="text-[0.86rem] text-[#cdbb98] italic">{t(several ? 'lan.tales.several' : 'lan.tales.single')}</p>
          </section>
        </div>
      </Page>
      {ask === 'again' && (
        <Confirm
          title={t('scenario.again')}
          text={t(half ? 'scenario.againText' : 'lan.tales.instead', { title: said(room.pack?.title) })}
          yes={t(several ? 'scenario.play' : 'custom.play')}
          onNo={() => setAsk(null)}
          onYes={() => {
            setAsk(null);
            begin();
          }}
        />
      )}
      {ask === 'setOut' && (
        <SetOut
          title={sel.title}
          past={sel.past}
          mine={room.campaign}
          onGo={(own, difficulty) => {
            setAsk(null);
            void session.order({ o: 'tale', pack: sel.id, own, difficulty });
          }}
          onClose={() => setAsk(null)}
        />
      )}
    </>
  );
}
