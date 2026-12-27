// The relics that woke in a quest won: what the company writes of it, and the power that came with it.
import { useEffect, type CSSProperties } from 'react';
import { GRADE_COLOR, gradeOf } from '../../../content/finds/grades';
import type { wokenSince } from '../../../engine/finds/deeds';
import { audio } from '../../../game/audio';
import { t } from '../../../i18n';
import { AwakeTag, wakesText } from '../../finds/Relic';
import { FindArt } from '../../forge/itemArt';
import { FramedPortrait } from '../../forge/parts';

/** Seconds: after the title, before the finds land. */
const FIRST = 0.3;

export function RelicsWoken({ woken }: { woken: ReturnType<typeof wokenSince> }) {
  useEffect(() => {
    if (!woken.length) return;
    const timer = window.setTimeout(() => audio.play('find_peerless'), FIRST * 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [woken.length]);
  if (!woken.length) return null;
  return (
    <section className="flex w-full flex-col gap-1.5">
      <h2 className="f-kicker">{t('result.woken')}</h2>
      {woken.map(({ id, hero, worn }) => (
        <article key={id} className="f-socket find-lands flex w-full items-start gap-3 px-3 py-3 text-left" style={{ '--grade': GRADE_COLOR[gradeOf(id)], animationDelay: `${FIRST}s` } as CSSProperties}>
          <FindArt id={id} size={72} awake />
          <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
            <h3 className="font-display text-[1rem] leading-tight font-bold text-[#f0dcb4]">{t(`item.${id}.name`)}</h3>
            <AwakeTag />
            <p className="text-[0.86rem] leading-snug text-[#e3d3b4] italic">{t(`tale.woke.${id}`)}</p>
            <p className="text-[0.82rem] leading-snug text-[#ffe0a0]">{wakesText(id)}</p>
            <p className="flex items-center gap-1.5 text-[0.8rem] text-[#e8c27a]">
              <FramedPortrait cls={hero} size={28} />
              {t(worn ? 'result.worn' : 'result.carried', { hero: t(`hero.${hero}.name`) })}
            </p>
          </div>
        </article>
      ))}
    </section>
  );
}
