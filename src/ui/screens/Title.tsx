import { useMemo, useRef, useState } from 'react';
import { questT } from '../text';
import { questById, QUESTS } from '../../content/quests';
import type { Campaign } from '../../engine/campaign';
import { audio } from '../../game/audio';
import { listSaveSlots, loadQuest } from '../../game/saves';
import { useSettings } from '../../game/settings';
import { dayOf } from '../../engine/daily';
import { loadBook } from '../../game/book';
import { t, useLang } from '../../i18n';
import { installWay, promptInstall, useInstall } from '../install';
import { Confirm, Modal } from '../components/Modal';
import { Icon, type IconName } from '../forge/icons';
import { useMenuStage } from '../stage/menuStage';

/** Up and down arrows move between the menu items, like a game menu. */
function menuKeys(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('button')];
  const i = items.indexOf(document.activeElement as HTMLElement);
  const next = items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length];
  e.preventDefault();
  next?.focus();
  audio.play('click');
}

/** The three saved companies. */
function SaveSlots({ slots, active: current, onSelect, onDelete }: { slots: ReturnType<typeof listSaveSlots>; active: number; onSelect(slot: number): void; onDelete(slot: number): void }) {
  return (
    <div className="title-slots anim-rise" style={{ animationDelay: '0.06s' }} role="group" aria-label={t('slots.title')}>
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

/** A way to play: its sign, its name, and a line that says what it is. A `locked` one stands greyed until there is a campaign, and a press shows where to begin. */
function Way({ icon, title, sub, locked, onClick }: { icon: IconName; title: string; sub: string; locked: boolean; onClick(): void }) {
  return (
    <button className="title-way" aria-disabled={locked || undefined} onClick={onClick}>
      <span className="f-socket title-way-sign">
        <Icon name={icon} size={20} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="title-way-name">{title}</span>
        <small>{locked ? t('menu.locked') : sub}</small>
      </span>
      <Icon name={locked ? 'lock' : 'forward'} size={locked ? 15 : 14} className="title-way-end" />
    </button>
  );
}

/** One of the small entries under the ways to play. */
function Small({ icon, label, onClick }: { icon: IconName; label: string; onClick(): void }) {
  return (
    <button className="title-small" onClick={onClick}>
      <Icon name={icon} size={15} />
      <span>{label}</span>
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
  /** Today's vault: the same floor and company for everybody. */
  onDaily(): void;
  onNew(): void;
  onHelp(): void;
  onSettings(): void;
}) {
  useLang();
  const settings = useSettings();
  const [confirmNew, setConfirmNew] = useState(false);
  const [confirmDelSlot, setConfirmDelSlot] = useState<number | null>(null);
  const [installHelp, setInstallHelp] = useState<string | null>(null);
  const install = useInstall();
  // read again when the active slot or campaign changes
  const [slotTick, setSlotTick] = useState(0);
  const { campaign } = props;
  const save = useMemo(() => loadQuest(props.slot), [props.slot, props.campaign, slotTick]);
  const slots = useMemo(() => listSaveSlots(), [props.slot, props.campaign, slotTick]);
  const [today] = useState(() => loadBook().days[dayOf(new Date())]);
  useMenuStage('gate');
  /** The quest to go on with. */
  const underWay = campaign && save ? save.state : null;
  const main = useRef<HTMLButtonElement>(null);

  const click = (fn: () => void) => () => {
    audio.unlock();
    audio.play('click');
    fn();
  };

  /** A way to play; without a campaign yet, a press points at the button that begins one. */
  const way = (go: () => void) => () => {
    if (campaign) return click(go)();
    audio.unlock();
    audio.play('error');
    main.current?.focus();
    if (!settings.reducedMotion) main.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.045)', filter: 'brightness(1.5)' }, { transform: 'scale(1)' }], { duration: 480, easing: 'ease-out' });
  };

  const onInstall = async () => {
    const way = installWay();
    if (way === 'prompt') await promptInstall();
    else if (way) setInstallHelp(t(`install.${way}`));
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* the scene darkens behind the text: the left side, or the foot on a phone held upright */}
      <div className="title-shade" aria-hidden="true" />

      <main
        className="title-stack forge-ui scroll-y"
        style={{ paddingTop: 'calc(var(--safe-top) + var(--pad))', paddingBottom: 'calc(var(--safe-bottom) + var(--pad))' }}
      >
        <div className="title-head anim-rise">
          <p className="f-kicker mb-3">{t('game.kicker')}</p>
          {/* a long name (the French one) is set smaller: on two lines, the whole menu stays in view */}
          <h1 className={`title-logo f-logo ${t('game.title').length > 14 ? 'is-long' : ''}`}>{t('game.title')}</h1>
          <div className="f-rule mt-4 mb-3" aria-hidden="true" />
          <p className="text-base text-[#d6c6a6] italic sm:text-lg">{t('game.tagline')}</p>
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

        <nav className="title-menu anim-rise" style={{ animationDelay: '0.12s' }} aria-label={t('menu.title')} onKeyDown={menuKeys}>
          <button ref={main} className="f-btn f-btn-ember title-go" onClick={click(underWay ? props.onContinue : campaign ? props.onCampaign : props.onNew)} data-autofocus={underWay ? true : undefined}>
            <span>{t(underWay ? 'menu.continue' : campaign ? 'menu.campaign' : 'menu.pressStart')}</span>
            <small>
              {!underWay
                ? t('menu.campaignSub', { n: QUESTS.length })
                : questById(underWay.questId).peaceful
                  ? questT(underWay.questId, 'title')
                  : t('menu.continueSub', { quest: questT(underWay.questId, 'title'), round: underWay.round })}
            </small>
          </button>
          <div className="title-ways">
            {underWay && <Way icon="flame" title={t('menu.campaign')} sub={t('menu.campaignSub', { n: QUESTS.length })} locked={false} onClick={click(props.onCampaign)} />}
            <Way icon="map" title={t('vale.title')} sub={t('vale.menuSub')} locked={!campaign} onClick={way(props.onVale)} />
            <Way icon="door" title={t('delve.title')} sub={t('delve.menuSub')} locked={!campaign} onClick={way(props.onDelve)} />
            <Way icon="hourglass" title={t('daily.title')} sub={today ? t('daily.menuBest', { n: today.best }) : t('daily.menuSub')} locked={!campaign} onClick={way(props.onDaily)} />
          </div>
          <div className="title-smalls">
            {campaign && <Small icon="quill" label={t('menu.newCampaign')} onClick={click(() => setConfirmNew(true))} />}
            <Small icon="book" label={t('journal.title')} onClick={click(props.onJournal)} />
            <Small icon="scroll" label={t('menu.customScenarios')} onClick={click(props.onCustom)} />
            <Small icon="candle" label={t('menu.help')} onClick={click(props.onHelp)} />
            <Small icon="cog" label={t('menu.settings')} onClick={click(props.onSettings)} />
            {install && <Small icon="install" label={t('menu.install')} onClick={click(onInstall)} />}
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
