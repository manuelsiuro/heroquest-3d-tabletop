// A new campaign begins with its land: five pictures side by side (one over the other on a tall screen), the
// chosen one open with its story and its travel rule; under them, the slot the new company is kept in.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { REGION_IDS, type RegionId } from '../../content/world/region';
import { REGIONS } from '../../content/world/regions';
import { audio } from '../../game/audio';
import { loadBook } from '../../game/book';
import { listSaveSlots } from '../../game/saves';
import { t, useLang } from '../../i18n';
import { Confirm, Modal } from '../components/Modal';
import { inFieldOrDialog, useWindowKeys } from '../components/hooks';
import { Icon } from '../forge/icons';
import { ScreenHeader } from '../forge/screen';
import { LAND_LOOK, landName, landPicture } from '../lands';
import { freeSlot, landToTry, occupied, slotWords } from '../slots';
import { useMenuStage } from '../stage/menuStage';
import { pair } from '../text';

export function LandsScreen({ active, chosen, onNext, onBack }: {
  /** The slot in use. */
  active: number;
  /** What was chosen before, coming back from the company. */
  chosen?: { region: RegionId; slot: number };
  onNext(region: RegionId, slot: number): void;
  onBack(): void;
}) {
  useLang();
  useMenuStage('gate');
  const slots = useMemo(listSaveSlots, []);
  const [book] = useState(loadBook);
  const beginner = !Object.keys(book.quests).length;
  const [land, setLand] = useState<RegionId>(chosen?.region ?? landToTry(slots));
  const [slot, setSlot] = useState<number | null>(chosen?.slot ?? freeSlot(slots, active));
  const [picking, setPicking] = useState(false);
  const [asked, setAsked] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const over = slot !== null && occupied(slots[slot]);
  // (the button that led here is gone, and the focus with it)
  useEffect(() => list.current?.querySelector<HTMLElement>('[aria-checked=true]')?.focus(), []);

  const choose = (id: RegionId) => {
    if (id === land) return;
    audio.play('page');
    setLand(id);
  };
  const next = () => {
    if (slot === null) return setPicking(true);
    if (over) return setAsked(true);
    audio.play('select');
    onNext(land, slot);
  };
  useWindowKeys((e) => {
    if (inFieldOrDialog(e)) return;
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (d) {
      e.preventDefault();
      const at = (REGION_IDS.indexOf(land) + d + REGION_IDS.length) % REGION_IDS.length;
      choose(REGION_IDS[at]);
      list.current?.querySelectorAll<HTMLElement>('[role=radio]')[at].focus();
    } else if (e.key === 'Escape') onBack();
  });

  return (
    <div className="forge-ui relative flex h-full w-full flex-col">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(8,6,5,0.5)_15%,rgba(8,6,5,0.9)_85%)]" />
      <div className="relative px-4 sm:px-6">
        <ScreenHeader kicker={t('menu.newCampaign')} title={t('lands.title')} onBack={onBack} />
      </div>
      <div ref={list} className="lands anim-rise" role="radiogroup" aria-label={t('lands.title')}>
        {REGION_IDS.map((id) => {
          const on = id === land;
          const look = LAND_LOOK[id];
          const won = REGIONS[id].chapters.filter((q) => book.quests[q.id]).length;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={pair(landName(id), t(`region.${id}.kicker`))}
              aria-describedby={on ? 'land-told' : undefined}
              tabIndex={on ? 0 : -1}
              className={`land ${on ? 'is-on' : ''}`}
              style={{ '--tint': look.tint, '--picture': `url(${landPicture(id)})` } as CSSProperties}
              onClick={() => choose(id)}
            >
              <span className="land-words">
                <span className="land-name">
                  <Icon name={look.icon} size={on ? 34 : 26} className="land-emblem" />
                  <span className="min-w-0">
                    <span className="land-kicker">{t(`region.${id}.kicker`)}</span>
                    <span className="land-title">{landName(id)}</span>
                  </span>
                </span>
                {on && (
                  <span id="land-told" className="land-told">
                    <span>{t(`region.${id}.desc`)}</span>
                    <span className="land-rule">
                      <Icon name={look.rule} size={17} />
                      <span>{t(`region.${id}.rule`)}</span>
                    </span>
                    <span className="land-rule">
                      <Icon name="scroll" size={17} />
                      <span>{t(won ? 'lands.won' : 'lands.chapters', { n: REGIONS[id].chapters.length, done: won })}</span>
                    </span>
                    {beginner && id === 'vale' && (
                      <span className="land-rule">
                        <Icon name="candle" size={17} />
                        <span>{t('lands.first')}</span>
                      </span>
                    )}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <footer className="lands-foot">
        {/* (a first campaign has nothing to be kept apart from) */}
        {slots.some(occupied) && (
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <p className={`min-w-0 flex-1 text-[0.88rem] leading-snug ${over || slot === null ? 'text-[#ffb894]' : 'text-[#cdbb98]'}`} role="status">
              {slot === null ? t('lands.slot.full') : over ? t('lands.slot.over', { n: slot + 1, what: slotWords(slots[slot]) }) : t('lands.slot.free', { n: slot + 1 })}
            </p>
            <button className="f-btn !min-h-11 shrink-0 !px-3 !text-[0.84rem]" onClick={() => setPicking(true)}>{t('lands.slot.change')}</button>
          </div>
        )}
        <button className="f-btn f-btn-ember !min-h-[3.25rem] px-8 text-[1.02rem] max-sm:w-full [@media(max-height:520px)]:!min-h-11" onClick={next}>
          {t('lands.next')}
        </button>
      </footer>

      {picking && (
        <Modal title={t('lands.slot.pick')} onClose={() => setPicking(false)}>
          <div role="radiogroup" aria-label={t('lands.slot.pick')} className="grid gap-1.5 sm:grid-cols-2">
            {slots.map((s) => (
              <button
                key={s.slot}
                role="radio"
                aria-checked={s.slot === slot}
                data-autofocus={s.slot === slot || undefined}
                className={`f-choice flex min-h-14 items-center gap-3 px-3 py-2 text-left ${s.slot === slot ? 'is-on' : ''}`}
                onClick={() => {
                  audio.play('click');
                  setSlot(s.slot);
                  setPicking(false);
                }}
              >
                <Icon name={s.campaign ? LAND_LOOK[s.campaign.region ?? 'vale'].icon : 'quill'} size={24} className={occupied(s) ? 'text-[#d9a35a]' : 'text-[#7d6f5d]'} />
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[0.92rem] leading-tight font-bold text-[#f0dcb4]">{t('slots.slot', { n: s.slot + 1 })}</span>
                  <span className="block text-[0.84rem] leading-snug text-[#cdbb98]">{slotWords(s)}</span>
                </span>
              </button>
            ))}
          </div>
        </Modal>
      )}
      {asked && slot !== null && (
        <Confirm
          title={t('lands.slot.sure')}
          text={t('lands.slot.sure.text', { n: slot + 1, what: slotWords(slots[slot]) })}
          yes={t('lands.slot.sure.yes')}
          onNo={() => setAsked(false)}
          onYes={() => onNext(land, slot)}
        />
      )}
    </div>
  );
}
