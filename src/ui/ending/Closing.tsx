// The page after the last: who went down, what this campaign came to, and the ways on from here.
import { deedOfWay } from '../../content/deeds';
import { chaptersOf, regionIn } from '../../content/world/regions';
import { endingKey, wayKey } from '../../content/world/regions/keys';
import { difficultyOf } from '../../content/difficulty';
import { cycleOf } from '../../content/reckoning';
import { companyGold, type Campaign } from '../../engine/campaign';
import { valeSums } from '../../engine/ending';
import { worldOf } from '../../engine/journey';
import { loadBook, slainIn, type Book } from '../../game/book';
import { getLang, landKey, t } from '../../i18n';
import { useLang } from '../useLang';
import { DEED_ICON } from '../camp/deedIcons';
import { Icon, type IconName } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { StatSocket } from '../forge/screen';
import { useState, type Ref } from 'react';
import { LAND_LOOK, landName } from '../lands';
import { companyTitle } from '../text';
import { StoryFrame } from './StorySheet';

type Figures = ReadonlyArray<readonly [id: string, value: number]>;

/** What the campaign itself remembers. */
function campaignFigures(c: Campaign): Figures {
  const w = worldOf(c);
  const { vale, works } = valeSums(c);
  return [
    ['chapters', c.completed.length],
    ['vale', vale],
    ['days', w.day],
    ['met', (w.met?.length ?? 0) + (c.roads?.length ?? 0)],
    ['works', works],
    ['finds', c.party.reduce((n, h) => n + Object.keys(h.finds.worn).length + h.finds.spare.length + h.finds.pack.length, 0)],
    ['talents', c.party.reduce((n, h) => n + (h.talents?.length ?? 0), 0)],
    ['gold', companyGold(c)],
  ];
}

/** Foes and falls are only counted in the company's book, which all campaigns share. */
function bookFigures(c: Campaign, b: Book): Figures {
  const falls = chaptersOf(c).map((q) => b.quests[q.id]?.falls);
  return [
    ['slain', slainIn(b)],
    ['bosses', b.bosses],
    // (a quest counted from its middle has no known falls: then the sum would be wrong)
    ...(falls.every((n) => n !== undefined) ? [['falls', falls.reduce((n, k) => n + k, 0)] as const] : []),
    ['deeds', Object.keys(b.deeds).length],
  ];
}

const Sums = ({ of, land }: { of: Figures; land: string }) => (
  <dl className="grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-1.5">
    {of.map(([id, n]) => (
      <StatSocket key={id} label={t(landKey(`ending.figure.${id}`, land))} value={n} />
    ))}
  </dl>
);

/** A way on from the end. */
export interface Door {
  id: 'camp' | 'again' | 'vale' | 'delve';
  icon: IconName;
  go(): void;
}

export function Closing({ campaign, way, doors, panel }: { campaign: Campaign; way: string; /** The first one stands out. */ doors: readonly Door[]; panel: Ref<HTMLElement> }) {
  useLang();
  const [book] = useState(loadBook);
  const land = regionIn(campaign);
  const deed = deedOfWay(land.ending.fact, way);
  const difficulty = t(`difficulty.${difficultyOf(campaign.difficulty)}`);
  return (
    <StoryFrame panel={panel} tall>
      <article className="f-panel anim-rise pointer-events-auto flex min-h-0 flex-col [--fw:20px]">
        <div className="scroll-y flex min-h-0 flex-1 flex-col gap-3 px-5 pt-6 pb-2 text-center sm:px-6 [@media(max-height:520px)]:pt-4">
          <div className="flex flex-col items-center gap-1.5">
            <p className="f-kicker">{companyTitle(cycleOf(campaign)) ?? t('game.title')}</p>
            <h1 className="f-title text-[1.6rem] leading-tight sm:text-[2rem] [@media(max-height:520px)]:text-[1.25rem]">{t(endingKey(land, 'closed'))}</h1>
            <div className="f-rule w-52" aria-hidden="true" />
            <p className="text-[0.98rem] text-balance text-[#e3d3b4] italic">{t(endingKey(land, 'closed.text'))}</p>
          </div>
          <ul className="grid grid-cols-4 gap-1" aria-label={t('campaign.party')}>
            {campaign.party.map((h) => (
              <li key={h.cls} className="flex min-w-0 flex-col items-center gap-0.5">
                <FramedPortrait cls={h.cls} size={58} />
                <span className="font-display text-[0.86rem] leading-tight font-bold text-[#f0dcb4]">{t(`hero.${h.cls}.name`)}</span>
                <span className="text-[0.74rem] leading-tight text-[#cdbb98]">{t(`hero.${h.cls}.class`)}</span>
              </li>
            ))}
          </ul>
          <div className="f-socket flex items-center gap-3 px-3 py-2 text-left">
            <Icon name={deed ? DEED_ICON[deed] : LAND_LOOK[land.id].icon} size={26} className="shrink-0 text-[#ffcf7a]" />
            <p className="min-w-0">
              <span className="f-kicker block !text-[0.66rem]">{t('ending.lastWord')}</span>
              <span className="block font-display text-[0.95rem] leading-tight font-bold text-[#f0dcb4]">{t(wayKey(land, way))}</span>
              {deed && <span className="block text-[0.82rem] text-[#e8c27a]">{t('result.deed')} · {t(`deed.${deed}`)}</span>}
            </p>
          </div>
          <div>
            <h2 className="f-kicker mb-1.5">{t('ending.figures')}</h2>
            <Sums land={land.id} of={campaignFigures(campaign)} />
            <p className="mt-1.5 text-[0.84rem] text-[#cdbb98]">
              {campaign.started
                ? t('ending.begun', { date: new Date(campaign.started).toLocaleDateString(getLang(), { day: 'numeric', month: 'long', year: 'numeric' }), difficulty })
                : t('ending.begun.undated', { difficulty })}
            </p>
          </div>
          <div>
            <h2 className="f-kicker mb-1.5">{t('ending.book')}</h2>
            <Sums land={land.id} of={bookFigures(campaign, book)} />
          </div>
          <p className="text-[0.92rem] text-[#e8c27a] italic">{t('ending.thanks')}</p>
        </div>
        <nav className="grid grid-cols-2 gap-1.5 px-5 pt-2 pb-5 sm:px-6 [@media(max-height:520px)]:pb-3.5" aria-label={t('ending.on')}>
          {doors.map((d, i) => (
            <button key={d.id} className={`f-btn !min-h-12 min-w-0 [@media(max-height:520px)]:col-span-1 [@media(max-height:520px)]:!min-h-11 [@media(max-height:520px)]:!px-2 [@media(max-height:520px)]:!text-[0.8rem] [@media(max-height:520px)]:!tracking-[0.03em] ${i ? (d.id === 'again' ? 'col-span-2' : 'max-sm:!px-2 max-sm:!text-[0.84rem] max-sm:!tracking-[0.03em]') : 'f-btn-ember col-span-2 text-[1.02rem]'}`} onClick={d.go} autoFocus={!i}>
              <Icon name={d.icon} size={16} />
              {d.id === 'vale' ? landName(land.id) : t(`ending.on.${d.id}`)}
            </button>
          ))}
        </nav>
      </article>
    </StoryFrame>
  );
}
