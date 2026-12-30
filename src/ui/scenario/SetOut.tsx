// Before a scenario's campaign: which company goes, and how hard it is to be.
import { useState } from 'react';
import type { LocaleText } from '../../scenario/pack';
import type { Campaign } from '../../engine/campaign';
import type { Difficulty } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Choice, ChoiceGroup, DifficultyChoices } from '../components/Choice';
import { Modal } from '../components/Modal';
import { said } from './words';

/** `past`: the victories the scenario's own company comes with; `mine`: the player's campaign, whose company may be copied (`own`). */
export function SetOut({ title, past, mine, onGo, onClose }: { title: LocaleText; past: number; mine: Campaign | null; onGo(own: boolean, difficulty: Difficulty): void; onClose(): void }) {
  useLang();
  const [own, setOwn] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>(mine?.difficulty ?? 'standard');
  const go = () => {
    audio.play('select');
    onGo(own, difficulty);
  };
  return (
    <Modal
      title={t('scenario.setOut')}
      kicker={said(title)}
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
