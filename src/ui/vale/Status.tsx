// The company's day on the vale's map: the hour, its weather and the roads that go by it, its food and gold, its blessing, a road scouted ahead.
import { VALE } from '../../content/world/places';
import { companyGold, type Campaign } from '../../engine/campaign';
import { worldOf } from '../../engine/journey';
import { isNight } from '../../engine/vale';
import { t } from '../../i18n';
import { blessingRule } from '../camp/Road';
import { Icon, type IconName } from '../forge/icons';
import { LAND_LOOK, nightKey } from '../lands';
import { pair } from '../text';
import { ruleNow, skyOf } from './today';

/** (no flame: on the map it marks the story) */
const WATCH_ICON: readonly IconName[] = ['hourglass', 'hourglass', 'candle', 'eye'];

/** `brief`: on a narrow phone, where the pointer below needs the room. */
export function Status({ campaign: c, brief }: { campaign: Campaign; brief: boolean }) {
  const w = worldOf(c);
  const gold = companyGold(c);
  const land = c.region ?? 'vale';
  const sky = skyOf(w);
  const rule = ruleNow(w);
  const chip = 'f-plate flex min-h-11 items-center gap-1.5 px-3 text-[0.86rem] text-[#eadbbf]';
  return (
    <ul className="pointer-events-auto flex flex-wrap gap-1.5">
      <li className={chip} title={t(nightKey('vale.riskWhy', land))}>
        <Icon name={WATCH_ICON[w.watch]} size={15} className={isNight(w) ? 'text-[#a9c4e0]' : 'text-[#ffb35c]'} />
        <span>
          {t('vale.day', { n: w.day })} · {t(`vale.watch.${w.watch}`)}
        </span>
      </li>
      {!rule?.sky && (
        <li className={chip} title={pair(t('weather.today'), sky.words)} aria-label={pair(t('weather.today'), sky.words)}>
          <Icon name={sky.icon} size={15} className="text-[#d9c8a4]" />
          <span>{sky.words}</span>
        </li>
      )}
      {rule && (
        <li className={`${chip} ${rule.good ? '!text-[#b8c98a]' : '!text-[#ffcf8a]'}`} title={t(`region.${land}.rule`)}>
          <Icon name={LAND_LOOK[land].icon} size={15} />
          <span>{rule.words}</span>
        </li>
      )}
      <li className={`${chip} ${w.food === 0 ? '!text-[#ff9c86]' : ''}`} title={t('vale.food', { n: w.food, max: VALE.maxFood })} aria-label={t('vale.food', { n: w.food, max: VALE.maxFood })}>
        <Icon name="bag" size={15} className="text-[#d9a35a]" />
        <span className="f-num">{w.food}</span>
      </li>
      <li className={chip} title={t('vale.gold')} aria-label={pair(t('vale.gold'), gold)}>
        <Icon name="coin" size={14} className="text-[#e8c27a]" />
        <span className="f-num">{gold}</span>
      </li>
      {c.blessing && (
        <li className={`${chip} ${c.blessing === 'omen' ? '!text-[#ff9c86]' : '!text-[#ffe2ac]'}`} title={pair(t(`blessing.${c.blessing}`), blessingRule(c.blessing))} aria-label={t(`blessing.${c.blessing}`)}>
          <Icon name="candle" size={15} />
          {!brief && t(`blessing.${c.blessing}`)}
        </li>
      )}
      {w.day < (w.scouted ?? 0) && (
        <li className={`${chip} text-[#b8c98a]`} title={t('vale.scouted')} aria-label={t('vale.scouted')}>
          <Icon name="search" size={15} />
        </li>
      )}
    </ul>
  );
}
