// The chapters to choose from: a list beside the war table, a grid of chips on a phone.
import type { Ref } from 'react';
import { QUESTS } from '../../content/quests';
import { t } from '../../i18n';
import type { QuestMark } from '../../render/title';
import { Icon } from '../forge/icons';
import { chapterName } from '../vale/Errands';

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
  sel: string;
  mark(id: string): QuestMark;
  onPick(id: string): void;
}

export function QuestList({ list, sel, mark, short, onPick }: Picker & { list: Ref<HTMLOListElement>; short: boolean }) {
  return (
    <ol ref={list} className="pointer-events-auto flex flex-col" aria-label={t('campaign.title')}>
      {QUESTS.map((qq) => (
        <li key={qq.id}>
          <button
            className={`f-menu-item !py-1 !text-[0.95rem] ${short ? '!min-h-[2.75rem]' : '!min-h-[3.25rem]'} ${mark(qq.id) === 'locked' ? 'opacity-80' : ''}`}
            aria-current={qq.id === sel ? 'true' : undefined}
            onClick={() => onPick(qq.id)}
          >
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="f-kicker !text-[0.66rem] !tracking-[0.16em]">{chapterName(qq.order)}</span>
              <span>{t(`quest.${qq.id}.title`)}</span>
            </span>
            <QuestStatus mark={mark(qq.id)} />
          </button>
        </li>
      ))}
    </ol>
  );
}

/** Two rows of five on narrow phones, so every chip is a comfortable tap target. */
export function QuestChips({ sel, mark, onPick }: Picker) {
  return (
    <div className="pointer-events-auto mx-auto grid w-full max-w-[30rem] grid-cols-5 gap-1 sm:grid-cols-10" role="tablist" aria-label={t('campaign.title')}>
      {QUESTS.map((qq) => (
        <button
          key={qq.id}
          role="tab"
          aria-selected={qq.id === sel}
          aria-label={t(`quest.${qq.id}.title`)}
          className={`f-choice flex h-11 min-w-0 items-center justify-center [--fw:8px] ${qq.id === sel ? 'is-on' : ''}`}
          onClick={() => onPick(qq.id)}
        >
          {mark(qq.id) === 'locked' ? <QuestStatus mark={mark(qq.id)} /> : qq.order === 0 ? <Icon name="door" size={16} /> : <span className="f-num text-[1rem]">{qq.order}</span>}
        </button>
      ))}
    </div>
  );
}
