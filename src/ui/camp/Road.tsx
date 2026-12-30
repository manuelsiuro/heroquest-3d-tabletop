// A scene on the road to the next quest (content/road.ts): what is seen, what may be done and what
// it costs or risks, then what came of it.
import { useState } from 'react';
import { BLESSING_N, type BlessingId } from '../../content/blessings';
import { ROAD_OPTIONS, roadOption, type RoadChoice, type RoadEffect } from '../../content/road';
import type { MeetEffect } from '../../content/world/meetings';
import type { CampDo } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import { cannotChoose, roadGold, type RoadGain } from '../../engine/road';
import { audio } from '../../game/audio';
import { useVoice } from '../../game/voice';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { useGoesOn } from '../components/device';
import { Modal } from '../components/Modal';
import { itemDesc } from '../contentText';
import { Icon, type IconName } from '../forge/icons';
import { FindArt, ItemArt } from '../forge/itemArt';
import { RoadArt } from './RoadArt';

export const blessingRule = (id: BlessingId): string => t(`blessing.${id}.desc`, { n: BLESSING_N[id] });

export const EFFECT_ICON: Record<RoadEffect[0], IconName> = { gold: 'coin', item: 'flask', find: 'chest', wound: 'droplet', rest: 'heart', blessing: 'candle' };

/** What an option may bring, in a few words: "about 60 gold", "a wound". */
export const effectText = (c: Campaign, e: RoadEffect): string =>
  e[0] === 'gold' ? t('road.gain.gold', { n: roadGold(c, e[1]) }) : e[0] === 'item' ? t('road.gain.item', { n: e[2], item: t(`item.${e[1]}.name`) }) : e[0] === 'blessing' ? t(`blessing.${e[1]}`) : t(`road.gain.${e[0]}`);

/** What the things an option may bring do, one line a kind (gold and rest say it themselves). */
export function Rules({ effects }: { effects: readonly (RoadEffect | MeetEffect)[] }) {
  const lines = new Map<string, string>();
  for (const e of effects) {
    if (e[0] === 'blessing') lines.set(t(`blessing.${e[1]}`), blessingRule(e[1]));
    else if (e[0] === 'item') lines.set(t(`item.${e[1]}.name`), itemDesc(e[1]));
    else if (e[0] === 'find' || e[0] === 'wound') lines.set(t(`road.gain.${e[0]}`), t(`road.rule.${e[0]}`));
  }
  return [...lines].map(([name, rule]) => (
    <span key={name} className="block w-full text-[0.78rem] leading-snug text-[#cdbb98]">
      <b className="text-[#e3d3b4]">{name}</b> · {rule}
    </span>
  ));
}

/** The sound of what a choice brought. */
export const gainSound = ({ ok, gains }: { ok: boolean; gains: readonly { t: string }[] }): string =>
  !ok ? 'trap_pit' : gains.some((g) => g.t === 'gold') ? 'coins' : gains.some((g) => g.t === 'blessing') ? 'ward' : 'chest';

function Chance({ c, label, effects, bad }: { c: Campaign; label?: string; effects: readonly RoadEffect[]; bad?: boolean }) {
  return (
    <span className={`flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[0.78rem] ${bad ? 'text-[#ff9c86]' : 'text-[#e8c27a]'}`}>
      {label && <b className="f-num">{label}</b>}
      {effects.length ? (
        effects.map((e, i) => (
          <span key={i} className="flex items-center gap-1">
            <Icon name={EFFECT_ICON[e[0]]} size={12} />
            {effectText(c, e)}
          </span>
        ))
      ) : (
        <span>{t('road.gain.nothing')}</span>
      )}
    </span>
  );
}

export function Gain({ g }: { g: RoadGain }) {
  const hero = 'hero' in g ? t(`hero.${g.hero}.name`) : '';
  const art = g.t === 'find' ? <FindArt id={g.id} size={44} /> : g.t === 'item' ? <ItemArt id={g.id} size={44} /> : <Icon name={g.t === 'averted' ? 'shield' : EFFECT_ICON[g.t]} size={26} className={g.t === 'wound' || (g.t === 'blessing' && g.id === 'omen') ? 'text-[#ff7a6a]' : 'text-[#ffcf7a]'} />;
  const words =
    g.t === 'gold' ? t('road.got.gold', { n: g.n })
    : g.t === 'item' || g.t === 'find' ? t('road.got.item', { hero, item: t(`item.${g.id}.name`) })
    : g.t === 'wound' ? t('road.got.wound', { hero })
    : g.t === 'rest' || g.t === 'averted' ? t(`road.got.${g.t}`)
    : `${t(`blessing.${g.id}`)} · ${blessingRule(g.id)}`;
  return (
    <li className="f-socket flex items-center gap-3 px-3 py-2">
      <span className="flex size-11 shrink-0 items-center justify-center">{art}</span>
      <span className="min-w-0 text-[0.9rem] leading-snug text-[#e8d6b2]">{words}</span>
    </li>
  );
}

