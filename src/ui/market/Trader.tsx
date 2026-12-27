// A trader's face and words, and the row of faces the camp chooses from.
import { rem } from '../forge/rem';
import type { CSSProperties } from 'react';
import { TRADERS, TRADES, type TraderId } from '../../content/traders';
import { FOLK_IDS, folkFigure, type FolkId } from '../../content/world/folk';
import { audio } from '../../game/audio';
import { t } from '../../i18n';

/** The goods they deal in, in words; null: everything. */
export function tradesOf(id: TraderId): string | null {
  const { trades } = TRADERS[id];
  return trades.length === TRADES.length ? null : trades.map((k) => t(`trade.${k}`)).join(', ');
}

/** A trader's or a villager's picture (public/traders) in a riveted iron frame. Decorative: their name is always written beside it. */
export function TraderPortrait({ id, size = 56, hot }: { id: TraderId | FolkId; size?: number; hot?: boolean }) {
  const inset = Math.round(size * 0.12);
  const face = FOLK_IDS.some((f) => f === id) ? folkFigure(id as FolkId) : id;
  return (
    <span className={`f-portrait inline-block shrink-0 ${hot ? 'is-hot' : ''}`} style={{ width: rem(size), height: rem(size), '--fw': rem(Math.round(size * 0.26)) } as CSSProperties} aria-hidden="true">
      <img
        src={`${import.meta.env.BASE_URL}traders/${face}.webp`}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        className="pointer-events-none absolute object-cover select-none"
        style={{ inset: rem(inset), width: rem(size - inset * 2), height: rem(size - inset * 2), clipPath: 'polygon(18% 0, 82% 0, 100% 18%, 100% 82%, 82% 100%, 18% 100%, 0 82%, 0 18%)' }}
      />
    </span>
  );
}

/** Who they are: their trade, their name and a line of their words. */
export function TraderWords({ id, portrait }: { id: TraderId; portrait?: number }) {
  return (
    <div className="flex items-center gap-3">
      {portrait && <TraderPortrait id={id} size={portrait} hot />}
      <div className="min-w-0 flex-1">
        <p className="font-display text-[0.95rem] leading-tight font-bold text-[#f0dcb4]">
          {t(`trader.${id}.name`)} <span className="text-[0.78rem] font-normal text-[#e8c27a]">· {t(`trader.${id}.title`)}</span>
        </p>
        <p className="text-[0.86rem] leading-snug text-[#cdbb98] italic">{t(`trader.${id}.greet`)}</p>
      </div>
    </div>
  );
}

/** The camp's traders, one to pick. */
export function TraderTabs({ ids, value, onPick, columns }: { ids: readonly TraderId[]; value: TraderId; onPick(id: TraderId): void; /** In a narrow place: this many to a row, the picture beside the name. */ columns?: number }) {
  return (
    <div className={`grid gap-1 ${columns ? '' : 'auto-cols-fr grid-flow-col'}`} style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined} role="tablist" aria-label={t('market.traders')}>
      {ids.map((id) => (
        <button
          key={id}
          role="tab"
          aria-selected={id === value}
          className={`f-choice flex min-h-11 min-w-0 flex-col items-center gap-0.5 px-0.5 pt-1.5 pb-1 ${id === value ? 'is-on' : ''}`}
          onClick={() => {
            if (id === value) return;
            audio.play('click');
            onPick(id);
          }}
        >
          <TraderPortrait id={id} size={columns ? 34 : 44} hot={id === value} />
          <span className="max-w-full truncate font-display text-[0.64rem] max-[400px]:text-[0.6rem] max-[400px]:tracking-[-0.05em] font-bold tracking-[-0.02em] sm:text-[0.72rem]">{t(`trader.${id}.title`)}</span>
        </button>
      ))}
    </div>
  );
}
