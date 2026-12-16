import { useState } from 'react';
import { ArrowLeft, BookOpen, Coins, Lock, Settings as Cog, Shield, Swords, Check } from 'lucide-react';
import { QUESTS } from '../../content/quests';
import { HEROES } from '../../content/heroes';
import { Campaign, unlockedQuests } from '../../engine/campaign';
import { heroSpeed } from '../../engine/queries';
import { ITEMS } from '../../content/items';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import { HeroPortrait } from '../components/HeroPortrait';
import { SchoolIcon } from '../components/art';

export function CampaignScreen(props: {
  campaign: Campaign;
  onStart(id: string): void;
  onArmory(): void;
  onBack(): void;
  onHelp(): void;
  onSettings(): void;
}) {
  useLang();
  const c = props.campaign;
  const unlocked = unlockedQuests(c);
  const firstOpen = QUESTS.find((q) => !c.completed.includes(q.id))?.id ?? QUESTS[QUESTS.length - 1].id;
  const [sel, setSel] = useState(firstOpen);
  const q = QUESTS.find((qq) => qq.id === sel)!;
  const open = unlocked.includes(sel);
  const done = c.completed.includes(sel);
  const allDone = QUESTS.every((qq) => c.completed.includes(qq.id));

  return (
    <div className="scroll-y h-full w-full bg-[radial-gradient(ellipse_at_30%_0%,#2b1a0f_0%,#0b0a09_65%)]">
      <div
        className="mx-auto grid max-w-6xl gap-5 px-4 sm:px-8 lg:grid-cols-[minmax(0,1fr)_340px]"
        style={{ paddingTop: 'calc(var(--safe-top) + 18px)', paddingBottom: 'calc(var(--safe-bottom) + 24px)' }}
      >
        <header className="flex items-center gap-2 lg:col-span-2">
          <button className="btn btn-ghost btn-icon" onClick={props.onBack} aria-label={t('menu.back')}>
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-display flex-1 text-3xl text-brass-hi">{t('campaign.title')}</h1>
          <button className="btn btn-ghost btn-icon" onClick={props.onHelp} aria-label={t('menu.help')}>
            <BookOpen size={20} />
          </button>
          <button className="btn btn-ghost btn-icon" onClick={props.onSettings} aria-label={t('menu.settings')}>
            <Cog size={20} />
          </button>
        </header>

        <section className="flex flex-col gap-4">
          {allDone && <p className="panel px-4 py-3 text-sm text-brass-hi">{t('campaign.allDone')}</p>}
          {/* the descent: quests as a winding path */}
          <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" aria-label={t('campaign.title')}>
            {QUESTS.map((qq, i) => {
              const isOpen = unlocked.includes(qq.id);
              const isDone = c.completed.includes(qq.id);
              const active = qq.id === sel;
              return (
                <li key={qq.id}>
                  <button
                    className={`panel relative flex h-full w-full flex-col items-start gap-1 p-3 text-left transition ${active ? 'ring-2 ring-ember-hi' : ''} ${isOpen ? '' : 'opacity-55'}`}
                    onClick={() => {
                      audio.play('page');
                      setSel(qq.id);
                    }}
                    aria-pressed={active}
                  >
                    <span className="text-[11px] tracking-widest text-brass uppercase">{(i === 0 ? t('campaign.prologue') : t('campaign.chapter', { n: i }))}</span>
                    <span className="font-display text-base leading-tight">{t(`quest.${qq.id}.title`)}</span>
                    <span className="mt-auto flex items-center gap-1 pt-1 text-[11px] text-ash">
                      {isDone ? (
                        <>
                          <Check size={13} className="text-moss" aria-hidden="true" /> {t('campaign.done')}
                        </>
                      ) : isOpen ? (
                        <>
                          <Swords size={13} className="text-ember-hi" aria-hidden="true" /> {t('campaign.next')}
                        </>
                      ) : (
                        <>
                          <Lock size={13} aria-hidden="true" /> {t('campaign.locked')}
                        </>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <article className="panel panel-inlay anim-fade flex flex-col gap-3 p-5" key={sel}>
            <p className="text-xs tracking-widest text-brass uppercase">{(q.order === 0 ? t('campaign.prologue') : t('campaign.chapter', { n: q.order }))}</p>
            <h2 className="font-display text-2xl text-brass-hi">{t(`quest.${q.id}.title`)}</h2>
            <p className="leading-relaxed text-bone/90">{t(`quest.${q.id}.brief`)}</p>
            <p className="flex items-start gap-2 rounded-lg border border-[var(--line)] bg-black/25 px-3 py-2 text-sm">
              <span className="font-semibold text-ember-hi">{t('objective.label')}</span>
              <span>{t(`quest.${q.id}.goal`)}</span>
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <span className="chip">
                <Coins size={14} className="text-brass" aria-hidden="true" /> {t('campaign.reward', { n: q.reward })}
              </span>
              <span className="flex-1" />
              <button className="btn btn-primary font-display h-12 px-7 text-lg" disabled={!open} onClick={() => props.onStart(q.id)}>
                {done ? t('campaign.replay') : t('campaign.start')}
              </button>
            </div>
          </article>
        </section>

        <aside className="panel panel-inlay flex flex-col gap-3 self-start p-4">
          <h2 className="font-display text-lg text-brass-hi">{t('campaign.party')}</h2>
          <ul className="flex flex-col gap-2">
            {c.party.map((p) => (
              <li key={p.cls} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-black/20 p-2">
                <HeroPortrait cls={p.cls} size={48} />
                <div className="min-w-0 flex-1">
                  <p className="font-display leading-tight">{t(`hero.${p.cls}.name`)}</p>
                  <p className="truncate text-[11px] text-ash">
                    {[p.equipment.weapon && t(`item.${p.equipment.weapon}.name`), p.equipment.body && t(`item.${p.equipment.body}.name`)]
                      .filter(Boolean)
                      .join(' · ') || t(`hero.${p.cls}.class`)}
                  </p>
                  <p className="mt-0.5 flex items-center gap-2 text-[11px] text-ash">
                    <span className="nums" aria-label={t('stat.defence')}>
                      <Shield size={11} className="mr-0.5 inline" aria-hidden="true" />
                      {HEROES[p.cls].def + (p.equipment.helm ? 1 : 0) + (p.equipment.shield ? 1 : 0) + (p.equipment.body ? ITEMS[p.equipment.body].def! : 0)}
                    </span>
                    <span className="nums" aria-label={t('stat.speed')}>⇢ {heroSpeed(p)}+</span>
                    {p.schools.map((s) => (
                      <SchoolIcon key={s} school={s} size={12} />
                    ))}
                  </p>
                </div>
                <span className="nums chip text-brass-hi">
                  <Coins size={12} aria-hidden="true" /> {p.gold}
                </span>
              </li>
            ))}
          </ul>
          <button className="btn h-12" onClick={props.onArmory}>
            {t('campaign.armory')}
          </button>
        </aside>
      </div>
    </div>
  );
}
