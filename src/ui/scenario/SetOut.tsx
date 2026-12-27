// Before a scenario's campaign: which company goes, and how hard it is to be.
import { useState, type ReactNode } from 'react';
import type { ScenarioPack } from '../../scenario/pack';
import companies from '../../content/companies.json';
import { companyLevel, type Campaign } from '../../engine/campaign';
import { newRun, pastOf, type ScenarioRun } from '../../scenario/run';
import { DIFFICULTIES, type Difficulty, type PartyHero } from '../../engine/types';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import { Modal } from '../components/Modal';
import { said } from './words';

/** What companies held in played campaigns, by the quests they had won (scripts/campaignRun.ts writes them). */
const COMPANIES = companies as unknown as PartyHero[][];

function Choice({ on, title, text, onPick }: { on: boolean; title: string; text: string; onPick(): void }) {
  return (
    <button
      role="radio"
      aria-checked={on}
      className={`f-choice flex min-h-12 flex-col items-start gap-0.5 px-3 py-2 text-left ${on ? 'is-on' : ''}`}
      onClick={() => {
        audio.play('click');
        onPick();
      }}
    >
      <span className="font-display text-[0.9rem] font-bold text-[#f0dcb4]">{title}</span>
      <span className="text-[0.8rem] leading-snug text-[#cdbb98]">{text}</span>
    </button>
  );
}

const Group = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="radiogroup" aria-label={label} className="mb-4 flex flex-col gap-1.5">
    <h3 className="f-kicker">{label}</h3>
    {children}
  </div>
);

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
        <Group label={t('scenario.who')}>
          <Choice on={!own} title={t('scenario.who.pack')} text={past ? t('scenario.who.packPast', { n: past }) : t('scenario.who.packNew')} onPick={() => setOwn(false)} />
          <Choice on={own} title={t('scenario.who.mine')} text={t('scenario.who.mineText')} onPick={() => setOwn(true)} />
        </Group>
      )}
      <Group label={t('difficulty.label')}>
        {DIFFICULTIES.map((d) => (
          <Choice key={d} on={difficulty === d} title={t(`difficulty.${d}`)} text={t(`difficulty.${d}.desc`)} onPick={() => setDifficulty(d)} />
        ))}
      </Group>
    </Modal>
  );
}
