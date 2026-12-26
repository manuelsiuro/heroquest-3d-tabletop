import { useEffect, useRef, useState, type ReactNode } from 'react';
import { paidReward } from '../../content/difficulty';
import { QUESTS } from '../../content/quests';
import type { PlaceId } from '../../content/world/places';
import { Campaign, unlockedQuests } from '../../engine/campaign';
import { placeOf } from '../../engine/journey';
import { heroDef, heroSpeed } from '../../engine/queries';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import type { QuestMark } from '../../render/title';
import { inFieldOrDialog, useWindowKeys } from '../components/hooks';
import { Icon } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { TrinketBadge } from '../forge/trinket';
import { ScreenHeader } from '../forge/screen';
import { blessingRule } from '../camp/Road';
import { SpellBookButton } from '../market/SpellBook';
import { useMenuStage, useShort } from '../stage/menuStage';

/** Phones: an icon button with its name under it, on the line of the heroes' gold. */
const Named = ({ label, children }: { label: string; children: ReactNode }) => (
  <span className="flex flex-col items-center gap-0.5">
    {children}
    <span className="font-display text-[0.72rem] font-bold text-[#cdbb98] [text-shadow:0_1px_3px_#000]" aria-hidden="true">
      {label}
    </span>
  </span>
);

/** The war table: the descent drawn on a map, one marker per quest. */
export function CampaignScreen(props: {
  campaign: Campaign;
  onStart(id: string): void;
  onMarket(): void;
  /** Out of the vaults, onto the vale's map (`to`: looking at this place). */
  onVale(to?: PlaceId): void;
  onCampaign(c: Campaign): void;
  /** Opens the talent choice, while one waits. */
  onTalents?(): void;
  onBack(): void;
  onHelp(): void;
  onSettings(): void;
}) {
  useLang();
  const c = props.campaign;
  const unlocked = unlockedQuests(c);
  const firstOpen = QUESTS.find((q) => !c.completed.includes(q.id))?.id ?? QUESTS[QUESTS.length - 1].id;
  const [sel, setSel] = useState(firstOpen);
  const idx = QUESTS.findIndex((qq) => qq.id === sel);
  const q = QUESTS[idx];
  const open = unlocked.includes(sel);
  const done = c.completed.includes(sel);
  const at = placeOf(sel);
  const allDone = QUESTS.every((qq) => c.completed.includes(qq.id));
  const mark = (id: string): QuestMark => (c.completed.includes(id) ? 'done' : unlocked.includes(id) ? 'open' : 'locked');
  const tall = useMenuStage('map', { quest: idx, marks: QUESTS.map((qq) => mark(qq.id)), wide: [-0.04, 0.03], tall: [0, -0.3] });

  const short = useShort();
  const sideways = short && !tall;
  // ten quests: the chosen one scrolls into view in the side list (landscape phones show a few at a time)
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    listRef.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);
  const choose = (id: string) => {
    if (id === sel) return;
    audio.play('page');
    setSel(id);
  };
  useWindowKeys((e) => {
    if (inFieldOrDialog(e)) return;
    const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    choose(QUESTS[Math.min(QUESTS.length - 1, Math.max(0, idx + d))].id);
  });

  const chapter = (order: number) => (order === 0 ? t('campaign.prologue') : t('campaign.chapter', { n: order }));
  const status = (id: string) => {
    const m = mark(id);
    return m === 'done' ? (
      <Icon name="check" size={15} className="text-[#d9a35a]" label={t('campaign.done')} />
    ) : m === 'open' ? (
      <Icon name="flame" size={15} className="text-[#ff9a4a]" label={t('campaign.next')} />
    ) : (
      <Icon name="lock" size={14} className="text-[#94856f]" label={t('campaign.locked')} />
    );
  };

  const tools = (
    <div className="pointer-events-auto flex gap-2" style={{ paddingTop: 'calc(var(--safe-top) + 12px)' }}>
      {sideways && (
        <button className="f-btn" onClick={props.onMarket}>
          <Icon name="coin" size={18} />
          {t('campaign.market')}
        </button>
      )}
      {sideways && <SpellBookButton icon campaign={c} onChange={props.onCampaign} />}
      <button className={`f-btn ${sideways ? 'f-btn-icon' : 'max-sm:w-11 max-sm:!px-0'}`} onClick={() => props.onVale()} aria-label={t('vale.camp')} title={t('vale.camp')}>
        <Icon name="boots" size={18} />
        {!sideways && <span className="max-sm:hidden">{t('vale.camp')}</span>}
      </button>
      <button className="f-btn f-btn-icon" onClick={props.onHelp} aria-label={t('menu.help')}>
        <Icon name="book" size={20} />
      </button>
      <button className="f-btn f-btn-icon" onClick={props.onSettings} aria-label={t('menu.settings')}>
        <Icon name="cog" size={20} />
      </button>
    </div>
  );

  const waiting = (
    <div className="pointer-events-auto flex flex-wrap justify-center gap-2">
      {props.onTalents && (
        <button className="f-btn f-btn-ember !min-h-11 !px-3 !text-[0.84rem]" onClick={props.onTalents}>
          <Icon name="crown" size={16} />
          {t('campaign.talents')}
        </button>
      )}
      {c.blessing && (
        <span className={`f-plate flex min-h-10 items-center gap-1.5 px-3 text-[0.84rem] ${c.blessing === 'omen' ? 'text-[#ff9c86]' : 'text-[#ffe2ac]'}`} title={blessingRule(c.blessing)}>
          <Icon name="candle" size={15} />
          {t(`blessing.${c.blessing}`)}
        </span>
      )}
    </div>
  );

  const company = (
    <div className="pointer-events-auto flex items-end gap-2">
      <ul className="flex gap-1.5" aria-label={t('campaign.party')}>
        {c.party.map((p) => {
          const def = heroDef(p);
          const gear = [p.equipment.weapon && t(`item.${p.equipment.weapon}.name`), p.equipment.body && t(`item.${p.equipment.body}.name`), p.trinket && t(`item.${p.trinket}.name`)]
            .filter(Boolean)
            .join(' · ');
          return (
            <li
              key={p.cls}
              className="flex flex-col items-center gap-0.5"
              title={`${t(`hero.${p.cls}.name`)} — ${gear || t(`hero.${p.cls}.class`)} · ${t('stat.defence')} ${def} · ${t('stat.speed')} ${heroSpeed(p)}+${p.wounds ? ` · ${t('wound.badge', { n: p.wounds })}` : ''}`}
            >
              <span className="relative flex">
                <FramedPortrait cls={p.cls} size={tall ? 44 : 52} />
                {p.trinket && <TrinketBadge id={p.trinket} size={tall ? 20 : 22} />}
                {Boolean(p.wounds) && (
                  <span
                    className="absolute -top-1 -left-1 rounded-full border border-[#ff7a6a] bg-[#5a140e] px-1 text-[0.65rem] font-bold leading-tight text-[#ffd5ce]"
                    aria-label={t('wound.badge', { n: p.wounds! })}
                  >
                    −{p.wounds}
                  </span>
                )}
              </span>
              <span className="f-num flex items-center gap-1 text-[0.78rem] text-[#e8c27a] [text-shadow:0_1px_3px_#000]">
                <Icon name="coin" size={11} />
                {p.gold}
              </span>
            </li>
          );
        })}
      </ul>
      {tall ? (
        <Named label={t('campaign.market')}>
          <button className="f-btn f-btn-icon" onClick={props.onMarket} aria-label={t('campaign.market')}>
            <Icon name="coin" size={20} />
          </button>
        </Named>
      ) : (
        <button className="f-btn mb-5 ml-1" onClick={props.onMarket}>
          <Icon name="coin" size={18} />
          {t('campaign.market')}
        </button>
      )}
      {tall ? (
        <Named label={t('spells.title')}>
          <SpellBookButton icon campaign={c} onChange={props.onCampaign} />
        </Named>
      ) : (
        <SpellBookButton className="mb-5" campaign={c} onChange={props.onCampaign} />
      )}
    </div>
  );

  const list = (
    <ol ref={listRef} className="pointer-events-auto flex flex-col" aria-label={t('campaign.title')}>
      {QUESTS.map((qq) => (
        <li key={qq.id}>
          <button
            className={`f-menu-item !py-1 !text-[0.95rem] ${short ? '!min-h-[2.75rem]' : '!min-h-[3.25rem]'} ${mark(qq.id) === 'locked' ? 'opacity-80' : ''}`}
            aria-current={qq.id === sel ? 'true' : undefined}
            onClick={() => choose(qq.id)}
          >
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="f-kicker !text-[0.66rem] !tracking-[0.16em]">{chapter(qq.order)}</span>
              <span>{t(`quest.${qq.id}.title`)}</span>
            </span>
            {status(qq.id)}
          </button>
        </li>
      ))}
    </ol>
  );

  const chips = (
    // two rows of five on narrow phones so every quest chip is a comfortable tap target
    <div className="pointer-events-auto mx-auto grid w-full max-w-[30rem] grid-cols-5 gap-1 sm:grid-cols-10" role="tablist" aria-label={t('campaign.title')}>
      {QUESTS.map((qq) => (
        <button
          key={qq.id}
          role="tab"
          aria-selected={qq.id === sel}
          aria-label={t(`quest.${qq.id}.title`)}
          className={`f-choice flex h-11 min-w-0 items-center justify-center [--fw:8px] ${qq.id === sel ? 'is-on' : ''}`}
          onClick={() => choose(qq.id)}
        >
          {mark(qq.id) === 'locked' ? status(qq.id) : qq.order === 0 ? <Icon name="door" size={16} /> : <span className="f-num text-[1rem]">{qq.order}</span>}
        </button>
      ))}
    </div>
  );

  const detail = (
    <article key={sel} className="f-panel anim-rise pointer-events-auto flex min-h-0 flex-col [--fw:20px]">
      <div className="scroll-y flex min-h-0 flex-1 flex-col gap-3 px-5 pt-6 pb-2 sm:px-6 sm:pt-7 [@media(max-height:520px)]:gap-2 [@media(max-height:520px)]:pt-4">
        {allDone && <p className="text-[0.92rem] text-[#e8c27a]">{t('campaign.allDone')}</p>}
        <div>
          <p className="f-kicker flex flex-wrap items-center gap-2">
            {chapter(q.order)} {status(q.id)}
            {c.difficulty && c.difficulty !== 'standard' && (
              <span className="rounded-sm border border-[rgba(255,154,74,0.45)] bg-[rgba(90,34,14,0.55)] px-1.5 py-0.5 text-[0.66rem] tracking-[0.14em] text-[#ffd4a6]">
                {t(`difficulty.${c.difficulty}`)}
              </span>
            )}
          </p>
          <h2 className={`f-title leading-tight ${sideways ? 'text-[1.25rem]' : 'text-[1.6rem] max-[400px]:text-[1.4rem]'}`}>{t(`quest.${q.id}.title`)}</h2>
        </div>
        <div className="f-sheet px-4 py-3">
          <p className="text-[0.98rem] leading-relaxed first-letter:float-left first-letter:mr-1.5 first-letter:font-display first-letter:text-[2.3rem] first-letter:leading-[0.9] first-letter:text-[#7d2c0c]">
            {t(`quest.${q.id}.brief`)}
          </p>
        </div>
        <p className="text-[0.95rem] leading-snug text-[#e3d3b4]">
          <span className="f-kicker mr-2 !text-[0.66rem] !text-[#ff9a4a]">{t('objective.label')}</span>
          {t(`quest.${q.id}.goal`)}
        </p>
        <p className="flex items-center gap-1.5 text-[0.92rem] text-[#e8c27a]">
          <Icon name="coin" size={14} /> <span className="f-num">{t('campaign.reward', { n: paidReward(q.reward, c.difficulty) })}</span>
        </p>
        {at && open && (
          <p className="flex items-center gap-1.5 text-[0.92rem] text-[#cdbb98]">
            <Icon name="boots" size={14} /> {t('campaign.where', { place: t(`place.${at}.name`) })}
          </p>
        )}
      </div>
      <div className={`flex gap-1.5 px-5 pt-1.5 pb-5 sm:px-6 ${sideways ? '' : 'flex-col'}`}>
        <button className={`f-btn f-btn-ember min-w-0 flex-1 ${sideways ? '!min-h-12' : '!min-h-[3.25rem] text-[1.02rem]'}`} disabled={!open} onClick={() => props.onStart(q.id)}>
          {!open && <Icon name="lock" size={16} />}
          {done ? t('campaign.replay') : open ? t('campaign.start') : t('campaign.locked')}
        </button>
        {at && open && !done && c.completed.length > 0 && (
          <button className={`f-btn ${sideways ? 'f-btn-icon !h-auto' : '!min-h-11'}`} onClick={() => props.onVale(at)} aria-label={t('campaign.travel')} title={t('campaign.travel')}>
            <Icon name="boots" size={16} />
            {!sideways && t('campaign.travel')}
          </button>
        )}
      </div>
    </article>
  );

  if (tall)
    return (
      <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
        <div className="f-wash-b absolute inset-x-0 bottom-0 h-[74%]" />
        <div className="relative flex items-start justify-between gap-2 px-4">
          <ScreenHeader kicker={t('menu.campaign')} title={t('campaign.title')} onBack={props.onBack} />
          {tools}
        </div>
        <div className="flex-1" />
        <div className="relative flex max-h-[74%] flex-col gap-2 px-3" style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)' }}>
          {chips}
          {detail}
          {(props.onTalents || c.blessing) && waiting}
          <div className="flex justify-center">{company}</div>
        </div>
      </div>
    );

  return (
    <div className="forge-ui pointer-events-none relative h-full w-full">
      <div className="f-wash-l absolute inset-y-0 left-0 w-[34%]" />
      <div className="f-wash-r absolute inset-y-0 right-0 w-[40%]" />
      <div
        className={`absolute top-0 bottom-0 left-0 flex flex-col pl-6 ${short ? 'w-[min(20.625rem,33%)] gap-1' : 'w-[min(20.625rem,28%)] gap-4'}`}
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 18px)' }}
      >
        <ScreenHeader kicker={t('menu.campaign')} title={t('campaign.title')} onBack={props.onBack} />
        <div className="scroll-y min-h-0 flex-1">{list}</div>
      </div>
      {!short && (
        <div className="absolute right-0 bottom-0 left-0 flex justify-center px-6" style={{ paddingBottom: 'calc(var(--safe-bottom) + 18px)' }}>
          <div className="mr-[min(440px,36%)] ml-[min(330px,28%)] flex flex-col items-center gap-3">
            {(props.onTalents || c.blessing) && waiting}
            {company}
          </div>
        </div>
      )}
      <div className={`absolute top-0 right-0 bottom-0 flex flex-col ${sideways ? 'w-[43%] gap-2 pr-3' : 'w-[min(27.5rem,36%)] gap-3 pr-5'}`} style={{ paddingBottom: `calc(var(--safe-bottom) + ${sideways ? 10 : 18}px)` }}>
        <div className="flex justify-end">{tools}</div>
        {short && (props.onTalents || c.blessing) && waiting}
        <div className="flex min-h-0 flex-1 flex-col justify-center">{detail}</div>
      </div>
    </div>
  );
}
