import { useEffect } from 'react';
import { Coins, Skull, Swords, Hourglass } from 'lucide-react';
import { QUESTS } from '../../content/quests';
import type { Campaign } from '../../engine/campaign';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import { HeroPortrait } from '../components/HeroPortrait';
import type { QuestEnd } from './Game';

export function Results({ end, campaign, onCamp, onRetry }: { end: QuestEnd; campaign: Campaign; onCamp(): void; onRetry(): void }) {
  useLang();
  const q = QUESTS.find((qq) => qq.id === end.state.questId)!;
  const finale = end.won && q.order === QUESTS.length - 1;
  useEffect(() => {
    audio.setIntensity(0);
  }, []);
  const stats = [
    { icon: Hourglass, label: t('result.rounds'), value: end.stats.rounds },
    { icon: Coins, label: t('result.gold'), value: end.stats.gold },
    { icon: Swords, label: t('result.slain'), value: end.stats.slain },
    { icon: Skull, label: t('result.fallen'), value: end.stats.fallen },
  ];
  return (
    <div
      className={`flex h-full w-full items-center justify-center p-4 ${end.won ? 'bg-[radial-gradient(ellipse_at_50%_30%,#4a2a10_0%,#0b0a09_65%)]' : 'bg-[radial-gradient(ellipse_at_50%_30%,#2a0f0c_0%,#0b0a09_65%)]'}`}
    >
      <section className="panel panel-inlay anim-rise flex w-full max-w-xl flex-col items-center gap-4 p-6 text-center" aria-live="polite">
        <p className="text-xs tracking-[0.35em] text-brass uppercase">{t(`quest.${q.id}.title`)}</p>
        <h1 className={`font-display text-5xl font-black ${end.won ? 'title-glow' : 'text-[#ff9c86]'}`}>{end.won ? t('result.won') : t('result.lost')}</h1>
        <p className="max-w-md text-bone/90">{finale ? t('result.finale') : end.won ? t('result.wonText', { n: q.reward }) : t('result.lostText')}</p>
        <dl className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
          {stats.map(({ icon: Icon, label, value }) => (
            <div key={label} className="rounded-xl border border-[var(--line)] bg-black/25 p-2">
              <dt className="flex items-center justify-center gap-1 text-[11px] text-ash">
                <Icon size={12} aria-hidden="true" /> {label}
              </dt>
              <dd className="nums text-2xl text-bone">{value}</dd>
            </div>
          ))}
        </dl>
        <ul className="flex gap-2">
          {campaign.party.map((p) => {
            const h = end.state.heroes.find((hh) => hh.id === p.cls)!;
            return (
              <li key={p.cls} className="flex flex-col items-center gap-1">
                <HeroPortrait cls={p.cls} size={52} dim={!h.alive} />
                <span className="nums text-xs text-brass-hi">{p.gold}</span>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap justify-center gap-2">
          {!end.won && (
            <button className="btn h-12 px-6" onClick={onRetry}>
              {t('result.retry')}
            </button>
          )}
          <button className="btn btn-primary font-display h-12 px-8 text-lg" onClick={onCamp} data-autofocus>
            {t('result.toCampaign')}
          </button>
        </div>
      </section>
    </div>
  );
}
