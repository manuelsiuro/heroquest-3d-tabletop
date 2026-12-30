import { useState } from 'react';
import type { ScenarioPack } from '../../scenario/pack';
import { deleteLibraryPack } from '../../scenario/library';
import { isPackId, listScenarios, type ListedScenario } from '../../scenario/customScenarios';
import type { Campaign } from '../../engine/campaign';
import { runOfCampaign, runOfPack } from '../../scenario/companies';
import { chapterOf, isCampaign, packPrint, pastOf, type ScenarioRun } from '../../scenario/run';
import { audio } from '../../game/audio';
import { forgetRun, listRuns } from '../../game/saves';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Confirm } from '../components/Modal';
import { Icon } from '../forge/icons';
import { ScreenHeader } from '../forge/screen';
import { ImportPack } from '../scenario/ImportPack';
import { SetOut } from '../scenario/SetOut';
import { said } from '../scenario/words';
import { useMenuStage } from '../stage/menuStage';

/** A run whose pack is gone from the library. */
type Lost = { run: ScenarioRun };
type Row = (ListedScenario & { run?: ScenarioRun }) | Lost;
const idOf = (r: Row) => ('pack' in r ? r.pack.id : r.run.pack);

function readRows(): Row[] {
  const runs = new Map(listRuns().map((r) => [r.pack, r]));
  const packs = listScenarios().map((x) => ({ ...x, run: runs.get(x.pack.id) }));
  const lost = [...runs.values()].filter((run) => !packs.some((x) => x.pack.id === run.pack));
  // the player's own first: those begun or imported
  const known = (x: (typeof packs)[number]) => x.own || x.run !== undefined;
  return [...packs.filter(known), ...lost.map((run) => ({ run })), ...packs.filter((x) => !known(x))];
}

/** A line under a scenario's title in the list. */
function rowNote(r: Row): string {
  if (!('pack' in r)) return t('scenario.lost');
  if (!isCampaign(r.pack)) return said(r.pack.chapters[0].i18n.goal);
  if (!r.run) return t('scenario.chapters', { n: r.pack.chapters.length });
  return r.run.over ? t('scenario.done') : t('scenario.progress', { n: r.run.tales.length });
}

const Notice = ({ children }: { children: string }) => <p className="text-[0.88rem] leading-snug text-[#ffb05a]">{children}</p>;
const Chip = ({ children }: { children: string }) => <span className="rounded-sm border border-[#c9a66b]/35 bg-[#1a1410]/85 px-2.5 py-1">{children}</span>;

