import { t } from '../../i18n';
import { Modal } from './Modal';

/** Another tab played on with what is on this one's table: whose progress stays? */
export function TabsModal({ onOurs, onTheirs }: { onOurs(): void; onTheirs(): void }) {
  return (
    <Modal
      title={t('tabs.title')}
      footer={
        <>
          <button className="f-btn" onClick={onOurs}>
            {t('tabs.ours')}
          </button>
          <button className="f-btn f-btn-ember" data-autofocus onClick={onTheirs}>
            {t('tabs.theirs')}
          </button>
        </>
      }
    >
      <p>{t('tabs.text')}</p>
    </Modal>
  );
}
