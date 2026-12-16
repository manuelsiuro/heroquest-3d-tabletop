import { t, useLang } from '../../i18n';
import { questById } from '../../content/quests';
import { Modal } from '../components/Modal';

export function QuestIntro({ questId, onBegin }: { questId: string; onBegin(): void }) {
  useLang();
  const q = questById(questId);
  return (
    <Modal
      title={t(`quest.${questId}.title`)}
      footer={
        <button className="btn btn-primary font-display h-12 px-8 text-lg" onClick={onBegin} data-autofocus>
          {t('menu.pressStart')}
        </button>
      }
    >
      <p className="mb-1 text-xs tracking-widest text-brass uppercase">{(q.order === 0 ? t('campaign.prologue') : t('campaign.chapter', { n: q.order }))}</p>
      <p className="mb-4 leading-relaxed text-bone/90">{t(`quest.${questId}.brief`)}</p>
      <p className="rounded-lg border border-[var(--line)] bg-black/25 px-3 py-2 text-sm">
        <span className="font-semibold text-ember-hi">{t('objective.label')} · </span>
        {t(`quest.${questId}.goal`)}
      </p>
    </Modal>
  );
}
