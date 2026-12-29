// The chapters to choose from: a list beside the war table, a grid of chips on a phone.
import type { CSSProperties, Ref } from 'react';
import type { QuestDef } from '../../engine/types';
import { t } from '../../i18n';
import type { QuestMark } from '../../render/menuState';
import { Icon } from '../forge/icons';
import { chapterName, chapterNo } from '../text';

/** Won, next, or still locked. */
export function QuestStatus({ mark: m }: { mark: QuestMark }) {
  return m === 'done' ? (
    <Icon name="check" size={15} className="text-[#d9a35a]" label={t('campaign.done')} />
  ) : m === 'open' ? (
    <Icon name="flame" size={15} className="text-[#ff9a4a]" label={t('campaign.next')} />
  ) : (
    <Icon name="lock" size={14} className="text-[#94856f]" label={t('campaign.locked')} />
  );
}

interface Picker {
  chapters: readonly QuestDef[];
  /** What the story is called. */
  label: string;
  sel: string;
  mark(id: string): QuestMark;
  onPick(id: string): void;
}

export function QuestList({ chapters, label, list, sel, mark, short, onPick }: Picker & { list: Ref<HTMLOListElement>; short: boolean }) {
  return (
    <ol ref={list} className="pointer-events-auto flex flex-col" aria-label={label}>
      {chapters.map((qq) => (
        <li key={qq.id}>
          <button
            className={`f-menu-item !py-1 !text-[0.95rem] ${short ? '!min-h-[2.75rem]' : '!min-h-[3.25rem]'} ${mark(qq.id) === 'locked' ? 'opacity-80' : ''}`}
            aria-current={qq.id === sel ? 'true' : undefined}
            onClick={() => onPick(qq.id)}
          >
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="f-kicker !text-[0.66rem] !tracking-[0.16em]">{chapterName(qq.id)}</span>
              <span>{t(`quest.${qq.id}.title`)}</span>
            </span>
            <QuestStatus mark={mark(qq.id)} />
          </button>
        </li>
      ))}
    </ol>
  );
}

/** Two rows on narrow phones, so every chip is a comfortable tap target. */
export function QuestChips({ chapters, label, sel, mark, onPick }: Picker) {
  return (
    <div className="pointer-events-auto mx-auto grid w-full max-w-[30rem] grid-cols-[repeat(var(--half),minmax(0,1fr))] gap-1 sm:grid-cols-[repeat(calc(2*var(--half)),minmax(0,1fr))]" style={{ '--half': Math.ceil(chapters.length / 2) } as CSSProperties} role="tablist" aria-label={label}>
      {chapters.map((qq) => (
        <button
          key={qq.id}
          role="tab"
          aria-selected={qq.id === sel}
          aria-label={t(`quest.${qq.id}.title`)}
          className={`f-choice flex h-11 min-w-0 items-center justify-center [--fw:8px] ${qq.id === sel ? 'is-on' : ''}`}
          onClick={() => onPick(qq.id)}
        >
          {mark(qq.id) === 'locked' ? <QuestStatus mark={mark(qq.id)} /> : chapterNo(qq.id) === 0 ? <Icon name="door" size={16} /> : <span className="f-num text-[1rem]">{chapterNo(qq.id)}</span>}
        </button>
      ))}
    </div>
  );
}
