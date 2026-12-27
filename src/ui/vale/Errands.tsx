// What waits for the company: the campaign's next chapter, and the promises it made.
import { questById } from '../../content/quests';
import { PLACES, type PlaceId } from '../../content/world/places';
import { ERRANDS } from '../../content/world/talks';
import type { Campaign } from '../../engine/campaign';
import { ledgerWaits } from '../../engine/ending';
import { placeOf, type Errand } from '../../engine/journey';
import { t } from '../../i18n';
import { Icon, type IconName } from '../forge/icons';
import { TraderPortrait } from '../market/Trader';
import { chapterName, questT } from '../text';

export const ERRAND_LOOK: Record<Errand['kind'], { icon: IconName; tint: string }> = {
  story: { icon: 'flame', tint: 'text-[#ff9a4a]' },
  promise: { icon: 'forward', tint: 'text-[#ffcf7a]' },
  thanks: { icon: 'coin', tint: 'text-[#ffcf7a]' },
};

/** Whom it is for, and where. */
export function errandWords(e: Errand): string {
  const place = t(`place.${e.at}.name`);
  if (e.kind === 'story') return `${chapterName(questById(e.quest).order)} · ${place}`;
  const folk = t(`folk.${e.folk}.name`);
  if (e.later) return t('vale.promise.later', { folk });
  return e.kind === 'thanks' ? t('vale.promise.pay', { folk, place }) : `${t('vale.promise.open', { folk })} · ${place}`;
}

/** An errand by name: its own when it is only words, else its quest's (a chapter's own, or a place's of the vale). */
export function errandTitle(quest: string): string {
  if (ERRANDS[quest]) return t(`errand.${quest}`);
  const at = placeOf(quest);
  return questT(at && PLACES[at].story ? quest : `vale.${quest}`, 'title');
}

/** What the story says once its last chapter is won. */
export const storyOver = (c: Campaign): string => t(ledgerWaits(c) ? 'ending.waits' : 'vale.story.over');

function Row({ e, onPick }: { e: Errand; onPick(p: PlaceId): void }) {
  const { icon, tint } = ERRAND_LOOK[e.kind];
  return (
    <li>
      <button className="f-choice flex min-h-11 w-full items-center gap-2.5 px-2 py-1 text-left" onClick={() => onPick(e.at)}>
        {e.folk ? <TraderPortrait id={e.folk} size={34} /> : <Icon name="flame" size={18} className="mx-1 shrink-0 text-[#ff9a4a]" />}
        <span className="min-w-0 flex-1 text-[0.86rem] leading-tight">
          <span className="block font-bold text-[#f0dcb4]">{errandTitle(e.quest)}</span>
          <span className={`block text-[0.78rem] ${e.kind === 'thanks' ? 'text-[#ffcf7a]' : 'text-[#a8977a]'}`}>{errandWords(e)}</span>
        </span>
        <Icon name={e.kind === 'thanks' ? icon : 'forward'} size={15} className={`shrink-0 ${tint}`} />
      </button>
    </li>
  );
}

function Section({ title, rows, none, onPick }: { title: string; rows: Errand[]; none: string; onPick(p: PlaceId): void }) {
  return (
    <section>
      <h3 className="f-kicker mb-1 !text-[0.66rem]">{title}</h3>
      {rows.length ? (
        <ul className="flex flex-col gap-1">
          {rows.map((e) => (
            <Row key={e.quest} e={e} onPick={onPick} />
          ))}
        </ul>
      ) : (
        <p className="text-[0.86rem] text-[#a8977a] italic">{none}</p>
      )}
    </section>
  );
}

/** `over`: what the story says when no chapter is left. `heard`: how many things the company was told of and has not looked into. */
export function Errands({ all, at, over, heard, onPick }: { all: Errand[]; at: PlaceId; over: string; heard: number; onPick(p: PlaceId): void }) {
  const story = all.filter((e) => e.kind === 'story');
  return (
    <>
      {/* the chapter of the place where the company stands is told above */}
      {story[0]?.at !== at && <Section title={t('vale.story')} rows={story} none={over} onPick={onPick} />}
      <Section title={t('vale.promises')} rows={all.filter((e) => e.kind !== 'story')} none={heard ? t('vale.promise.heard', { n: heard }) : t('vale.promise.none')} onPick={onPick} />
    </>
  );
}
