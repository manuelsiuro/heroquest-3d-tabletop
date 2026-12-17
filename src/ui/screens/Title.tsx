import { useEffect, useRef, useState } from 'react';
import type { Campaign } from '../../engine/campaign';
import { audio } from '../../game/audio';
import { useSettings } from '../../game/settings';
import { loadQuest } from '../../game/storage';
import { t, useLang } from '../../i18n';
import { createTitleScene } from '../../render/title';
import { installWay, promptInstall, useInstall } from '../install';
import { Modal } from '../components/Modal';
import { Icon } from '../forge/icons';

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
  onNew(): void;
  onHelp(): void;
  onSettings(): void;
}) {
  useLang();
  const settings = useSettings();
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof createTitleScene> | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [installHelp, setInstallHelp] = useState<string | null>(null);
  const install = useInstall();
  const save = loadQuest();

  useEffect(() => {
    if (!canvas.current) return;
    try {
      const q = settings.quality === 'auto' ? (matchMedia('(pointer: coarse)').matches ? 'medium' : 'high') : settings.quality;
      scene.current = createTitleScene(canvas.current, { reducedMotion: settings.reducedMotion, quality: q });
    } catch {
      setFailed(true);
    }
    const ro = new ResizeObserver(() => scene.current?.resize());
    ro.observe(canvas.current);
    return () => {
      ro.disconnect();
      scene.current?.dispose();
      scene.current = null;
    };
    // the scene is rebuilt only on quality change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.quality]);

  useEffect(() => {
    scene.current?.setReducedMotion(settings.reducedMotion);
  }, [settings.reducedMotion]);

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
    <div className="relative h-full w-full overflow-hidden bg-ink">
      {/* a fresh canvas per quality, because the old scene releases its WebGL context */}
      <canvas key={settings.quality} ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden="true" />
      {failed && <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_60%_40%,#3a1c0c_0%,#0b0a09_70%)]" />}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(8,6,5,0.88)_0%,rgba(8,6,5,0.55)_38%,rgba(8,6,5,0)_70%)]" />

      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.55)_0%,transparent_18%,transparent_78%,rgba(0,0,0,0.7)_100%)]" />
      {/* phones: the menu covers the scene, so darken behind it */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_25%,rgba(8,6,5,0.72)_50%,rgba(8,6,5,0.8)_100%)] sm:hidden" />

      <main
        className="title-stack forge-ui relative z-10 flex h-full max-w-[560px] flex-col justify-center gap-7 px-6 sm:px-14"
        style={{ paddingTop: 'calc(var(--safe-top) + 24px)', paddingBottom: 'calc(var(--safe-bottom) + 24px)' }}
      >
        <div className="anim-rise">
          <p className="f-kicker mb-3">{t('game.kicker')}</p>
          <h1 className="title-logo f-logo text-[3.4rem] sm:text-[5.4rem]">{t('game.title')}</h1>
          <div className="f-rule mt-4 mb-3 max-w-[340px]" aria-hidden="true" />
          <p className="max-w-sm text-base text-[#c9b897] italic sm:text-lg">{t('game.tagline')}</p>
        </div>

        <nav className="anim-rise flex max-w-[380px] flex-col gap-0.5" style={{ animationDelay: '0.12s' }} aria-label={t('menu.title')} onKeyDown={menuKeys}>
          {save && props.campaign && (
            <button className="f-menu-item is-main flex-col !items-start !gap-0" onClick={click(props.onContinue)} data-autofocus>
              <span>{t('menu.continue')}</span>
              <small className="truncate">{t('menu.continueSub', { quest: t(`quest.${save.state.questId}.title`), round: save.state.round })}</small>
            </button>
          )}
          {props.campaign && (
            <button className={`f-menu-item ${save ? '' : 'is-main'}`} onClick={click(props.onCampaign)}>
              {t('menu.campaign')}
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
        <Modal
          title={t('menu.newCampaign')}
          onClose={() => setConfirmNew(false)}
          footer={
            <>
              <button className="f-btn" onClick={() => setConfirmNew(false)} data-autofocus>
                {t('menu.cancel')}
              </button>
              <button className="f-btn f-btn-danger" onClick={click(props.onNew)}>
                {t('menu.confirm')}
              </button>
            </>
          }
        >
          <p>{t('menu.confirmNew')}</p>
        </Modal>
      )}
      {installHelp && (
        <Modal title={t('menu.install')} onClose={() => setInstallHelp(null)}>
          <p>{installHelp}</p>
        </Modal>
      )}
    </div>
  );
}
