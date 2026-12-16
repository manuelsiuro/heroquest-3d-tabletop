import { BookText, Camera, Menu, Volume2, VolumeX } from 'lucide-react';
import { questById } from '../../content/quests';
import type { GameState } from '../../engine/types';
import { updateSettings, useSettings } from '../../game/settings';
import { t, useLang } from '../../i18n';
import type { CameraView } from '../../render/scene/world';
import { cap, tr } from '../text';
import { ref } from '../text';

export function objectiveProgress(s: GameState): string | null {
  const q = questById(s.questId);
  const o = q.objective;
  if (o.kind === 'seal') return t('objective.sealed', { n: s.props.filter((p) => p.sealed).length, total: s.props.length });
  if (o.kind === 'retrieve') {
    const h = s.heroes.find((hh) => hh.relic === o.relic);
    return h ? t('objective.crownCarried', { hero: t(`hero.${h.id}.name`) }) : null;
  }
  if (o.kind === 'rescue' && s.companion?.leader) return t('objective.ledBy', { hero: t(`hero.${s.companion.leader}.name`) });
  if (o.kind === 'slay') {
    const m = s.monsters.find((mm) => mm.id === o.target || mm.name === o.target);
    if (m && m.aware) return `${cap(tr(ref(m.name ?? `monster.${m.type}`)))} · ${t('stat.bodyShort', { n: Math.max(0, m.body), max: m.maxBody })}`;
  }
  return null;
}

export function TopBar(props: {
  state: GameState;
  onMenu(): void;
  onChronicle(): void;
  chronicleOpen: boolean;
  onView(): void;
  view: CameraView;
}) {
  useLang();
  const settings = useSettings();
  const s = props.state;
  const progress = objectiveProgress(s);
  return (
    <header
      className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start gap-2 px-2 sm:px-4"
      style={{ paddingTop: 'calc(var(--safe-top) + 8px)' }}
    >
      <div className="pointer-events-auto flex items-center gap-1">
        <button className="btn btn-icon" onClick={props.onMenu} aria-label={t('hud.menu')}>
          <Menu size={20} />
        </button>
      </div>
      <div className="panel pointer-events-auto min-w-0 flex-1 px-3 py-1.5 sm:max-w-xl sm:flex-none">
        <div className="flex items-baseline gap-2">
          <h1 className="font-display truncate text-sm text-brass-hi sm:text-base">{t(`quest.${s.questId}.title`)}</h1>
          <span className="nums ml-auto hidden shrink-0 text-[11px] text-ash min-[420px]:inline">{t('hud.round', { n: s.round })}</span>
        </div>
        <p className="truncate text-xs text-bone/85" title={t(`quest.${s.questId}.goal`)}>
          <span className="text-ember-hi">◆ </span>
          {progress ?? t(`quest.${s.questId}.goal`)}
        </p>
      </div>
      <div className="pointer-events-auto ml-auto flex items-center gap-1">
        <button className="btn btn-icon" onClick={props.onView} aria-label={`${t('hud.camera')}: ${t(`hud.cam.${props.view}`)}`} title={`${t('hud.camera')}: ${t(`hud.cam.${props.view}`)}`}>
          <Camera size={19} />
        </button>
        {/* on narrow phones mute lives in Settings, so the quest title fits */}
        <button
          className="btn btn-icon hidden min-[420px]:inline-flex"
          onClick={() => updateSettings({ muted: !settings.muted })}
          aria-label={settings.muted ? t('hud.unmute') : t('hud.mute')}
          aria-pressed={settings.muted}
        >
          {settings.muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
        </button>
        <button className="btn btn-icon" onClick={props.onChronicle} aria-label={t('hud.chronicle')} aria-pressed={props.chronicleOpen}>
          <BookText size={19} />
        </button>
      </div>
    </header>
  );
}
