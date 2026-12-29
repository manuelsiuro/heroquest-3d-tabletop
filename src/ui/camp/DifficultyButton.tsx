import { useState } from 'react';
import { createPortal } from 'react-dom';
import { difficultyOf } from '../../content/difficulty';
import type { CampDo } from '../../engine/camp/step';
import { easiestOf, type Campaign } from '../../engine/campaign';
import type { Difficulty } from '../../engine/types';
import { t } from '../../i18n';
import { DifficultyChoices } from '../components/Choice';
import { Modal } from '../components/Modal';
import { Icon } from '../forge/icons';

/** The difficulty as it is, and the dialog that tells what each one changes. `easiest`: the easiest the company has won a quest on. */
export function DifficultyButton({ value, note, easiest, onPick, className = '' }: { value: Difficulty; note: string; easiest: Difficulty | null; onPick(d: Difficulty): void; className?: string }) {
  const [open, setOpen] = useState(false);
  const deed = t('deed.grim_king');
  return (
    <>
      <button type="button" className={`f-btn !min-h-11 !px-3 !text-[0.82rem] ${className}`} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Icon name="skull" size={15} className="shrink-0" />
        {t('difficulty.now', { name: t(`difficulty.${value}`) })}
      </button>
      {/* it opens from a scrolling sheet: the dialog goes over the whole screen */}
      {open &&
        createPortal(
          <Modal
            title={t('difficulty.label')}
            onClose={() => setOpen(false)}
            footer={
              <button className="f-btn f-btn-ember !min-h-12 w-full sm:w-auto sm:px-10" onClick={() => setOpen(false)}>
                {t('difficulty.keep', { name: t(`difficulty.${value}`) })}
              </button>
            }
          >
            <DifficultyChoices value={value} onPick={onPick} />
            <p className="mb-2 text-[0.92rem] leading-snug text-[#e3d3b4]">{note}</p>
            <p className="flex items-start gap-2 text-[0.88rem] leading-snug text-[#cdbb98]">
              <Icon name="crown" size={15} className="mt-0.5 shrink-0" />
              <span>{easiest && easiest !== 'grimdark' ? t('difficulty.deedLost', { deed, name: t(`difficulty.${easiest}`) }) : t('difficulty.deed', { deed })}</span>
            </p>
          </Modal>,
          document.body
        )}
    </>
  );
}

/** The campaign's difficulty at the camp: another holds from the next quest on. */
export const CampDifficulty = ({ campaign: c, act }: { campaign: Campaign; act: CampDo }) => (
  <DifficultyButton className="self-start" value={difficultyOf(c.difficulty)} note={t('difficulty.fromNext')} easiest={easiestOf(c)} onPick={(d) => act({ t: 'difficulty', to: d })} />
);
