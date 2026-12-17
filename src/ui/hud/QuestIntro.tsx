import { t, useLang } from '../../i18n';
import { questById } from '../../content/quests';
import { Modal } from '../components/Modal';

export function QuestIntro({ questId, onBegin }: { questId: string; onBegin(): void }) {
  useLang();
  const q = questById(questId);
  return (
    <Modal
      title={t(`quest.${questId}.title`)}
      kicker={q.order === 0 ? t('campaign.prologue') : t('campaign.chapter', { n: q.order })}
      footer={
        <button className="f-btn f-btn-ember min-h-14 w-full px-6 text-[1.05rem] sm:w-auto sm:px-10" onClick={onBegin} data-autofocus>
          {t('menu.pressStart')}
        </button>
      }
    >
      <div className="f-sheet px-5 py-4">
        <p className="text-[1.05rem] leading-relaxed first-letter:float-left first-letter:mr-1.5 first-letter:font-[family-name:var(--font-display)] first-letter:text-[2.6rem] first-letter:leading-[0.9] first-letter:font-black first-letter:text-[#7a2a0c]">
          {t(`quest.${questId}.brief`)}
        </p>
        <div className="my-3 h-px bg-[linear-gradient(90deg,transparent,rgba(74,44,18,0.5),transparent)]" />
        <p className="flex items-start gap-2 text-[0.95rem]">
          <span className="mt-1 inline-block h-2 w-2 shrink-0 rotate-45 bg-[#8a2a0c]" aria-hidden="true" />
          <span>
            <span className="font-[family-name:var(--font-display)] text-[0.8rem] font-bold tracking-[0.12em] text-[#7a2a0c] uppercase">{t('objective.label')} · </span>
            {t(`quest.${questId}.goal`)}
          </span>
        </p>
      </div>
    </Modal>
  );
}
