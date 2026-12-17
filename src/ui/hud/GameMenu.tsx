import { useState } from 'react';
import { t, useLang } from '../../i18n';
import { Modal } from '../components/Modal';

export function GameMenu(props: { onResume(): void; onHelp(): void; onSettings(): void; onLeave(): void }) {
  useLang();
  const [confirm, setConfirm] = useState(false);
  if (confirm)
    return (
      <Modal
        title={t('hud.abandon')}
        onClose={() => setConfirm(false)}
        footer={
          <>
            <button className="f-btn" onClick={() => setConfirm(false)} data-autofocus>
              {t('menu.cancel')}
            </button>
            <button className="f-btn f-btn-danger" onClick={props.onLeave}>
              {t('hud.abandon')}
            </button>
          </>
        }
      >
        <p>{t('hud.abandonConfirm')}</p>
      </Modal>
    );
  return (
    <Modal title={t('hud.menu')} onClose={props.onResume}>
      <div className="flex flex-col gap-2">
        <button className="f-btn f-btn-ember h-13" onClick={props.onResume} data-autofocus>
          {t('hud.resume')}
        </button>
        <button className="f-btn h-12" onClick={props.onHelp}>
          {t('menu.help')}
        </button>
        <button className="f-btn h-12" onClick={props.onSettings}>
          {t('menu.settings')}
        </button>
        <button className="f-btn h-12" onClick={() => setConfirm(true)}>
          {t('hud.abandon')}
        </button>
      </div>
    </Modal>
  );
}
