// Small forged pieces shared by the HUD: body gems and the framed hero portrait.
import { rem } from './rem';
import type { CSSProperties } from 'react';
import { HEROES } from '../../content/heroes';
import type { HeroClass } from '../../engine/types';
import { HeroPortrait } from '../components/HeroPortrait';

/** Body points as faceted rubies set in an iron groove; lost points are dark sockets. */
export function Gems({ n, max, size = 9, mana }: { n: number; max: number; size?: number; /** Blue: mana, not Body. */ mana?: boolean }) {
  return (
    <span className="f-gems" style={{ '--gem': rem(size) } as CSSProperties} aria-hidden="true">
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`f-gem ${mana ? 'is-mana' : ''} ${i < n ? '' : 'is-lost'}`} />
      ))}
    </span>
  );
}

/** The hero's portrait in a riveted iron frame; the frame glows for the active hero. */
export function FramedPortrait({ cls, size = 60, hot, dim }: { cls: HeroClass; size?: number; hot?: boolean; dim?: boolean }) {
  const inset = Math.round(size * 0.12);
  return (
    <span
      className={`f-portrait inline-block shrink-0 ${hot ? 'is-hot' : ''}`}
      style={{ width: rem(size), height: rem(size), '--fw': rem(Math.round(size * 0.26)), '--portrait-bg': `radial-gradient(circle at 50% 30%, ${HEROES[cls].color}55, #0d0a08 75%)` } as CSSProperties}
      aria-hidden="true"
    >
      <span
        className="absolute overflow-hidden"
        style={{ inset, clipPath: 'polygon(18% 0, 82% 0, 100% 18%, 100% 82%, 82% 100%, 18% 100%, 0 82%, 0 18%)' }}
      >
        <HeroPortrait cls={cls} size={size - inset * 2} dim={dim} />
      </span>
      <span className="f-studs" />
    </span>
  );
}

/** How many things wait behind a button, on its corner (its label says so too); nothing for none. */
export const Waiting = ({ n }: { n: number }) =>
  n > 0 && (
    <span className="f-num pointer-events-none absolute -top-1 -right-1 z-10 flex h-[1.15rem] min-w-[1.15rem] items-center justify-center rounded-full bg-[#ff8a3a] px-1 text-[0.68rem] leading-none font-bold text-[#1c0d04] shadow-[0_0_0_2px_#14100d]" aria-hidden="true">
      {n > 9 ? '9+' : n}
    </span>
  );
