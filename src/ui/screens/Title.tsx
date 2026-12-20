import { useMemo, useState } from 'react';
import { questT } from '../text';
import type { Campaign } from '../../engine/campaign';
import { audio } from '../../game/audio';
import { loadQuest } from '../../game/storage';
import { t, useLang } from '../../i18n';
import { installWay, promptInstall, useInstall } from '../install';
import { Confirm, Modal } from '../components/Modal';
import { Icon } from '../forge/icons';
import { useMenuStage } from '../stage/menuStage';

/** Up and down arrows move between the menu items, like a game menu. */
function menuKeys(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('.f-menu-item')];
  const i = items.indexOf(document.activeElement as HTMLElement);
  const next = items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length];
  e.preventDefault();
  next?.focus();
  audio.play('click');
}

export function Title(props: {
  campaign: Campaign | null;
  onContinue(): void;
  onCampaign(): void;
  /** The Deep Vaults: generated floors, played by the campaign's company. */
  onDelve(): void;
  /** Play standalone Level Editor scenarios without touching the campaign save. */
  onCustom(): void;
  onNew(): void;
  onHelp(): void;
  onSettings(): void;
}) {
  useLang();
  const [confirmNew, setConfirmNew] = useState(false);
  const [installHelp, setInstallHelp] = useState<string | null>(null);
  const install = useInstall();
  // read again only when the campaign changes (a reset wipes the save), not on every render
  const save = useMemo(loadQuest, [props.campaign]);
  useMenuStage('gate');

  const click = (fn: () => void) => () => {
    audio.unlock();
    audio.play('click');
    fn();
  };

  const onInstall = async () => {
    const way = installWay();
    if (way === 'prompt') await promptInstall();
    else if (way) setInstallHelp(t(`install.${way}`));
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(8,6,5,0.88)_0%,rgba(8,6,5,0.55)_38%,rgba(8,6,5,0)_70%)]" />

      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.55)_0%,transparent_18%,transparent_78%,rgba(0,0,0,0.7)_100%)]" />
      {/* phones: the menu covers the scene, so darken behind it */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_25%,rgba(8,6,5,0.72)_50%,rgba(8,6,5,0.8)_100%)] sm:hidden" />

      <main
        className="title-stack forge-ui scroll-y relative z-10 flex h-full max-w-[560px] flex-col gap-7 px-6 py-6 [justify-content:safe_center] max-[400px]:gap-5 sm:px-14"
        style={{ paddingTop: 'calc(var(--safe-top) + 24px)', paddingBottom: 'calc(var(--safe-bottom) + 24px)' }}
      >
        <div className="anim-rise">
          <p className="f-kicker mb-3">{t('game.kicker')}</p>
          <h1 className="title-logo f-logo text-[min(3.4rem,11.5vw,8vh)] sm:text-[5.4rem]">{t('game.title')}</h1>
          <div className="f-rule mt-4 mb-3 max-w-[340px]" aria-hidden="true" />
          <p className="max-w-sm text-base text-[#c9b897] italic sm:text-lg">{t('game.tagline')}</p>
        </div>

        <nav className="anim-rise flex max-w-[380px] flex-col gap-0.5" style={{ animationDelay: '0.12s' }} aria-label={t('menu.title')} onKeyDown={menuKeys}>
          {save && props.campaign && (
            <button className="f-menu-item is-main flex-col !items-start !gap-0" onClick={click(props.onContinue)} data-autofocus>
              <span>{t('menu.continue')}</span>
              <small className="truncate">{t('menu.continueSub', { quest: questT(save.state.questId, 'title'), round: save.state.round })}</small>
            </button>
          )}
          {props.campaign && (
            <button className={`f-menu-item ${save ? '' : 'is-main'}`} onClick={click(props.onCampaign)}>
              {t('menu.campaign')}
            </button>
          )}
          {props.campaign && (
            <button className="f-menu-item flex-col !items-start !gap-0" onClick={click(props.onDelve)}>
              <span>{t('delve.title')}</span>
              <small className="truncate">{t('delve.menuSub')}</small>
            </button>
          )}
          {!props.campaign && (
            <button className="f-menu-item is-main" onClick={click(props.onNew)}>
              {t('menu.pressStart')}
            </button>
          )}
          {props.campaign && (
            <button className="f-menu-item" onClick={click(() => setConfirmNew(true))}>
              {t('menu.newCampaign')}
            </button>
          )}
          <button className="f-menu-item" onClick={click(props.onCustom)}>
            {t('menu.customScenarios')}
          </button>
          <button className="f-menu-item" onClick={click(props.onHelp)}>
            {t('menu.help')}
          </button>
          <button className="f-menu-item" onClick={click(props.onSettings)}>
            {t('menu.settings')}
          </button>
          {install && (
            <button className="f-menu-item !text-[0.9rem] !text-[#a8946f]" onClick={click(onInstall)}>
              <Icon name="install" size={16} /> {t('menu.install')}
            </button>
          )}
        </nav>
      </main>

      <p className="f-num absolute right-4 z-10 text-[11px] tracking-[0.2em] text-[#8a7a62]" style={{ bottom: 'calc(var(--safe-bottom) + 10px)' }}>
        {t('game.version', { v: __APP_VERSION__ })}
      </p>

      {confirmNew && (
        <Confirm title={t('menu.newCampaign')} text={t('menu.confirmNew')} yes={t('menu.confirm')} onNo={() => setConfirmNew(false)} onYes={click(props.onNew)} />
      )}
      {installHelp && (
        <Modal title={t('menu.install')} onClose={() => setInstallHelp(null)}>
          <p>{installHelp}</p>
        </Modal>
      )}
    </div>
  );
}
