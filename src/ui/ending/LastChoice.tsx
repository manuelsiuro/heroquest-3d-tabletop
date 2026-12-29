// The last choice of the campaign (in Harrow Vale, by the fire at Lastlight: what becomes of the king's
// ledger). Three of those who live with it speak, each for one way; what each way costs is said too.
import { useRef, useState } from 'react';
import type { RegionDef } from '../../content/world/region';
import { endingKey, wayKey } from '../../content/world/regions/keys';
import { useVoice } from '../../game/voice';
import { landKey, t, useLang } from '../../i18n';
import { audio } from '../../game/audio';
import { Icon } from '../forge/icons';
import { ScreenHeader } from '../forge/screen';
import { TraderPortrait } from '../market/Trader';
import { useMenuStage } from '../stage/menuStage';

/** What is heard as it is done (any other way: a bell). */
const SOUND: Record<string, string> = { burned: 'kindle', kept: 'lever', broken: 'crash', opened: 'lever' };

export function LastChoice({ land, onDecide, onLater }: { land: RegionDef; onDecide(way: string): void; onLater(): void }) {
  useLang();
  useVoice(endingKey(land, 'text'));
  useMenuStage('company', { wide: [0, 0], tall: [0, -0.3] });
  const ways = land.ending.ways;
  const [way, setWay] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  const pick = (w: string) => {
    audio.play('select');
    setWay(w);
  };
  const step = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const at = (Math.max(0, ways.findIndex((w) => w.id === way)) + d + ways.length) % ways.length;
    pick(ways[at].id);
    list.current?.querySelectorAll('button')[at].focus();
  };
  const decide = () => {
    // (a press without a choice says what is missing, as everywhere in the game)
    if (!way) {
      audio.play('error');
      return setAsked(true);
    }
    audio.play(SOUND[way] ?? 'bell');
    onDecide(way);
  };

  return (
    <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(8,6,5,0.35)_20%,rgba(8,6,5,0.85)_80%)]" />
      <div className="relative px-4 sm:px-6">
        <ScreenHeader kicker={t(landKey('ending.kicker', land.id))} title={t(endingKey(land, 'open'))} onBack={onLater} />
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pt-2" style={{ paddingBottom: 'calc(var(--safe-bottom) + 12px)' }}>
        <article className="f-panel anim-rise pointer-events-auto flex max-h-full min-h-0 w-full max-w-5xl flex-col [--fw:20px]">
          <div className="scroll-y flex min-h-0 flex-1 flex-col gap-3 px-4 pt-6 pb-2 sm:px-7 [@media(max-height:520px)]:pt-4">
            <div className="f-sheet px-4 py-3 sm:px-5 [@media(max-height:520px)]:py-2">
              {t(endingKey(land, 'text')).split('\n').map((words, i) => (
                <p key={i} className="mb-2 text-[1.02rem] leading-relaxed last:mb-0 [@media(max-height:520px)]:mb-1 [@media(max-height:520px)]:text-[0.88rem] [@media(max-height:520px)]:leading-snug">{words}</p>
              ))}
            </div>
            <div ref={list} role="radiogroup" aria-label={t(endingKey(land, 'ways'))} className="grid gap-2 pb-1 md:grid-cols-3" onKeyDown={step}>
              {ways.map(({ id: w, voice }, i) => (
                <button
                  key={w}
                  role="radio"
                  aria-checked={way === w}
                  tabIndex={way === w || (!way && !i) ? 0 : -1}
                  className={`f-choice flex flex-col items-start gap-2 px-4 py-3 text-left ${way === w ? 'is-on' : ''}`}
                  onClick={() => pick(w)}
                >
                  <span className="flex w-full items-center gap-3">
                    <TraderPortrait id={voice} size={54} hot={way === w} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-[1.02rem] leading-tight font-bold text-[#f0dcb4]">{t(wayKey(land, w))}</span>
                      <span className="mt-0.5 block text-[0.8rem] leading-tight text-[#e8c27a]">{t(`folk.${voice}.name`)}</span>
                    </span>
                    <Icon name="check" size={18} className={`shrink-0 text-[#ffcf7a] ${way === w ? '' : 'invisible'}`} />
                  </span>
                  <span className="block text-[0.95rem] leading-snug font-normal tracking-normal text-[#e3d3b4] italic">{t(`${wayKey(land, w)}.say`)}</span>
                  <span className="block text-[0.88rem] leading-snug font-normal tracking-normal text-[#cdbb98]">{t(`${wayKey(land, w)}.price`)}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1.5 px-4 pt-2 pb-5 sm:px-7 [@media(max-height:520px)]:pb-3.5">
            <p className={`text-center text-[0.86rem] ${asked && !way ? 'text-[#ffb894]' : 'text-[#cdbb98]'}`} role="status">
              {t(asked && !way ? 'ending.pick' : 'ending.once')}
            </p>
            <div className="flex gap-1.5">
              <button className="f-btn !min-h-12 flex-1" onClick={onLater}>
                {t('ending.later')}
              </button>
              <button className={`f-btn !min-h-12 flex-[1.4] ${way ? 'f-btn-ember' : 'opacity-60'}`} onClick={decide} aria-disabled={!way}>
                {t('ending.decide')}
              </button>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
