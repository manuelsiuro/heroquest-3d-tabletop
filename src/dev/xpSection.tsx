// The developer drawer's experience section (a Deep Vaults floor): the selected hero's level,
// experience and gains, cheats to give experience or set a level, the level-up choice, and the
// tables the system runs on (thresholds, what each foe is worth).
import { useState } from 'react';
import { MAX_LEVEL, XP, XP_FOR_LEVEL, monsterXp } from '../content/growth';
import { MONSTERS } from '../content/monsters';
import * as dev from '../engine/devOps';
import { pendingPicks, xpProgress } from '../engine/growth';
import { MONSTER_TYPES, type HeroState } from '../engine/types';
import { gainName } from '../ui/contentText';
import { devBridge } from './bridge';
import { Btn, Row, Section, selectCls } from './controls';
import type { QuestDrawer } from './sections';

export function XpSection({ d, h }: { d: QuestDrawer; h: HeroState }) {
  const { busy, cheat, sel } = d;
  const [level, setLevel] = useState('3');
  const g = h.growth;
  const open = async () => {
    // nothing waits: a level first, so there is a choice to show
    if (!pendingPicks(h)) await cheat(dev.setLevel(sel, Math.min(MAX_LEVEL, g!.level + 1)));
    devBridge.game?.openLevelUp?.(sel);
  };
  return (
    <Section title="Experience (Deep Vaults)" open={Boolean(g)}>
      {g ? (
        <>
          <p className="text-[0.78rem]">
            Level <b>{g.level}</b> · {g.xp} XP{xpProgress(g).toNext ? ` · ${xpProgress(g).toNext} to the next` : ' · top level'} · run {g.run}
            {pendingPicks(h) > 0 && <b className="text-[#ffcf7a]"> · {pendingPicks(h)} choice(s) waiting</b>}
          </p>
          <p className="text-[0.74rem] text-[#8f8068]">Gains: {g.picks.length ? g.picks.map(gainName).join(', ') : 'none yet'}</p>
          <Row label="Give XP">
            {[10, 50].map((n) => (
              <Btn key={n} disabled={busy} onClick={() => void cheat(dev.giveXp(sel, n))}>
                +{n}
              </Btn>
            ))}
            <Btn disabled={busy || !xpProgress(g).toNext} onClick={() => void cheat(dev.giveXp(sel, xpProgress(g).toNext))}>
              Next level
            </Btn>
            <Btn disabled={busy} onClick={() => void cheat(dev.giveXp('all', 50))}>
              All +50
            </Btn>
          </Row>
          <Row label="Set level">
            <select className={selectCls} value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Level">
              {Array.from({ length: MAX_LEVEL }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
            <Btn disabled={busy} onClick={() => void cheat(dev.setLevel(sel, Number(level)))}>
              This hero
            </Btn>
            <Btn disabled={busy} onClick={() => void cheat(dev.setLevel('all', Number(level)))}>
              All
            </Btn>
          </Row>
          <Row>
            <Btn disabled={busy || !h.alive} onClick={() => void open()}>
              Open the level-up choice
            </Btn>
          </Row>
        </>
      ) : (
        <p className="text-[0.78rem] text-[#8f8068] italic">Heroes gain experience on Deep Vaults floors only (start one from the title&apos;s Deep Vaults).</p>
      )}
      <p className="f-kicker !text-[0.62rem]">Thresholds (total XP)</p>
      <p className="text-[0.74rem] text-[#cdbb98]">{XP_FOR_LEVEL.map((x, i) => `L${i + 1} ${x}`).join(' · ')}</p>
      <p className="f-kicker !text-[0.62rem]">
        What a foe is worth (slayer; the others {XP.assist * 100}%, a boss ×{XP.bossTimes})
      </p>
      <p className="text-[0.74rem] text-[#cdbb98]">
        {MONSTER_TYPES.map((m) => `${m} ${monsterXp({ maxBody: MONSTERS[m].body, atk: MONSTERS[m].atk, def: MONSTERS[m].def, boss: false })}`).join(' · ')} · secret door{' '}
        {XP.secret} · chest {XP.chest}
      </p>
    </Section>
  );
}
