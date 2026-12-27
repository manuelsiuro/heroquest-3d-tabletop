import { useMemo, useState } from 'react';
import { questT } from '../text';
import { questById, QUESTS } from '../../content/quests';
import type { Campaign } from '../../engine/campaign';
import { audio } from '../../game/audio';
import { listSaveSlots, loadQuest } from '../../game/saves';
import { dayOf } from '../../engine/daily';
import { loadBook } from '../../game/book';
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

/** The three saved companies. */
function SaveSlots({ slots, active: current, onSelect, onDelete }: { slots: ReturnType<typeof listSaveSlots>; active: number; onSelect(slot: number): void; onDelete(slot: number): void }) {
  return (
    <div className="anim-rise max-w-[23.75rem]" style={{ animationDelay: '0.06s' }} role="group" aria-label={t('slots.title')}>
      <p className="f-kicker mb-1.5 !text-[0.66rem]">{t('slots.title')}</p>
      <div className="grid grid-cols-3 gap-1.5">
        {slots.map((sl) => {
          const active = sl.slot === current;
          const occupied = Boolean(sl.campaign || sl.quest);
          return (
            <div
              key={sl.slot}
              className={`f-choice relative flex min-h-12 flex-col items-start justify-center px-2.5 py-1.5 text-left ${active ? 'is-on' : ''}`}
            >
              <button
                type="button"
                className="flex w-full flex-col items-start text-left before:absolute before:inset-0"
                aria-pressed={active}
                onClick={() => onSelect(sl.slot)}
              >
                <span className="font-display text-[0.72rem] font-bold tracking-wide text-[#f0dcb4]">
                  {t('slots.slot', { n: sl.slot + 1 })}
                </span>
                <span className="f-num text-[0.7rem] text-[#b8a582]">
                  {sl.campaign
                    ? t(sl.campaign.cycle ? 'slots.reckoning' : 'slots.progress', { n: sl.campaign.cycle ?? 1, done: sl.campaign.completed.length, total: QUESTS.length })
                    : t('slots.empty')}
                </span>
              </button>
              {occupied && (
                <button
                  type="button"
                  className="absolute top-0 right-0 flex size-11 items-start justify-end rounded-sm p-1.5 text-[#a89270] hover:bg-[rgba(255,90,70,0.2)] hover:text-[#ffb4a4]"
                  aria-label={t('slots.delete', { n: sl.slot + 1 })}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(sl.slot);
                  }}
                >
                  <Icon name="close" size={13} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A way to play, with a line under its name that says what it is. */
function Entry({ title, sub, main, onClick }: { title: string; sub: string; main?: boolean; onClick(): void }) {
  return (
    <button className={`f-menu-item flex-col !items-start !gap-0 ${main ? 'is-main' : ''}`} onClick={onClick}>
      <span>{title}</span>
      <small className="leading-tight [@media(max-height:640px)]:hidden">{sub}</small>
    </button>
  );
}

export function Title(props: {
  campaign: Campaign | null;
  slot: number;
  onSelectSlot(slot: number): void;
  onDeleteSlot(slot: number): void;
  onContinue(): void;
  onCampaign(): void;
  /** The Deep Vaults: generated floors, played by the campaign's company. */
  onDelve(): void;
  onVale(): void;
  /** Play standalone Level Editor scenarios without touching the campaign save. */
  onCustom(): void;
  /** The creatures, finds, deeds and records of every company. */
  onJournal(): void;
  /** Today's vault: the same for everybody, no campaign needed. */
  onDaily(): void;
  onNew(): void;
  onHelp(): void;
  onSettings(): void;
}) {
  useLang();
  const [confirmNew, setConfirmNew] = useState(false);
  const [confirmDelSlot, setConfirmDelSlot] = useState<number | null>(null);
  const [installHelp, setInstallHelp] = useState<string | null>(null);
  const install = useInstall();
  // read again when the active slot or campaign changes
  const [slotTick, setSlotTick] = useState(0);
  const save = useMemo(() => loadQuest(props.slot), [props.slot, props.campaign, slotTick]);
  const slots = useMemo(() => listSaveSlots(), [props.slot, props.campaign, slotTick]);
  const [today] = useState(() => loadBook().days[dayOf(new Date())]);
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
      {/* phones on their side: the menu stands over the gate, on the right */}
      <div className="pointer-events-none absolute inset-0 hidden bg-[rgba(8,6,5,0.5)] [@media(max-height:520px)_and_(min-width:600px)]:block" />
      {/* phones: the menu covers the scene, so darken behind it */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_25%,rgba(8,6,5,0.72)_50%,rgba(8,6,5,0.8)_100%)] sm:hidden" />

      <main
        className="title-stack forge-ui scroll-y relative z-10 flex h-full max-w-[35rem] flex-col gap-7 px-6 py-6 [@media(max-height:900px)]:gap-4 [justify-content:safe_center] max-[400px]:gap-5 sm:px-14"
        style={{ paddingTop: 'calc(var(--safe-top) + 24px)', paddingBottom: 'calc(var(--safe-bottom) + 24px)' }}
      >
        <div className="anim-rise">
          <p className="f-kicker mb-3">{t('game.kicker')}</p>
          {/* a long name (the French one) is set smaller: on two lines, the whole menu stays in view */}
          <h1 className={`title-logo f-logo text-[min(3.4rem,11.5vw,8vh)] ${t('game.title').length > 14 ? 'sm:text-[4rem]' : 'sm:text-[5.4rem]'}`}>{t('game.title')}</h1>
          <div className="f-rule mt-4 mb-3 max-w-[21.25rem]" aria-hidden="true" />
          <p className="max-w-sm text-base text-[#c9b897] italic sm:text-lg">{t('game.tagline')}</p>
        </div>

        {/* a first visit has nothing to choose from: the slots come with the first campaign */}
        {slots.some((sl) => sl.campaign || sl.quest) && (
          <SaveSlots
            slots={slots}
            active={props.slot}
            onSelect={(slot) => click(() => props.onSelectSlot(slot))()}
            onDelete={(slot) => {
              audio.play('click');
              setConfirmDelSlot(slot);
            }}
          />
        )}

        <nav className="anim-rise flex max-w-[23.75rem] flex-col gap-0.5" style={{ animationDelay: '0.12s' }} aria-label={t('menu.title')} onKeyDown={menuKeys}>
          {save && props.campaign && (
            <button className="f-menu-item is-main flex-col !items-start !gap-0" onClick={click(props.onContinue)} data-autofocus>
              <span>{t('menu.continue')}</span>
              <small className="truncate">{questById(save.state.questId).peaceful ? questT(save.state.questId, 'title') : t('menu.continueSub', { quest: questT(save.state.questId, 'title'), round: save.state.round })}</small>
            </button>
          )}
          {props.campaign && <Entry title={t('menu.campaign')} sub={t('menu.campaignSub', { n: QUESTS.length })} main={!save} onClick={click(props.onCampaign)} />}
          {props.campaign && <Entry title={t('vale.title')} sub={t('vale.menuSub')} onClick={click(props.onVale)} />}
          {props.campaign && <Entry title={t('delve.title')} sub={t('delve.menuSub')} onClick={click(props.onDelve)} />}
          {props.campaign && <Entry title={t('daily.title')} sub={today ? t('daily.menuBest', { n: today.best }) : t('daily.menuSub')} onClick={click(props.onDaily)} />}
          {!props.campaign && <Entry title={t('menu.pressStart')} sub={t('menu.campaignSub', { n: QUESTS.length })} main onClick={click(props.onNew)} />}
          <div className="grid grid-cols-2 gap-x-1">
            {props.campaign && (
              <button className="f-menu-item !text-[0.92rem] !tracking-[0.06em]" onClick={click(() => setConfirmNew(true))}>
                {t('menu.newCampaign')}
              </button>
            )}
            <button className="f-menu-item !text-[0.92rem] !tracking-[0.06em]" onClick={click(props.onJournal)}>
              {t('journal.title')}
            </button>
            <button className="f-menu-item !text-[0.92rem] !tracking-[0.06em]" onClick={click(props.onCustom)}>
              {t('menu.customScenarios')}
            </button>
            <button className="f-menu-item !text-[0.92rem] !tracking-[0.06em]" onClick={click(props.onHelp)}>
              {t('menu.help')}
            </button>
            <button className="f-menu-item !text-[0.92rem] !tracking-[0.06em]" onClick={click(props.onSettings)}>
              {t('menu.settings')}
            </button>
            {install && (
              <button className="f-menu-item !text-[0.9rem] !text-[#a8946f]" onClick={click(onInstall)}>
                <Icon name="install" size={16} /> {t('menu.install')}
              </button>
            )}
          </div>
        </nav>
      </main>

      {/* (on a phone the longer menu of a quest under way reaches this corner) */}
      <p className={`f-num absolute right-4 z-10 text-[11px] tracking-[0.2em] text-[#9a8a70] [@media(max-height:520px)]:hidden ${save ? 'max-sm:hidden' : ''}`} style={{ bottom: 'calc(var(--safe-bottom) + 10px)' }}>
        {t('game.version', { v: __APP_VERSION__ })}
      </p>

      {confirmNew && (
        <Confirm title={t('menu.newCampaign')} text={t('menu.confirmNew')} yes={t('menu.confirm')} onNo={() => setConfirmNew(false)} onYes={click(props.onNew)} />
      )}
      {confirmDelSlot !== null && (
        <Confirm
          title={t('slots.delete', { n: confirmDelSlot + 1 })}
          text={t('slots.deleteConfirm', { n: confirmDelSlot + 1 })}
          yes={t('slots.delete', { n: confirmDelSlot + 1 })}
          onNo={() => setConfirmDelSlot(null)}
          onYes={() => {
            const target = confirmDelSlot;
            setConfirmDelSlot(null);
            audio.play('click');
            props.onDeleteSlot(target);
            setSlotTick((x) => x + 1);
          }}
        />
      )}
      {installHelp && (
        <Modal title={t('menu.install')} onClose={() => setInstallHelp(null)}>
          <p>{installHelp}</p>
        </Modal>
      )}
    </div>
  );
}
