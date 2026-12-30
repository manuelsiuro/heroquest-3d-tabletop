// The camp between two chapters of a scenario: the company, its traders, and where it goes next.
import { useState, type ReactNode } from 'react';
import type { ScenarioPack } from '../../scenario/pack';
import type { OrderId } from '../../content/orders';
import { questDepth } from '../../content/depth';
import { questPay } from '../../content/reckoning';
import type { CampDo } from '../../engine/camp/step';
import { learners } from '../../engine/campaign';
import { chapterOf, type ScenarioRun } from '../../scenario/run';
import type { HeroClass } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { BlessingChip } from '../camp/BlessingChip';
import { ChoicesButton } from '../camp/ChoicesButton';
import { Icon } from '../forge/icons';
import { ScreenHeader } from '../forge/screen';
import { HeroPack } from '../market/HeroPack';
import { HeroTabs } from '../market/HeroBar';
import { SpellBookButton } from '../market/SpellBook';
import { PouchChip } from '../orders/PouchChip';
import { Market } from '../screens/Market';
import { useMenuStage, useShort } from '../stage/menuStage';
import { Waiting } from '../camp/Waiting';
import { said } from './words';

interface Props {
  pack: ScenarioPack;
  run: ScenarioRun;
  act: CampDo;
  onStart(): void;
  onBack(): void;
  /** At a table of several: this player's heroes, and what waits for them. */
  mine?: readonly HeroClass[];
  waiting?(later: boolean, onLater: () => void): ReactNode;
}

export function ScenarioCamp({ pack, run, act, onStart, onBack, mine, waiting }: Props) {
  useLang();
  /** The market is open; on an order, or not. */
  const [market, setMarket] = useState<{ order?: OrderId } | null>(null);
  const [bags, setBags] = useState<HeroClass | null>(null);
  const [later, setLater] = useState(false);
  const tall = useMenuStage('company', { hero: null, wide: [-0.13, 0], tall: [0, -0.3] });
  const short = useShort() && !tall;
  const c = run.campaign;
  const next = pack.chapters[chapterOf(pack, run)];
  if (market) return <Market campaign={c} away={false} depth={questDepth(next.quest)} order={market.order} first={mine?.[0]} act={act} onDone={() => setMarket(null)} />;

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
          {c.blessing && <BlessingChip id={c.blessing} />}
          <PouchChip campaign={c} onOrders={(order) => setMarket({ order })} />
          <HeroTabs party={c.party} who={bags} onPick={setBags} size={tall || short ? 46 : 58} />
          <div className="pointer-events-auto flex flex-wrap justify-center gap-2">
            {later && learners(c).some((h) => !mine || mine.includes(h)) && <ChoicesButton campaign={c} onClick={() => setLater(false)} />}
            <button className="f-btn" onClick={() => setMarket({})}>
              <Icon name="coin" size={18} />
              {t('campaign.market')}
            </button>
            <button className="f-btn" onClick={() => setBags(mine?.[0] ?? 'sellsword')}>
              <Icon name="bag" size={18} />
              {t('market.pack')}
            </button>
            <SpellBookButton icon={tall || short} campaign={c} act={act} />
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
                <Icon name="coin" size={14} /> <span className="f-num">{t('campaign.reward', { n: questPay(next.quest.reward, c) })}</span>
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
      {bags && <HeroPack campaign={c} who={bags} onWho={setBags} act={act} onClose={() => setBags(null)} />}
      {waiting ? waiting(later, () => setLater(true)) : <Waiting campaign={c} later={later} onLater={() => setLater(true)} act={act} />}
    </div>
  );
}
