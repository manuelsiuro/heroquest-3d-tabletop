import { useEffect, useRef, useState } from 'react';
import { BookOpen, Download, Settings as Cog } from 'lucide-react';
import type { Campaign } from '../../engine/campaign';
import { audio } from '../../game/audio';
import { useSettings } from '../../game/settings';
import { loadQuest } from '../../game/storage';
import { t, useLang } from '../../i18n';
import { createTitleScene } from '../../render/title';
import { installWay, promptInstall, useInstall } from '../install';
import { Modal } from '../components/Modal';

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

  useEffect(() => {
    const start = () => audio.startMusic(0);
    window.addEventListener('pointerdown', start, { once: true });
    return () => window.removeEventListener('pointerdown', start);
  }, []);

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

      <main
        className="title-stack relative z-10 flex h-full max-w-[560px] flex-col justify-center gap-6 px-6 sm:px-12"
        style={{ paddingTop: 'calc(var(--safe-top) + 24px)', paddingBottom: 'calc(var(--safe-bottom) + 24px)' }}
      >
        <div className="anim-rise">
          <p className="font-display mb-2 text-xs tracking-[0.4em] text-brass/80 uppercase">{t('game.kicker')}</p>
          <h1 className="title-logo font-display title-glow text-5xl leading-[0.95] font-black sm:text-7xl">{t('game.title')}</h1>
          <p className="mt-3 max-w-sm text-sm text-ash sm:text-base">{t('game.tagline')}</p>
        </div>

        <nav className="flex flex-col gap-2.5 anim-rise" style={{ animationDelay: '0.12s' }} aria-label={t('menu.title')}>
          {save && props.campaign && (
            <button className="btn btn-primary h-14 justify-between text-left" onClick={click(props.onContinue)} data-autofocus>
              <span className="font-display text-lg">{t('menu.continue')}</span>
              <span className="truncate text-xs opacity-80">
                {t('menu.continueSub', { quest: t(`quest.${save.state.questId}.title`), round: save.state.round })}
              </span>
            </button>
          )}
          {props.campaign && (
            <button className={`btn h-12 ${save ? '' : 'btn-primary'} font-display text-lg`} onClick={click(props.onCampaign)}>
              {t('menu.campaign')}
            </button>
          )}
          {!props.campaign && (
            <button className="btn btn-primary font-display h-14 text-lg" onClick={click(props.onNew)}>
              {t('menu.pressStart')}
            </button>
          )}
          {props.campaign && (
            <button className="btn h-11" onClick={click(() => setConfirmNew(true))}>
              {t('menu.newCampaign')}
            </button>
          )}
          <div className="flex gap-2.5">
            <button className="btn h-11 flex-1" onClick={click(props.onHelp)}>
              <BookOpen size={18} aria-hidden="true" /> {t('menu.help')}
            </button>
            <button className="btn h-11 flex-1" onClick={click(props.onSettings)}>
              <Cog size={18} aria-hidden="true" /> {t('menu.settings')}
            </button>
          </div>
          {install && (
            <button className="btn btn-ghost h-11 self-start text-brass-hi" onClick={click(onInstall)}>
              <Download size={18} aria-hidden="true" /> {t('menu.install')}
            </button>
          )}
        </nav>
      </main>

      <p className="nums absolute right-3 z-10 text-[11px] text-ash/70" style={{ bottom: 'calc(var(--safe-bottom) + 8px)' }}>
        {t('game.version', { v: __APP_VERSION__ })}
      </p>

      {confirmNew && (
        <Modal
          title={t('menu.newCampaign')}
          onClose={() => setConfirmNew(false)}
          footer={
            <>
              <button className="btn" onClick={() => setConfirmNew(false)} data-autofocus>
                {t('menu.cancel')}
              </button>
              <button className="btn btn-danger" onClick={click(props.onNew)}>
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
