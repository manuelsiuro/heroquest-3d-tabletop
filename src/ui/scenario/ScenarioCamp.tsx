// The camp between two chapters of a scenario: the company, its traders, and where it goes next.
import { useState } from 'react';
import type { ScenarioPack } from '../../../editor/core/types';
import { questDepth } from '../../content/depth';
import { paidReward } from '../../content/difficulty';
import { learners, type Campaign } from '../../engine/campaign';
import { chapterOf, type ScenarioRun } from '../../engine/scenario';
import type { HeroClass } from '../../engine/types';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import { blessingRule } from '../camp/Road';
import { Icon } from '../forge/icons';
import { ScreenHeader } from '../forge/screen';
import { HeroPack } from '../market/HeroPack';
import { HeroTabs } from '../market/HeroBar';
import { SpellBookButton } from '../market/SpellBook';
import { Market } from '../screens/Market';
import { useMenuStage, useShort } from '../stage/menuStage';
import { Waiting } from './Waiting';
import { said } from './words';

export function ScenarioCamp({ pack, run, onChange, onStart, onBack }: { pack: ScenarioPack; run: ScenarioRun; onChange(c: Campaign): void; onStart(): void; onBack(): void }) {
  useLang();
  const [market, setMarket] = useState(false);
  const [bags, setBags] = useState<HeroClass | null>(null);
  const [later, setLater] = useState(false);
  const tall = useMenuStage('company', { hero: null, wide: [-0.13, 0], tall: [0, -0.3] });
  const short = useShort() && !tall;
  const c = run.campaign;
  const next = pack.chapters[chapterOf(pack, run)];
  if (market) return <Market campaign={c} away={false} depth={questDepth(next.quest)} onChange={onChange} onDone={() => setMarket(false)} />;

  return (
    <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
      <div className={`absolute ${tall ? 'f-wash-b inset-x-0 bottom-0 h-[74%]' : 'f-wash-r inset-y-0 right-0 w-[55%]'}`} />
      <div className="relative px-4 sm:px-6">
        <ScreenHeader kicker={t('scenario.camp')} title={said(pack.title)} onBack={onBack} />
      </div>
      <div
        className={`relative flex min-h-0 flex-1 gap-3 px-3 pt-2 ${tall ? 'flex-col justify-end' : 'items-end justify-between sm:px-6'}`}
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 14px)' }}
      >
        <div className={`flex min-w-0 flex-col items-center gap-3 ${tall ? 'order-2' : 'flex-1'}`}>
          {c.blessing && (
            <span className={`f-plate pointer-events-auto flex min-h-10 items-center gap-1.5 px-3 text-[0.84rem] ${c.blessing === 'omen' ? 'text-[#ff9c86]' : 'text-[#ffe2ac]'}`} title={blessingRule(c.blessing)}>
              <Icon name="candle" size={15} />
              {t(`blessing.${c.blessing}`)}
            </span>
          )}
          <HeroTabs party={c.party} who={bags} onPick={setBags} size={tall || short ? 46 : 58} />
          <div className="pointer-events-auto flex flex-wrap justify-center gap-2">
            {later && learners(c).length > 0 && (
              <button className="f-btn f-btn-ember" onClick={() => setLater(false)}>
                <Icon name="crown" size={16} />
                {t('campaign.talents')}
              </button>
            )}
            <button className="f-btn" onClick={() => setMarket(true)}>
              <Icon name="coin" size={18} />
              {t('campaign.market')}
            </button>
            <button className="f-btn" onClick={() => setBags('sellsword')}>
              <Icon name="bag" size={18} />
              {t('market.pack')}
            </button>
            <SpellBookButton icon={tall || short} campaign={c} onChange={onChange} />
          </div>
        </div>
        <article className={`f-panel anim-rise pointer-events-auto flex min-h-0 flex-col [--fw:20px] ${tall ? 'max-h-[60%]' : 'max-h-full w-[min(27.5rem,46%)] self-center'}`}>
          <div className="scroll-y flex min-h-0 flex-1 flex-col gap-3 px-5 pt-6 pb-2 sm:px-6">
            <div>
              <p className="f-kicker">{t('scenario.nextChapter')}</p>
              <h2 className="f-title text-[1.5rem] leading-tight">{said(next.i18n.title)}</h2>
            </div>
            <div className="f-sheet px-4 py-3">
              <p className="text-[0.98rem] leading-relaxed whitespace-pre-line">{said(next.i18n.brief)}</p>
            </div>
            <p className="text-[0.95rem] leading-snug text-[#e3d3b4]">
              <span className="f-kicker mr-2 !text-[0.66rem] !text-[#ff9a4a]">{t('objective.label')}</span>
              {said(next.i18n.goal)}
            </p>
            {next.quest.reward > 0 && (
              <p className="flex items-center gap-1.5 text-[0.92rem] text-[#e8c27a]">
                <Icon name="coin" size={14} /> <span className="f-num">{t('campaign.reward', { n: paidReward(next.quest.reward, c.difficulty) })}</span>
              </p>
            )}
          </div>
          <div className="px-5 pt-1.5 pb-5 sm:px-6">
            <button
              className="f-btn f-btn-ember w-full !min-h-[3.25rem] text-[1.02rem]"
              onClick={() => {
                audio.play('select');
                onStart();
              }}
              data-autofocus
            >
              <Icon name="forward" size={18} />
              {t('scenario.go')}
            </button>
          </div>
        </article>
      </div>
      {bags && <HeroPack campaign={c} who={bags} onWho={setBags} onChange={onChange} onClose={() => setBags(null)} />}
      <Waiting campaign={c} later={later} onLater={() => setLater(true)} onChange={onChange} />
    </div>
  );
}
