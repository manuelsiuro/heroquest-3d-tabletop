import { t, useLang } from '../../i18n';
import { useVoice } from '../../game/voice';
import { chapterName, questT, questText } from '../text';
import { questById } from '../../content/quests';
import { relicIn } from '../../content/finds/legends';
import { runeInChest } from '../../content/finds/placing';
import { isDelve } from '../../content/delve/spec';
import { isChapter, regionOfQuest } from '../../content/world/regions';
import { isWorld } from '../../content/world/ids';
import { deedsFelt } from '../../engine/echoes';
import { isRune } from '../../engine/finds/carry';
import { findText } from '../findText';
import { Icon } from '../forge/icons';
import { FindArt } from '../forge/itemArt';
import { Modal } from '../components/Modal';
import { OPEN_AIR, type Biome, type GameState } from '../../engine/types';
import { landName } from '../lands';
import { TraderPortrait } from '../market/Trader';
import { SidequestList } from './Sidequests';

export function QuestIntro({ questId, state, onBegin }: { questId: string; state: GameState; onBegin(): void }) {
  useLang();
  useVoice(questText(questId, 'brief').k);
  const q = questById(questId);
  const delve = isDelve(questId);
  // open ground is no vault, and another land's cellars and hulls are not Varnhold's
  const vaults = !isWorld(questId) && (regionOfQuest(questId)?.id ?? 'vale') === 'vale' && !(OPEN_AIR as readonly Biome[]).includes(q.biome);
  // a delve floor's rune, unless the company knew it and something else took its place
  const inChest = runeInChest({ rune: q.rune, chests: state.chests }) ? q.rune! : null;
  const prize = inChest ?? state.prize;
  // the quest's own relic, unless the company has it
  const own = relicIn(questId);
  const relic = own && state.chests.some((c) => c.finds?.includes(own)) ? own : null;
  const deeds = deedsFelt(state).length;
  return (
    <Modal
      title={questT(questId, 'title')}
      kicker={delve ? t('delve.kicker') : isWorld(questId) ? (q.biome === 'streets' ? t('vale.region.varnhold') : landName(regionOfQuest(questId)?.id ?? 'vale')) : !isChapter(q) ? t('menu.customScenarios') : chapterName(questId)}
      footer={
        <button className="f-btn f-btn-ember min-h-14 w-full px-6 text-[1.05rem] sm:w-auto sm:px-10" onClick={onBegin} data-autofocus>
          {t(q.peaceful ? 'vale.enter' : vaults ? 'menu.pressStart' : 'vale.begin')}
        </button>
      }
    >
      <div className="f-sheet px-5 py-4">
        <p className="text-[1.05rem] leading-relaxed first-letter:float-left first-letter:mr-1.5 first-letter:font-[family-name:var(--font-display)] first-letter:text-[2.6rem] first-letter:leading-[0.9] first-letter:font-black first-letter:text-[#7a2a0c]">
          {questT(questId, 'brief')}
        </p>
        <div className="my-3 h-px bg-[linear-gradient(90deg,transparent,rgba(74,44,18,0.5),transparent)]" />
        <p className="flex items-start gap-2 text-[0.95rem]">
          <span className="mt-1 inline-block h-2 w-2 shrink-0 rotate-45 bg-[#8a2a0c]" aria-hidden="true" />
          <span>
            <span className="font-[family-name:var(--font-display)] text-[0.8rem] font-bold tracking-[0.12em] text-[#7a2a0c] uppercase">{t('objective.label')} · </span>
            {questT(questId, 'goal')}
          </span>
        </p>
        {state.habitats.length > 0 && (
          <p className="mt-2 text-[0.95rem]">
            <span className="font-[family-name:var(--font-display)] text-[0.8rem] font-bold tracking-[0.12em] text-[#7a2a0c] uppercase">{t('delve.signs')} · </span>
            {state.habitats.map((h) => t(`habitat.${h}`)).join(' · ')}
          </p>
        )}
        {prize && (
          <div className="mt-3 flex items-start gap-2.5">
            <FindArt id={prize} size={44} />
            <p className="min-w-0 flex-1 text-[0.95rem]">
              <span className="font-[family-name:var(--font-display)] text-[0.8rem] font-bold tracking-[0.12em] text-[#7a2a0c] uppercase">{t(isRune(prize) ? 'find.slot.rune' : 'result.prize')} · </span>
              {t(`item.${prize}.name`)}, {t(inChest ? 'intro.prize.chest' : 'intro.prize.goal')}. {findText(prize)}
            </p>
          </div>
        )}
        {relic && (
          <div className="mt-3 flex items-start gap-2.5">
            <FindArt id={relic} size={44} />
            <p className="min-w-0 flex-1 text-[0.95rem]">
              <span className="font-[family-name:var(--font-display)] text-[0.8rem] font-bold tracking-[0.12em] text-[#7a2a0c] uppercase">{t('relic.kicker')} · </span>
              {t(`item.${relic}.name`)}, {t('intro.relic')}. {t(`legend.${relic}`)}
            </p>
          </div>
        )}
        {state.traders.length > 0 && (
          <div className="mt-3 flex items-center gap-2.5">
            <TraderPortrait id={state.traders[0].trader} size={44} />
            <p className="min-w-0 flex-1 text-[0.95rem]">
              <span className="font-[family-name:var(--font-display)] text-[0.8rem] font-bold tracking-[0.12em] text-[#7a2a0c] uppercase">{t('intro.trader')} · </span>
              {t('intro.trader.desc', { n: state.traders.length, who: state.traders.map((x) => `${t(`trader.${x.trader}.name`)} (${t(`trader.${x.trader}.title`).toLowerCase()})`).join(', ') })}
            </p>
          </div>
        )}
        {deeds > 0 && (
          <p className="mt-3 flex items-start gap-2 text-[0.95rem]">
            <Icon name="hand" size={18} className="mt-0.5 shrink-0 text-[#7a2a0c]" />
            <span>
              <span className="font-[family-name:var(--font-display)] text-[0.8rem] font-bold tracking-[0.12em] text-[#7a2a0c] uppercase">{t('hud.echo')} · </span>
              {t('intro.echo', { n: deeds })}
            </span>
          </p>
        )}
        {/* a floor's side quests: a chapter's is a puzzle, and says itself where it starts */}
        {delve && state.sidequests?.length ? (
          <div className="mt-3">
            <p className="mb-1 text-[0.9rem] italic">{t('side.intro')}</p>
            <SidequestList state={state} />
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
