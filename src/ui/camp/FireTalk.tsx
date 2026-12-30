// A talk by the fire (content/fireside.ts): two heroes, a line at a time, and now and then words the
// player picks for one of them. Left before its end it still waits; once over it reads as it went.
import { useEffect, useRef, useState } from 'react';
import { heroesOf } from '../../content/bonds';
import { FIRESIDE, pairOfTalk, type FireId } from '../../content/fireside';
import type { CampDo } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import { fireLinesFor, toldLines, type FireWay } from '../../engine/fireside';
import { audio } from '../../game/audio';
import { useVoice } from '../../game/voice';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Modal } from '../components/Modal';
import { Icon } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { useShort } from '../stage/menuStage';
import { pairName } from '../text';
import { FireArt } from './FireArt';

export function FireTalk({ campaign, id, act, onClose }: { campaign: Campaign; id: FireId; act: CampDo; onClose(): void }) {
  useLang();
  const short = useShort();
  // the talk as it began: the campaign moves on with its last line
  const [met] = useState(campaign);
  const again = Boolean(met.bonds?.told[id]);
  const [way, setWay] = useState<FireWay>();
  const [shown, setShown] = useState(1);
  const all = again ? toldLines(met, id) : fireLinesFor(met, id, way);
  const lines = again ? all : all.slice(0, shown);
  const { ask } = FIRESIDE[id];
  const asked = !again && !way && ask && shown >= all.length ? ask : undefined;
  const over = again || (!asked && shown >= all.length);
  const [left, right] = heroesOf(pairOfTalk(id));
  const [speaker, line] = lines[lines.length - 1];
  useVoice(again ? null : `fire.${id}.${line}`);

  const goOn = (n: number, w = way) => {
    audio.play('page');
    setShown(n);
    if ((w || !ask) && n >= fireLinesFor(met, id, w).length) act({ t: 'talk', id, way: w });
  };

  // the last line in sight, and the keyboard on what comes next when its button is gone
  const last = useRef<HTMLLIElement>(null);
  const next = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (again) return;
    last.current?.scrollIntoView({ block: 'nearest' });
    if (shown > 1 && document.activeElement === document.body) next.current?.querySelector<HTMLElement>('button')?.focus();
  }, [again, shown, asked]);

  return (
    <Modal
      title={t(`fire.${id}.title`)}
      kicker={pairName(pairOfTalk(id))}
      wide={short}
      onClose={onClose}
      top={
        <div className="relative overflow-hidden rounded-sm shadow-[inset_0_0_0_1px_#000,0_1px_0_rgba(255,220,160,0.12)]">
          <FireArt className={short ? 'h-[72px]' : 'h-[150px]'} />
          {[left, right].map((h, i) => (
            <span key={h} className={`absolute bottom-1.5 flex flex-col items-center transition-[filter] ${i ? 'right-3' : 'left-3'} ${over || speaker === h || asked?.who === h ? '' : 'brightness-[0.55]'}`}>
              <FramedPortrait cls={h} size={short ? 52 : 84} hot={!again && (asked ? asked.who : speaker) === h} />
            </span>
          ))}
        </div>
      }
      footer={
        <div ref={next} className="flex w-full flex-col gap-1.5">
          {asked ? (
            <>
              <p className="f-kicker">{t('fire.choose', { hero: t(`hero.${asked.who}.name`) })}</p>
              <div className={short ? 'grid grid-cols-2 gap-2' : 'flex flex-col gap-1.5'}>
                {(['a', 'b'] as const).map((w) => (
                  <button
                    key={w}
                    className="f-choice flex min-h-12 w-full items-center px-4 py-2 text-left text-[0.98rem] leading-snug text-[#f0dcb4]"
                    onClick={() => {
                      setWay(w);
                      goOn(shown + 1, w);
                    }}
                  >
                    {t(`fire.${id}.${w}`)}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <button className={`f-btn self-end ${over ? '' : 'f-btn-ember'}`} onClick={over ? onClose : () => goOn(shown + 1)} data-autofocus>
              {!over && <Icon name="forward" size={16} />}
              {t(over ? (again ? 'menu.close' : 'fire.over') : 'fire.next')}
            </button>
          )}
        </div>
      }
    >
      <ol className="flex flex-col gap-2.5" aria-live={again ? undefined : 'polite'}>
        {lines.map(([who, l], i) => (
          <li key={l} ref={i === lines.length - 1 ? last : undefined} className={`max-w-[88%] ${who === right ? 'self-end' : 'self-start'} ${again ? '' : 'anim-rise'}`}>
            <p className={`f-kicker mb-0.5 !text-[0.68rem] ${who === right ? 'text-right' : ''}`}>{t(`hero.${who}.name`)}</p>
            <p className="f-sheet px-4 py-2.5 text-[1rem] leading-relaxed">{t(`fire.${id}.${l}`)}</p>
          </li>
        ))}
      </ol>
    </Modal>
  );
}