/** The scenarios of the editor and those imported: each played apart from the campaign, whose company, book and deeds stay as they are. */
export function CustomScenariosScreen(props: {
  /** The player's own campaign: its company plays a scenario of one chapter, and may be copied for a longer one. */
  mine: Campaign | null;
  /** The one to look at first. */
  selected?: string;
  /** A campaign sets out. */
  onBegin(pack: ScenarioPack, run: ScenarioRun): void;
  /** A scenario of one chapter begins. */
  onPlay(pack: ScenarioPack): void;
  onContinue(pack: ScenarioPack): void;
  onBack(): void;
}) {
  useLang();
  useMenuStage('gate');
  const [rows, setRows] = useState(readRows);
  const [selectedId, setSelectedId] = useState(props.selected ?? '');
  const [ask, setAsk] = useState<null | 'setOut' | 'again' | 'remove' | 'forget'>(null);
  const sel = rows.find((r) => idOf(r) === selectedId) ?? rows[0];

  const pick = (id: string) => {
    setSelectedId(id);
    audio.play('page');
  };
  const begin = (pack: ScenarioPack) => {
    audio.play('select');
    if (isCampaign(pack)) setAsk('setOut');
    else props.onPlay(pack);
  };

  const detail = (r: ListedScenario & { run?: ScenarioRun }) => {
    const { pack, run, faults } = r;
    const first = pack.chapters[0];
    const several = isCampaign(pack);
    const begun = run !== undefined && !run.over;
    const next = begun ? pack.chapters[chapterOf(pack, run)] : undefined;
    return (
      <>
        <div className="scroll-y flex min-h-0 flex-1 flex-col gap-3 px-6 pt-7 pb-3">
          {pack.author && <p className="f-kicker">{pack.author}</p>}
          <h2 className="f-title text-[1.7rem] leading-tight break-words">{said(pack.title)}</h2>
          <div className="f-sheet px-4 py-3">
            <p className="text-[0.98rem] leading-relaxed whitespace-pre-line">{(several && said(pack.description)) || said(first.i18n.brief) || said(pack.description)}</p>
          </div>
          <div className="flex flex-wrap gap-2 text-[0.84rem] text-[#e8cf9f]">
            {several && <Chip>{t('scenario.chapters', { n: pack.chapters.length })}</Chip>}
            {!several && <Chip>{t('custom.size', { w: Math.max(...first.quest.map.map((row) => row.length)), h: first.quest.map.length })}</Chip>}
            <Chip>{t('custom.foes', { n: pack.chapters.reduce((n, c) => n + c.quest.monsters.length, 0) })}</Chip>
          </div>
          {several && run && (
            <ol className="flex flex-col gap-1" aria-label={t('scenario.summary')}>
              {pack.chapters
                .filter((c) => run.tales.some((x) => x.quest === c.quest.id) || c === next)
                .map((c) => (
                  <li key={c.quest.id} className="flex items-center gap-2 text-[0.92rem] text-[#e3d3b4]">
                    <Icon name={c === next ? 'flame' : 'check'} size={15} className={c === next ? 'text-[#ff9a4a]' : 'text-[#d9a35a]'} label={t(c === next ? 'scenario.nextChapter' : 'campaign.done')} />
                    {said(c.i18n.title)}
                  </li>
                ))}
            </ol>
          )}
          {run && run.print !== packPrint(pack) && <Notice>{t('scenario.changed')}</Notice>}
          {faults.map((f) => (
            <Notice key={f.chapter}>{t(`scenario.fault.${f.why}`, { n: f.chapter + 1, title: said(pack.chapters[f.chapter].i18n.title) })}</Notice>
          ))}
          <p className="text-[0.86rem] text-[#cdbb98] italic">{t(several ? 'scenario.intro' : 'custom.intro')}</p>
        </div>
        <div className="flex flex-wrap gap-2 px-6 pt-1 pb-7">
          {r.own && (
            <button className="f-btn f-btn-icon !min-h-[3.25rem]" onClick={() => setAsk('remove')} aria-label={t('scenario.remove')} title={t('scenario.remove')}>
              <Icon name="close" size={18} />
            </button>
          )}
          {run && (
            <button className="f-btn !min-h-[3.25rem] max-sm:flex-1" disabled={faults.length > 0} onClick={() => (run.over ? begin(pack) : setAsk('again'))}>
              {t('scenario.again')}
            </button>
          )}
          <button
            className="f-btn f-btn-ember min-w-0 flex-1 !min-h-[3.25rem] text-[1.02rem] max-sm:basis-full"
            disabled={faults.length > 0}
            onClick={() => {
              if (!run) return begin(pack);
              audio.play('select');
              props.onContinue(pack);
            }}
          >
            <Icon name={run ? 'forward' : 'swords'} size={18} />
            {t(run?.over ? 'scenario.end' : run ? 'menu.continue' : several ? 'scenario.play' : 'custom.play')}
          </button>
        </div>
      </>
    );
  };

  const lost = ({ run }: Lost) => (
    <div className="flex flex-1 flex-col gap-3 px-6 py-7">
      <h2 className="f-title text-[1.7rem] leading-tight break-words">{said(run.title)}</h2>
      <p className="text-[0.95rem] leading-relaxed text-[#e3d3b4]">{t('scenario.lostText')}</p>
      <button className="f-btn f-btn-danger self-start" onClick={() => setAsk('forget')}>
        {t('scenario.forget')}
      </button>
    </div>
  );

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
        <nav className="f-panel pointer-events-auto flex max-h-[38%] flex-col p-4 sm:max-h-full sm:w-[20rem] sm:shrink-0 [--fw:18px]" aria-label={t('custom.title')}>
          <div className="scroll-y flex min-h-0 flex-1 flex-col gap-1 p-1">
            {rows.length === 0 && <p className="p-3 text-[0.9rem] text-[#cdbb98] italic">{t('custom.empty')}</p>}
            {rows.map((r) => {
              const on = r === sel;
              return (
                <button
                  key={idOf(r)}
                  className={`f-choice flex shrink-0 flex-col items-start gap-0.5 px-3 py-2 text-left ${on ? 'is-on' : ''}`}
                  aria-current={on ? 'true' : undefined}
                  onClick={() => pick(idOf(r))}
                >
                  <span className="max-w-full font-display text-[0.9rem] font-bold break-words text-[#f0dcb4]">{said('pack' in r ? r.pack.title : r.run.title)}</span>
                  <span className="max-w-full text-[0.75rem] break-words text-[#b8a585]">{rowNote(r)}</span>
                </button>
              );
            })}
          </div>
          <ImportPack
            has={isPackId}
            onKept={(id) => {
              setRows(readRows());
              setSelectedId(id);
            }}
          />
        </nav>
        {sel && (
          <article key={idOf(sel)} className="f-panel anim-rise pointer-events-auto flex min-h-0 flex-1 flex-col [--fw:20px]">
            {'pack' in sel ? detail(sel) : lost(sel)}
          </article>
        )}
      </div>
      {sel && ask === 'setOut' && 'pack' in sel && (
        <SetOut
          title={sel.pack.title}
          past={pastOf(sel.pack)}
          mine={props.mine}
          onGo={(own, difficulty) => props.onBegin(sel.pack, own ? runOfCampaign(sel.pack, props.mine, difficulty, Date.now()) : runOfPack(sel.pack, difficulty, Date.now()))}
          onClose={() => setAsk(null)}
        />
      )}
      {sel && ask === 'again' && 'pack' in sel && (
        <Confirm title={t('scenario.again')} text={t('scenario.againText')} yes={t('scenario.again')} onNo={() => setAsk(null)} onYes={() => { setAsk(null); begin(sel.pack); }} />
      )}
      {sel && (ask === 'remove' || ask === 'forget') && (
        <Confirm
          title={t(`scenario.${ask}`)}
          text={t(`scenario.${ask}Text`)}
          yes={t(`scenario.${ask}`)}
          onNo={() => setAsk(null)}
          onYes={() => {
            if (ask === 'remove') deleteLibraryPack(idOf(sel));
            forgetRun(idOf(sel));
            setAsk(null);
            setRows(readRows());
          }}
        />
      )}
    </div>
  );
}
