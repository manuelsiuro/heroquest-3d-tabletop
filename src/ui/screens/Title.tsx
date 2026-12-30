import { useMemo, useRef, useState } from 'react';
import { pair, questT } from '../text';
import { questById } from '../../content/quests';
import { chaptersOf } from '../../content/world/regions';
import type { Campaign } from '../../engine/campaign';
import { audio } from '../../game/audio';
import { listSaveSlots, loadQuest, type SaveSlotSummary } from '../../game/saves';
import { useSettings } from '../../game/settings';
import { dayOf } from '../../engine/daily';
import { loadBook } from '../../game/book';
import { landKey, t } from '../../i18n';
import { useLang } from '../useLang';
import { installWay, promptInstall, useInstall } from '../install';
import { Confirm, Modal } from '../components/Modal';
import { Icon, type IconName } from '../forge/icons';
import { LAND_LOOK, landName } from '../lands';
import { occupied, slotWords } from '../slots';
import { useMenuStage } from '../stage/menuStage';
import { Together } from './Together';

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

/** The saved companies: each its land, its slot and how far it is. */
function SaveSlots({ slots, active: current, onSelect, onDelete }: { slots: readonly SaveSlotSummary[]; active: number; onSelect(slot: number): void; onDelete(slot: number): void }) {
  return (
    <div className="title-slots anim-rise" style={{ animationDelay: '0.06s' }} role="group" aria-label={t('slots.title')}>
      <p className="f-kicker mb-1.5 !text-[0.66rem]">{t('slots.title')}</p>
      <div className="title-slot-grid">
        {slots.map((sl) => {
          const active = sl.slot === current;
          const c = sl.campaign;
          const land = c?.region ?? 'vale';
          return (
            <div key={sl.slot} className={`f-choice relative flex min-h-12 items-center px-2.5 py-1.5 text-left ${active ? 'is-on' : ''}`}>
              <button
                type="button"
                className="flex w-full items-center gap-2 text-left before:absolute before:inset-0"
                aria-pressed={active}
                aria-label={pair(t('slots.slot', { n: sl.slot + 1 }), slotWords(sl))}
                onClick={() => onSelect(sl.slot)}
              >
                <Icon name={c ? LAND_LOOK[land].icon : 'quill'} size={19} className="shrink-0 text-[#d9a35a]" />
                <span className="min-w-0 flex-1 pr-3">
                  <span className="block font-display text-[0.72rem] leading-tight font-bold text-[#f0dcb4]">{c ? landName(land) : t('slots.empty')}</span>
                  <span className="f-num block text-[0.7rem] leading-tight text-[#b8a582]">
                    {t('slots.brief', { n: sl.slot + 1, done: c?.completed.length ?? 0, total: chaptersOf(c ?? {}).length })}
                  </span>
                </span>
              </button>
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
  const [confirmDelSlot, setConfirmDelSlot] = useState<number | null>(null);
  const [together, setTogether] = useState(false);
  const [installHelp, setInstallHelp] = useState<string | null>(null);
  const install = useInstall();
  // read again when the active slot or campaign changes
  const [slotTick, setSlotTick] = useState(0);
  const { campaign } = props;
  const save = useMemo(() => loadQuest(props.slot), [props.slot, props.campaign, slotTick]);
  const slots = useMemo(() => listSaveSlots().filter(occupied), [props.slot, props.campaign, slotTick]);
  const [today] = useState(() => loadBook().days[dayOf(new Date())]);
  useMenuStage('gate');
  /** The company's land. */
  const land = campaign?.region ?? 'vale';
  const story = t(landKey('menu.campaignSub', land), { land: landName(land), n: chaptersOf({ region: land }).length });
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
          <p className="text-base text-[#d6c6a6] italic [text-shadow:0_1px_3px_#000,0_0_12px_#000] sm:text-lg">{t(landKey('game.tagline', land))}</p>
        </div>

        {/* a first visit has nothing to choose from: the slots come with the first campaign */}
        {slots.length > 0 && (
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
              {!campaign
                ? t('menu.landsSub')
                : !underWay
                  ? story
                  : questById(underWay.questId).peaceful
                    ? questT(underWay.questId, 'title')
                    : t('menu.continueSub', { quest: questT(underWay.questId, 'title'), round: underWay.round })}
            </small>
          </button>
          <div className="title-ways">
            {underWay && <Way icon="flame" title={t('menu.campaign')} sub={story} locked={false} onClick={click(props.onCampaign)} />}
            {/* (another land's campaign is played on its map: the button above leads there) */}
            {land === 'vale' && <Way icon="map" title={landName(land)} sub={t('vale.menuSub')} locked={!campaign} onClick={way(props.onVale)} />}
            {/* (without a campaign the ember button is this very thing) */}
            {campaign && <Way icon="quill" title={t('menu.newCampaign')} sub={t(slots.some((sl) => sl.campaign?.region) ? 'menu.landsSub' : 'menu.newLands')} locked={false} onClick={click(props.onNew)} />}
            <Way icon="door" title={t('delve.title')} sub={t('delve.menuSub')} locked={!campaign} onClick={way(props.onDelve)} />
            <Way icon="hourglass" title={t('daily.title')} sub={today ? t('daily.menuBest', { n: today.best }) : t('daily.menuSub')} locked={!campaign} onClick={way(props.onDaily)} />
          </div>
          <div className="title-smalls">
            <Small icon="book" label={t('journal.title')} onClick={click(props.onJournal)} />
            <Small icon="scroll" label={t('menu.customScenarios')} onClick={click(props.onCustom)} />
            <Small icon="hand" label={t('menu.together')} onClick={click(() => setTogether(true))} />
            <Small icon="candle" label={t('menu.help')} onClick={click(props.onHelp)} />
            <Small icon="cog" label={t('menu.settings')} onClick={click(props.onSettings)} />
            {install && <Small icon="install" label={t('menu.install')} onClick={click(onInstall)} />}
          </div>
        </nav>
      </main>

      {/* (on a phone the longer menu, with a quest under way or many companies, reaches this corner) */}
      <p className={`f-num absolute right-4 z-10 text-[11px] tracking-[0.2em] text-[#9a8a70] [@media(max-height:520px)]:hidden ${save || slots.length > 2 ? 'max-sm:hidden' : ''}`} style={{ bottom: 'calc(var(--safe-bottom) + 10px)' }}>
        {t('game.version', { v: __APP_VERSION__ })}
      </p>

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
      {together && <Together onClose={() => setTogether(false)} />}
      {installHelp && (
        <Modal title={t('menu.install')} onClose={() => setInstallHelp(null)}>
          <p>{installHelp}</p>
        </Modal>
      )}
    </div>
  );
}
