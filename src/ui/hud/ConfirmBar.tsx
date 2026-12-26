// A small question over the action bar: which target, walk there, end the turn. The board and its
// keys stay live around it (`data-ask`, see useGameKeys): Escape says no, Enter takes the answer in focus.
import type { ReactNode } from 'react';

export function AskBar({ label, alert, column, children }: { label: string; alert?: boolean; column?: boolean; children: ReactNode }) {
  return (
    <div
      className={`forge-ui f-plate anim-rise pointer-events-auto absolute left-1/2 z-40 flex -translate-x-1/2 px-4 text-[0.9rem] text-[#f0dcb4] ${column ? 'max-w-[min(34rem,calc(100vw-24px))] flex-col gap-2 py-3' : 'flex-wrap items-center justify-center gap-3 py-2.5'}`}
      style={{ bottom: 'calc(var(--safe-bottom) + var(--actionbar-h, 92px) + 12px)' }}
      data-ask=""
      role={alert ? 'alertdialog' : 'dialog'}
      aria-label={label}
    >
      {children}
    </div>
  );
}

/** A question with two answers. */
export function ConfirmBar({ text, yes, no, alert, onYes, onNo }: { text: string; yes: string; no: string; alert?: boolean; onYes(): void; onNo(): void }) {
  return (
    <AskBar label={text} alert={alert}>
      <span>{text}</span>
      <div className="flex gap-2">
        <button className="f-btn !min-h-11 !px-3 !text-[0.8rem] whitespace-nowrap" onClick={onNo}>
          {no}
        </button>
        <button className="f-btn f-btn-ember !min-h-11 !px-3 !text-[0.8rem] whitespace-nowrap" onClick={onYes} autoFocus>
          {yes}
        </button>
      </div>
    </AskBar>
  );
}
