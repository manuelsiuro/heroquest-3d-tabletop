import { useMemo, useState } from 'react';
import { listCustomScenarios } from '../../content/customScenarios';
import type { ScenarioPack } from '../../../editor/core/types';
import { audio } from '../../game/audio';
import { getLang, t, useLang } from '../../i18n';
import { Icon } from '../forge/icons';
import { ScreenHeader } from '../forge/screen';
import { useMenuStage } from '../stage/menuStage';

/** Standalone scenario browser: play Level Editor library maps without touching the campaign save. */
export function CustomScenariosScreen(props: { onPlay(pack: ScenarioPack): void; onBack(): void }) {
  useLang();
  const lang = getLang();
  useMenuStage('gate');
  const packs = useMemo(() => listCustomScenarios(), []);
  const [selectedId, setSelectedId] = useState<string>(() => packs[0]?.id ?? '');
  const sel = packs.find((p) => p.id === selectedId) ?? packs[0] ?? null;

  const pick = (id: string) => {
    setSelectedId(id);
    audio.play('page');
  };

  return (
    <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(8,6,5,0.45)_15%,rgba(8,6,5,0.88)_85%)]" />
      <div className="relative px-4 sm:px-6">
        <ScreenHeader kicker={t('menu.customScenarios')} title={t('custom.title')} onBack={props.onBack} />
      </div>
      <div
        className="relative flex min-h-0 flex-1 flex-col gap-3 px-4 pt-2 sm:flex-row sm:gap-5 sm:px-6"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 16px)' }}
      >
        <nav className="scroll-y f-panel pointer-events-auto flex max-h-[38%] flex-col gap-1 p-5 sm:max-h-full sm:w-[320px] sm:shrink-0 [--fw:18px]" aria-label={t('custom.title')}>
          {packs.length === 0 && <p className="p-3 text-[0.9rem] text-[#cdbb98] italic">{t('custom.empty')}</p>}
          {packs.map((p) => {
            const ch = p.chapters[0];
            const title = (lang === 'fr' ? p.title.fr : p.title.en) || p.title.en;
            const on = sel?.id === p.id;
            return (
              <button
                key={p.id}
                className={`f-choice flex flex-col items-start gap-0.5 px-3 py-2 text-left ${on ? 'is-on' : ''}`}
                aria-current={on ? 'true' : undefined}
                onClick={() => pick(p.id)}
              >
                <span className="font-display text-[0.9rem] font-bold text-[#f0dcb4]">{title}</span>
                {ch && (
                  <span className="flex flex-wrap gap-x-2 text-[0.75rem] text-[#b8a585]">
                    <span>{ch.quest.biome}</span>
                    <span>· {ch.quest.objective.kind}</span>
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {sel && sel.chapters[0] && (
          <article key={sel.id} className="f-panel anim-rise pointer-events-auto flex min-h-0 flex-1 flex-col [--fw:20px]">
            <div className="scroll-y flex min-h-0 flex-1 flex-col gap-3 px-6 pt-7 pb-3">
              <p className="f-kicker">{sel.author || 'Custom'} · {sel.chapters[0].quest.biome}</p>
              <h2 className="f-title text-[1.7rem] leading-tight">
                {(lang === 'fr' ? sel.title.fr : sel.title.en) || sel.title.en}
              </h2>
              <div className="f-sheet px-4 py-3">
                <p className="text-[0.98rem] leading-relaxed">
                  {(lang === 'fr' ? sel.chapters[0].i18n.brief.fr : sel.chapters[0].i18n.brief.en) || sel.description.en}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-[0.84rem] text-[#e8cf9f]">
                <span className="rounded-sm border border-[#c9a66b]/35 bg-[#1a1410]/85 px-2.5 py-1">
                  {t('custom.objective', { obj: sel.chapters[0].quest.objective.kind })}
                </span>
                <span className="f-num rounded-sm border border-[#c9a66b]/35 bg-[#1a1410]/85 px-2.5 py-1">
                  {t('custom.size', {
                    w: Math.max(...sel.chapters[0].quest.map.map((r) => r.length)),
                    h: sel.chapters[0].quest.map.length,
                  })}
                </span>
                <span className="rounded-sm border border-[#c9a66b]/35 bg-[#1a1410]/85 px-2.5 py-1">
                  {t('custom.foes', { n: sel.chapters[0].quest.monsters.length })}
                </span>
              </div>
              <p className="text-[0.86rem] text-[#cdbb98] italic">{t('custom.intro')}</p>
            </div>
            <div className="px-6 pt-1 pb-7">
              <button
                className="f-btn f-btn-ember w-full !min-h-[52px] text-[1.02rem]"
                onClick={() => {
                  audio.play('select');
                  props.onPlay(sel);
                }}
              >
                <Icon name="swords" size={18} />
                {t('custom.play')}
              </button>
            </div>
          </article>
        )}
      </div>
    </div>
  );
}
