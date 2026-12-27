// Before a scenario's campaign: which company goes, and how hard it is to be.
import { useState } from 'react';
import type { ScenarioPack } from '../../scenario/pack';
import companies from '../../content/companies.json';
import { companyLevel, type Campaign } from '../../engine/campaign';
import { newRun, pastOf, type ScenarioRun } from '../../scenario/run';
import type { Difficulty, PartyHero } from '../../engine/types';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import { Choice, ChoiceGroup, DifficultyChoices } from '../components/Choice';
import { Modal } from '../components/Modal';
import { said } from './words';

/** What companies held in played campaigns, by the quests they had won (scripts/campaignRun.ts writes them). */
const COMPANIES = companies as unknown as PartyHero[][];

/** `mine`: the player's campaign, whose company may be copied. */
export function SetOut({ pack, mine, onGo, onClose }: { pack: ScenarioPack; mine: Campaign | null; onGo(run: ScenarioRun): void; onClose(): void }) {
  useLang();
  const [own, setOwn] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>(mine?.difficulty ?? 'standard');
  const past = pastOf(pack);
  const go = () => {
    audio.play('select');
    onGo(newRun(pack, own && mine ? { party: mine.party, past: companyLevel(mine) } : { party: COMPANIES[past], past }, difficulty, Date.now()));
  };
  return (
    <Modal
      title={t('scenario.setOut')}
      kicker={said(pack.title)}
      onClose={onClose}
      footer={
        <button className="f-btn f-btn-ember min-h-13 w-full sm:w-auto sm:px-10" onClick={go} data-autofocus>
          {t('scenario.go')}
        </button>
      }
    >
      {mine && (
        <ChoiceGroup label={t('scenario.who')}>
          <Choice on={!own} title={t('scenario.who.pack')} text={past ? t('scenario.who.packPast', { n: past }) : t('scenario.who.packNew')} onPick={() => setOwn(false)} />
          <Choice on={own} title={t('scenario.who.mine')} text={t('scenario.who.mineText')} onPick={() => setOwn(true)} />
        </ChoiceGroup>
      )}
      <DifficultyChoices value={difficulty} onPick={setDifficulty} />
    </Modal>
  );
}
