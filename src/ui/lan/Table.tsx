// The table itself: who sits at it, who plays whom, and where the company goes next.
import { useState } from 'react';
import { REGION_IDS, type RegionId } from '../../content/world/region';
import { HERO_ORDER, type Difficulty, type HeroClass } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import type { Shown } from '../../table/protocol';
import { stairs } from '../../table/room';
import { cannotSeat, COMPANION, headOf, playerOf } from '../../table/seats';
import type { PlayerId } from '../../table/types';
import { DifficultyButton } from '../camp/DifficultyButton';
import { Confirm } from '../components/Modal';
import { Icon, type IconName } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { LAND_LOOK, landName } from '../lands';
import { said } from '../scenario/words';
import { questT } from '../text';
import { NumberModal } from './Number';
import { Dot, Page } from './parts';
import type { LanSession } from './session';
import { nameOf } from './words';

const SMALL = 'f-btn !min-h-11 !px-3 !text-[0.8rem]';

export function TableScreen({ session, room, you, onRole }: { session: LanSession; room: Shown; you: PlayerId; /** To choose again what this device is. */ onRole(): void }) {
  const { order } = session;
  const head = headOf(room);
  const leads = head === you;
  const [ask, setAsk] = useState<null | { title: string; text: string; yes: string; go(): void }>(null);
  const [land, setLand] = useState<RegionId>('vale');
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [pinning, setPinning] = useState(false);
  const numbered = session.view.link.known.some((p) => p.id === you && p.pin);
  const { campaign, quest } = room;
  const tale = room.at === 'tale';
  /** What else there is to play, beside the story. */
  const beside: Array<{ id: 'descend' | 'delve' | 'daily' | 'tales'; icon: IconName; title: string; no?: boolean }> = [
    ...(stairs(room) && !tale ? [{ id: 'descend' as const, icon: 'door' as const, title: t('lan.table.stairs') }] : []),
    { id: 'delve', icon: 'door', title: t('delve.title'), no: !campaign || tale },
    { id: 'daily', icon: 'hourglass', title: t('daily.title') },
    { id: 'tales', icon: 'scroll', title: t('menu.customScenarios') },
  ];

  const footer = (
    <>
      <button className={SMALL} onClick={() => session.link.say({ m: 'leave' })}>
        {t('lan.table.leaveTable')}
      </button>
      {quest && (
        <button className={SMALL} onClick={() => setAsk({ title: t('lan.table.abandon'), text: t('lan.table.abandonConfirm'), yes: t('lan.table.abandon'), go: () => void order({ o: 'abandon' }) })}>
          {t('lan.table.abandon')}
        </button>
      )}
      {tale && !quest && (
        <button className={SMALL} onClick={() => void order({ o: 'turn', to: 'land' })}>
          {t('lan.table.toStory')}
        </button>
      )}
      {campaign || quest || tale ? (
        <button className="f-btn f-btn-ember !min-h-12 flex-1 sm:flex-none sm:px-10" onClick={session.goOn}>
          {t(quest ? 'lan.table.toQuest' : tale ? 'lan.table.toTale' : 'lan.table.toCamp')}
        </button>
      ) : (
        leads && (
          <button
            className="f-btn f-btn-ember !min-h-12 flex-1 sm:flex-none sm:px-10"
            onClick={() => {
              audio.play('select');
              void order({ o: 'begin', region: land, difficulty });
            }}
          >
            {t('lan.table.begin')}
          </button>
        )
      )}
    </>
  );

  return (
    <>
      <Page kicker={room.name || t('lan.kicker')} title={t('lan.table.title')} wide footer={footer}>
        {session.role === 'pad' && session.view.link.seen === null && (
          <p className="f-sheet px-4 py-2.5 leading-snug" role="status">
            {t('lan.table.noWall')}
          </p>
        )}
        {(quest || tale) && <p className="text-[#e3d3b4]">{[tale && said(room.pack!.title), quest && (quest.day ? t('daily.title') : questT(quest.state.questId, 'title'))].filter(Boolean).join(' · ')}</p>}
        <div className="grid gap-5 sm:grid-cols-[2fr_3fr]">
          <section className="flex flex-col gap-2">
            <h2 className="f-kicker">{t('lan.table.players')}</h2>
            <ul className="flex flex-col gap-1.5">
              {room.players.map((p) => {
                const here = room.here.includes(p.id);
                const about = [p.id === you && t('lan.table.you'), p.id === head && t('lan.table.leader'), !here && t('lan.table.away')].filter(Boolean).join(' · ');
                return (
                  <li key={p.id} className="f-socket flex min-h-12 items-center gap-2.5 px-3 py-1.5">
                    <Dot {...p} away={!here} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display leading-tight font-bold text-[#f0dcb4]">{p.name}</span>
                      {about && <span className="block text-[0.8rem] leading-tight text-[#cdbb98]">{about}</span>}
                    </span>
                    {p.id === you && (
                      <button className="f-btn !min-h-11 shrink-0 !px-2.5 !text-[0.78rem]" onClick={() => setPinning(true)}>
                        <Icon name="lock" size={14} />
                        {t(numbered ? 'lan.pin.change' : 'lan.pin.add')}
                      </button>
                    )}
                    {leads && p.id !== you && here && (
                      <button className="f-ghost size-11" title={t('lan.table.makeLeader', { name: p.name })} aria-label={t('lan.table.makeLeader', { name: p.name })} onClick={() => void order({ o: 'lead', to: p.id })}>
                        <Icon name="crown" size={17} />
                      </button>
                    )}
                    {leads && !here && (
                      <button
                        className="f-ghost size-11"
                        title={t('lan.table.drop', { name: p.name })}
                        aria-label={t('lan.table.drop', { name: p.name })}
                        onClick={() => setAsk({ title: t('lan.table.drop', { name: p.name }), text: t('lan.table.dropConfirm', { name: p.name }), yes: t('lan.table.drop', { name: p.name }), go: () => void order({ o: 'drop', id: p.id }) })}
                      >
                        <Icon name="close" size={15} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="f-kicker">{t('lan.table.heroes')}</h2>
            <ul className="flex flex-col gap-1.5">
              {HERO_ORDER.map((hero) => (
                <Seat key={hero} hero={hero} room={room} you={you} onSeat={(to) => void order({ o: 'seat', hero, to })} />
              ))}
            </ul>
            {HERO_ORDER.some((h) => !room.seats[h] && !room.lent[h]) && <p className="text-[0.84rem] leading-snug text-[#cdbb98]">{t('lan.table.unseated')}</p>}
          </section>
        </div>
        {!campaign && !quest && !tale &&
          (leads ? (
            <section className="flex flex-col gap-2">
              <h2 className="f-kicker">{t('lan.table.land')}</h2>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5" role="radiogroup" aria-label={t('lan.table.land')}>
                {REGION_IDS.map((id) => (
                  <button key={id} role="radio" aria-checked={id === land} title={t(`region.${id}.desc`)} className={`f-choice flex min-h-14 items-center gap-2 px-2.5 py-1.5 text-left text-[0.86rem] leading-tight font-bold ${id === land ? 'is-on' : ''}`} onClick={() => setLand(id)}>
                    <Icon name={LAND_LOOK[id].icon} size={24} className="shrink-0" />
                    {landName(id)}
                  </button>
                ))}
              </div>
              <p className="text-[0.92rem] leading-snug text-[#e3d3b4]">{t(`region.${land}.desc`)}</p>
              <DifficultyButton className="self-start" value={difficulty} note={t('party.difficultyLater')} easiest={null} onPick={setDifficulty} />
            </section>
          ) : (
            <p className="text-[#e3d3b4]">{t('lan.table.waitLeader', { name: nameOf(room, head) })}</p>
          ))}
        {!quest && (
          <section className="flex flex-col gap-2">
            <h2 className="f-kicker">{t(campaign ? 'lan.table.beside' : 'lan.table.besideFirst')}</h2>
            <div className="flex flex-wrap gap-1.5">
              {beside.map(({ id, icon, title, no }) => (
                <button key={id} className={SMALL} disabled={no} onClick={() => session.go({ id })}>
                  <Icon name={icon} size={17} />
                  {title}
                </button>
              ))}
            </div>
            {!campaign && <p className="text-[0.84rem] leading-snug text-[#cdbb98]">{t('lan.table.delveLater')}</p>}
            {campaign && tale && <p className="text-[0.84rem] leading-snug text-[#cdbb98]">{t('lan.table.delveApart')}</p>}
          </section>
        )}
        <button className="self-start min-h-11 text-left text-[0.88rem] text-[#cdbb98] underline decoration-[#7d6f5d] underline-offset-4" onClick={onRole}>
          {t(`lan.role.${session.role}`)} · {t('lan.role.change')}
        </button>
      </Page>
      {pinning && <NumberModal has={numbered} onPin={(pin) => session.link.say({ m: 'pin', pin })} onClose={() => setPinning(false)} />}
      {ask && (
        <Confirm
          title={ask.title}
          text={ask.text}
          yes={ask.yes}
          onNo={() => setAsk(null)}
          onYes={() => {
            setAsk(null);
            ask.go();
          }}
        />
      )}
    </>
  );
}

/** One hero and whose they are. */
function Seat({ hero, room, you, onSeat }: { hero: HeroClass; room: Shown; you: PlayerId; onSeat(to: PlayerId | null): void }) {
  const owner = room.players.find((p) => p.id === room.seats[hero]);
  const lent = room.lent[hero];
  // (how long somebody has been gone is for the host's clock to say)
  const may = (to: PlayerId | null) => !cannotSeat(room, you, hero, to, Infinity);
  const others = room.players.filter((p) => p.id !== you && p.id !== playerOf(room, hero) && room.here.includes(p.id) && may(p.id));
  return (
    <li className="f-socket flex flex-wrap items-center gap-2 px-2 py-1.5">
      <FramedPortrait cls={hero} size={44} />
      <span className="min-w-0 flex-1 basis-32">
        <span className="block font-display leading-tight font-bold text-[#f0dcb4]">{t(`hero.${hero}.name`)}</span>
        <span className="flex items-center gap-1.5 text-[0.84rem] leading-tight text-[#cdbb98]">
          {owner ? <Dot {...owner} size={16} away={!room.here.includes(owner.id)} /> : null}
          {owner?.name ?? t('lan.table.companion')}
          {lent && ` · ${lent === COMPANION ? t('lan.table.covered') : t('lan.table.lent', { name: nameOf(room, lent) })}`}
        </span>
      </span>
      {(lent ?? owner?.id) !== you && may(you) && (
        <button className={`${SMALL} f-btn-ember`} onClick={() => onSeat(you)}>
          {t('lan.table.take')}
        </button>
      )}
      {owner?.id === you && may(null) && (
        <button className={SMALL} onClick={() => onSeat(null)}>
          {t('lan.table.leave')}
        </button>
      )}
      {others.length > 0 && (
        // (the words stay beside the players they are about)
        <span className="flex items-center gap-[inherit]">
          <span className="text-[0.84rem] text-[#cdbb98]" aria-hidden="true">{t('lan.table.giveTo')}</span>
          {others.map((p) => (
            <button key={p.id} className="f-ghost size-11" title={t('lan.table.give', { name: p.name })} aria-label={t('lan.table.give', { name: p.name })} onClick={() => onSeat(p.id)}>
              <Dot {...p} size={24} />
            </button>
          ))}
        </span>
      )}
    </li>
  );
}
