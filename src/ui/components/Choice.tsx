// One answer among a few, each with its own line of explanation, and the group they stand in.
import type { ReactNode } from 'react';
import { DIFFICULTIES, type Difficulty } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { difficultyDesc } from '../contentText';

export function Choice({ on, title, text, onPick }: { on: boolean; title: string; text: string; onPick(): void }) {
  return (
    <button
      role="radio"
      aria-checked={on}
      className={`f-choice flex min-h-12 flex-col items-start gap-0.5 px-3 py-2 text-left ${on ? 'is-on' : ''}`}
      onClick={() => {
        audio.play('click');
        onPick();
      }}
    >
      <span className="font-display text-[0.9rem] font-bold text-[#f0dcb4]">{title}</span>
      <span className="text-[0.8rem] leading-snug text-[#cdbb98]">{text}</span>
    </button>
  );
}

export const ChoiceGroup = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="radiogroup" aria-label={label} className="mb-4 flex flex-col gap-1.5">
    <h3 className="f-kicker">{label}</h3>
    {children}
  </div>
);

/** The difficulties, each with what it changes. */
export const DifficultyChoices = ({ value, onPick }: { value: Difficulty; onPick(d: Difficulty): void }) => (
  <ChoiceGroup label={t('difficulty.pick')}>
    {DIFFICULTIES.map((d) => (
      <Choice key={d} on={value === d} title={t(`difficulty.${d}`)} text={difficultyDesc(d)} onPick={() => onPick(d)} />
    ))}
  </ChoiceGroup>
);
