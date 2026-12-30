import { useState } from 'react';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Confirm, Modal } from '../components/Modal';

export function GameMenu(props: { /** What leaving is called where nothing is lost by it. */ leave?: string; onResume(): void; onHelp(): void; onSettings(): void; onLeave(): void }) {
  useLang();
  const [confirm, setConfirm] = useState(false);
  if (confirm)
    return <Confirm title={t('hud.abandon')} text={t('hud.abandonConfirm')} yes={t('hud.abandon')} onNo={() => setConfirm(false)} onYes={props.onLeave} />;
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
        <button className="f-btn h-12" onClick={() => (props.leave ? props.onLeave() : setConfirm(true))}>
          {props.leave ?? t('hud.abandon')}
        </button>
      </div>
    </Modal>
  );
}
