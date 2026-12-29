// Small pieces shared by the screens of a table of several.
import type { ReactNode } from 'react';
import type { Colour } from '../../table/types';
import { ScreenHeader } from '../forge/screen';
import { useMenuStage } from '../stage/menuStage';

export const COLOUR: Record<Colour, string> = { ember: '#ff8a4a', sky: '#6fc3ff', moss: '#9ccf6a', violet: '#c49bff', gold: '#ffd25a', rose: '#ff9ab8' };

/** A player: their first letter in their colour. */
export const Dot = ({ name, colour, away, size = 26 }: { name: string; colour: Colour; away?: boolean; size?: number }) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-[#140d08] shadow-[0_0_0_2px_#140d08] ${away ? 'opacity-40 grayscale' : ''}`}
    style={{ background: COLOUR[colour], width: size, height: size, fontSize: size * 0.55 }}
    aria-hidden="true"
  >
    {[...name][0]?.toUpperCase()}
  </span>
);

/** A page of the table before and between the games: one sheet over the menu's 3D scene. */
export function Page({ kicker, title, onBack, wide, footer, children }: { kicker?: string; title: string; onBack?(): void; wide?: boolean; footer?: ReactNode; children: ReactNode }) {
  useMenuStage('gate');
  return (
    <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(8,6,5,0.35)_20%,rgba(8,6,5,0.85)_80%)]" />
      <div className="relative px-4 sm:px-6">
        <ScreenHeader kicker={kicker} title={title} onBack={onBack} />
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pt-2" style={{ paddingBottom: 'calc(var(--safe-bottom) + 12px)' }}>
        <article className={`f-panel anim-rise pointer-events-auto flex max-h-full min-h-0 w-full flex-col [--fw:20px] ${wide ? 'max-w-4xl' : 'max-w-lg'}`}>
          <div className="scroll-y flex min-h-0 flex-1 flex-col gap-4 px-5 pt-7 pb-4 sm:px-7 [@media(max-height:520px)]:gap-2.5 [@media(max-height:520px)]:pt-5">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 px-5 pt-1.5 pb-6 sm:px-7">{footer}</div>}
        </article>
      </div>
    </div>
  );
}

export const Field = ({ label, note, id, children }: { label: string; note?: string; id?: string; children: ReactNode }) => (
  <div className="flex flex-col gap-1.5">
    <label className="f-kicker" htmlFor={id}>
      {label}
    </label>
    {children}
    {note && <p className="text-[0.82rem] leading-snug text-[#cdbb98]">{note}</p>}
  </div>
);

export const INPUT = 'min-h-11 w-full rounded-sm border border-[rgba(200,160,110,0.3)] bg-[rgba(10,8,7,0.6)] px-3 text-[1rem] text-[#eadbbf] placeholder:text-[#a08f76]';