/** What was chosen on the road, and what came of it. */
export interface RoadTold {
  choice: RoadChoice;
  ok: boolean;
  gains: RoadGain[];
}

/** `told`: what the company chose together, once it has (none yet: null; alone: left out, the scene sees to it). */
export function RoadScene({ campaign, act, onDone, told }: { campaign: Campaign; act: CampDo; onDone(): void; told?: RoadTold | null }) {
  useLang();
  // the scene as it was met: the campaign moves on as soon as something is chosen
  const [met] = useState(campaign);
  const [chosen, setDone] = useState<RoadTold | null>(null);
  const done = told === undefined ? chosen : told;
  const id = met.road!;
  const words = done ? `road.${id}.${done.choice}.${done.ok ? 'ok' : 'bad'}` : `road.${id}.text`;
  useVoice(words);
  useGoesOn(done ? onDone : null, [words]);
  const pick = (choice: RoadChoice | null) => {
    const r = act({ t: 'road', choice });
    if (told !== undefined) return;
    if (!choice) {
      audio.play('page');
      onDone();
      return;
    }
    audio.play(gainSound(r));
    setDone({ choice, ok: r.ok, gains: r.gains });
  };
  return (
    <Modal
      title={t(`road.${id}`)}
      kicker={t('road.kicker')}
      wide
      footer={
        done ? (
          <button className="f-btn f-btn-ember" onClick={onDone} data-autofocus>
            {t('road.on')}
          </button>
        ) : (
          <button className="f-btn" onClick={() => pick(null)}>
            {t('road.leave')}
          </button>
        )
      }
    >
      <div className="mb-3 flex flex-col gap-3 [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:items-center">
      <div className="shrink-0 overflow-hidden shadow-[0_0_0_1px_#5a3c1c,0_0_0_4px_#120d0a] [@media(max-height:520px)]:w-[32%]">
        <RoadArt id={id} className="aspect-[600/190]" />
      </div>
      <div className="f-sheet min-w-0 flex-1 px-4 py-3 [@media(max-height:520px)]:py-1.5" aria-live="polite">
        <p className="text-[1rem] leading-relaxed [@media(max-height:520px)]:text-[0.88rem] [@media(max-height:520px)]:leading-snug first-letter:float-left first-letter:mr-1.5 first-letter:font-display first-letter:text-[2.3rem] first-letter:leading-[0.9] first-letter:text-[#7d2c0c]">
          {t(words)}
        </p>
      </div>
      </div>
      {done ? (
        <ul className="flex flex-col gap-2">
          {done.gains.map((g, i) => (
            <Gain key={i} g={g} />
          ))}
        </ul>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {ROAD_OPTIONS.map((o, i) => {
            const opt = roadOption(id, o);
            const why = cannotChoose(met, id, o);
            const pct = opt.odds === undefined ? undefined : Math.round(opt.odds * 100);
            return (
              <li key={o} className="min-w-0">
                <button
                  className="f-socket f-slot h-full w-full !items-start !justify-start !gap-1.5 px-3.5 py-3 text-left disabled:opacity-80"
                  disabled={Boolean(why)}
                  onClick={() => pick(o)}
                  data-autofocus={i === 0 && !why ? true : undefined}
                >
                  <span className="block text-[0.95rem] leading-tight text-[#f0dcb4]">{t(`road.${id}.${o}`)}</span>
                  <span className="flex flex-col gap-0.5 font-[family-name:var(--font-book)] font-normal tracking-normal normal-case">
                    {(opt.gold || opt.draught) && (
                      <span className="text-[0.78rem] text-[#cdbb98]">{opt.gold ? t('road.cost.gold', { n: roadGold(met, opt.gold) }) : t('road.cost.draught')}</span>
                    )}
                    <Chance c={met} effects={opt.ok} label={pct === undefined ? undefined : t('road.chance', { n: pct })} />
                    {pct !== undefined && <Chance c={met} effects={opt.bad ?? []} bad label={t('road.chance', { n: 100 - pct })} />}
                    <Rules effects={[...opt.ok, ...(opt.bad ?? [])]} />
                    {why && <span className="text-[0.76rem] text-[#ff9c86] italic">{t(why)}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
