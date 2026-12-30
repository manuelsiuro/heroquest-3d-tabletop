// Talking with a villager (engine/talk.ts): their face, their words, and what the company may answer,
// with what each answer brings or costs.
import { useEffect, useRef, useState } from 'react';
import type { FolkId } from '../../content/world/folk';
import type { Reply, TalkNode } from '../../content/world/talks';
import { questOf } from '../../engine/queries';
import { greeting, nodeOf, pledge, replies, speakers, talkFacts, talksOf } from '../../engine/talk';
import type { GameState, HeroState } from '../../engine/types';
import { audio } from '../../game/audio';
import { useVoice } from '../../game/voice';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { replyText } from '../contentText';
import { folkName, folkTitle, tr } from '../text';
import { Modal } from '../components/Modal';
import { Icon } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { Purse } from '../market/HeroBar';
import { TraderPortrait } from '../market/Trader';
import { useShort } from '../stage/menuStage';

export function TalkPanel(props: {
  state: GameState;
  hero: HeroState;
  folk: FolkId;
  busy: boolean;
  /** Says it; null when the engine refuses. */
  onAnswer(node: string, reply: string): Promise<unknown>;
  onClose(): void;
  /** Told of each page that is open, and of the end of the talk (null). */
  onPage?(node: string | null): void;
  /** The page to show, where another device has the talk. */
  page?: string;
}) {
  useLang();
  const short = useShort();
  const { state: s, folk, hero } = props;
  const facts = talkFacts(s);
  /** Where an answer led; null: their first words, as things stand. */
  const [at, setAt] = useState<string | null>(null);
  const quest = questOf(s);
  const nodes = talksOf(quest, folk);
  const open = props.page ?? at;
  const node = (open && nodeOf(nodes, open)) || greeting(nodes, facts);
  const words = node ? `talk.${folk}.${node.id}` : 'talk.none';
  const choices = node ? replies(node, facts, speakers(s)) : [];
  useVoice(words);
  const onPage = useRef(props.onPage);
  onPage.current = props.onPage;
  const page = node?.id;
  useEffect(() => onPage.current?.(page ?? ''), [page]);
  useEffect(() => () => onPage.current?.(null), []);
  const title = folkTitle(s.questId, folk);

  // the page turned and took its buttons with it: the keyboard goes on from the first answer
  const answers = useRef<HTMLUListElement>(null);
  const turned = useRef(false);
  useEffect(() => {
    if (!turned.current || props.busy) return;
    turned.current = false;
    if (document.activeElement === document.body) answers.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
  }, [node?.id, props.busy]);

  const answer = async (node: TalkNode, r: Reply) => {
    audio.play('page');
    // an answer that changes something is said in the game; the others only turn the page
    if (r.facts || r.gold || r.cost || r.items) {
      if ((await props.onAnswer(node.id, r.id)) === null) return;
    }
    if (r.bye) props.onClose();
    else {
      turned.current = true;
      setAt(r.to ?? null);
    }
  };

  return (
    <Modal title={tr(folkName(s.questId, folk))} kicker={title ? tr(title) : undefined} onClose={props.onClose} wide={short}>
      {/* a phone on its side: the words on the left, the answers in sight on the right */}
      <div className={short ? 'grid grid-cols-[1.15fr_1fr] items-start gap-3' : ''}>
      <div className={`flex items-start gap-3 ${short ? '' : 'mb-3'}`}>
        <span className={short ? 'hidden' : 'flex max-[480px]:hidden'}>
          <TraderPortrait id={folk} size={88} hot />
        </span>
        <span className={short ? 'flex' : 'flex min-[481px]:hidden'}>
          <TraderPortrait id={folk} size={64} hot />
        </span>
        <div className="f-sheet min-w-0 flex-1 px-4 py-3" aria-live="polite">
          {t(words)
            .split('\n')
            .map((line, i) => (
              <p key={i} className="mb-1.5 text-[1rem] leading-relaxed last:mb-0">
                {line}
              </p>
            ))}
        </div>
      </div>
      <ul ref={answers} className="flex flex-col gap-1.5">
        {node && choices.map((r, i) => {
          const poor = r.cost !== undefined && hero.gold < r.cost;
          const gain = [r.gold && t('talk.gold', { n: pledge(r.gold, quest.order) }), ...(r.items ?? []).map((it) => t(`item.${it}.name`))].filter(Boolean).join(' · ');
          return (
            <li key={`${node.id}.${r.id}`}>
              <button className="f-choice flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left" disabled={(props.busy && !props.page) || poor} onClick={() => void answer(node, r)} data-autofocus={i === 0 ? true : undefined}>
                {r.hero && <FramedPortrait cls={r.hero} size={40} hot />}
                <span className="min-w-0 flex-1 text-[0.98rem] leading-snug text-[#f0dcb4]">
                  {r.hero && <span className="f-kicker block !text-[0.66rem]">{t(`hero.${r.hero}.name`)}</span>}
                  {replyText(folk, node.id, r.id)}
                </span>
                {gain && <span className="shrink-0 text-right text-[0.8rem] leading-tight text-[#e8c27a]">{gain}</span>}
                {r.cost !== undefined && (
                  <span className={`f-num flex shrink-0 items-center gap-1 text-[0.86rem] ${poor ? 'text-[#ff9c86]' : 'text-[#e8c27a]'}`} title={poor ? t('shop.tooPoor') : undefined}>
                    <Icon name="coin" size={13} />−{r.cost}
                  </span>
                )}
              </button>
            </li>
          );
        })}
        {/* nothing they could answer: they may at least take their leave */}
        {!choices.length && (
          <li>
            <button className="f-choice flex min-h-12 w-full items-center px-4 py-2 text-left text-[0.98rem] leading-snug text-[#f0dcb4]" onClick={props.onClose} data-autofocus>
              {t('talk.any.bye')}
            </button>
          </li>
        )}
      </ul>
      </div>
      <div className="mt-3 flex items-center justify-end gap-2 text-[0.82rem] text-[#a8977a]">
        {t(`hero.${hero.id}.name`)} <Purse gold={hero.gold} />
      </div>
    </Modal>
  );
}
