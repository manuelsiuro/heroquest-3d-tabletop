// "In place of Broadsword: Attack +1 · Defence −1", and the powers gained and lost with it.
import { CHANGING, wornChange, type PowerPart } from '../../engine/finds/compare';
import type { Goods, PartyHero } from '../../engine/types';
import { t } from '../../i18n';
import { powerText } from '../findText';

const Powers = ({ parts, lost }: { parts: PowerPart[]; lost?: boolean }) =>
  parts.length > 0 && <p className={lost ? 'text-[#ff9c86]' : 'text-[#9bd6a4]'}>{t(lost ? 'find.lost' : 'find.gained', { what: parts.map(powerText).join(' ') })}</p>;

/** What wearing something changes for a hero; nothing when it changes nothing, or they do not wear it. */
export function Change({ h, goods }: { h: PartyHero; goods: Goods }) {
  const d = wornChange(h, goods);
  if (!d) return null;
  const stats = CHANGING.filter((k) => d.stats[k]);
  if (!d.off && !stats.length && !d.lost.length) return null;
  return (
    <div className="mt-0.5 text-[0.78rem] leading-snug text-[#b8a78a]">
      <p>
        {d.off ? t('find.instead', { item: t(`item.${d.off}.name`) }) : t('market.worn')}{' '}
        {stats.map((k, i) => (
          <span key={k} className="whitespace-nowrap">
            {i > 0 && ', '}
            <b className={d.stats[k]! > 0 ? 'text-[#7ccf8a]' : 'text-[#ff8a70]'}>
              {t(`stat.${k}`)} {d.stats[k]! > 0 ? `+${d.stats[k]}` : `−${-d.stats[k]!}`}
            </b>
          </span>
        ))}
        {!stats.length && t('find.sameStats')}
      </p>
      {/* (in a free place all of its powers are gained, as its rule says) */}
      {d.off && <Powers parts={d.gained} />}
      <Powers parts={d.lost} lost />
    </div>
  );
}
