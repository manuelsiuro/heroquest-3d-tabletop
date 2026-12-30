// How to play: a page a subject (help/pages.tsx), and a search over them all.
import { useDeferredValue, useLayoutEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { inQuery, plainWords } from '../../lib/words';
import { Modal } from '../components/Modal';
import { Icon } from '../forge/icons';
import { PAGES } from './help/pages';
import { Searching } from './help/parts';

type Tab = keyof typeof PAGES;
const TAB_IDS = Object.keys(PAGES) as Tab[];

/** The tab chosen comes into sight in the row (it slides sideways on phones). */
const showTab = (el: HTMLElement | null) => {
  const row = el?.parentElement;
  if (row) row.scrollLeft = el.offsetLeft - row.offsetLeft - (row.clientWidth - el.offsetWidth) / 2;
};

/** Leaves on screen what speaks of the words searched for, and counts the topics left. */
function sift(root: HTMLElement, query: string): number {
  const speaks = (e: Element | null) => e !== null && inQuery(e.textContent ?? '', query);
  /** Shows the entries that match (all of them under a title that does); true when one is left. */
  const siftEntries = (box: Element, all: boolean) => {
    const entries = [...box.querySelectorAll<HTMLElement>('[data-entry]')];
    for (const e of entries) e.hidden = !all && !speaks(e);
    return entries.some((e) => !e.hidden);
  };
  let found = 0;
  for (const topic of root.querySelectorAll<HTMLElement>('[data-topic]')) {
    let any = speaks(topic.querySelector('[data-words]'));
    if (siftEntries(topic, speaks(topic.querySelector('h3')))) any = true;
    for (const list of topic.querySelectorAll<HTMLElement>('[data-list]')) {
      const named = speaks(list.querySelector('[data-list-title]'));
      list.hidden = !(list.querySelector('[data-entry]') ? siftEntries(list, named) || named : speaks(list));
      if (!list.hidden) any = true;
    }
    topic.hidden = !any;
    if (any) found++;
  }
  for (const page of root.querySelectorAll<HTMLElement>('[data-page]')) page.hidden = !page.querySelector('[data-topic]:not([hidden])');
  return found;
}

/** Every page at once, less what does not speak of `query`. */
function Results({ query }: { query: string }) {
  const lang = useLang();
  const box = useRef<HTMLDivElement>(null);
  const [found, setFound] = useState<number | null>(null);
  useLayoutEffect(() => {
    setFound(sift(box.current!, query));
    box.current!.closest('.scroll-y')!.scrollTop = 0;
  }, [query, lang]);
  return (
    <Searching value={true}>
      <p className="mb-4 text-[0.92rem] text-[#cdbb98] italic" role="status">
        {found ? t('help.find.found', { n: found }) : t('help.find.none', { q: query })}
      </p>
      <div ref={box}>
        {TAB_IDS.map((k) => {
          const Page = PAGES[k];
          return (
            <section key={k} data-page aria-label={t(`help.tab.${k}`)}>
              <p className="f-kicker mb-2">{t(`help.tab.${k}`)}</p>
              <Page />
            </section>
          );
        })}
      </div>
    </Searching>
  );
}

export function Help({ onClose }: { onClose(): void }) {
  useLang();
  const [tab, setTab] = useState<Tab>('basics');
  const [words, setWords] = useState('');
  // (one letter is in everything)
  const query = useDeferredValue(plainWords(words).length > 1 ? words.trim() : '');
  const Page = PAGES[tab];
  const field = useRef<HTMLInputElement>(null);
  const clear = () => {
    setWords('');
    field.current?.focus();
  };
  return (
    <Modal
      title={t('help.title')}
      onClose={onClose}
      wide
      top={
        <div className="flex flex-col gap-1 [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:items-center [@media(max-height:520px)]:gap-3">
          <label className="f-socket flex min-h-11 items-center gap-2.5 px-3.5 [@media(max-height:520px)]:w-[13rem] [@media(max-height:520px)]:shrink-0">
            <Icon name="search" size={16} className="shrink-0 text-[#d9a35a]" />
            <input
              ref={field}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              value={words}
              placeholder={t('help.find')}
              aria-label={t('help.find')}
              className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-[#f0dcb4] outline-none placeholder:text-[#a08f74]"
              onChange={(e) => setWords(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur(); // a phone's keyboard goes, and the answers show
                if (e.key !== 'Escape' || !words) return;
                e.stopPropagation(); // (the next one closes Help)
                clear();
              }}
            />
            {words && (
              <button className="f-ghost" onClick={clear} aria-label={t('help.find.clear')}>
                <Icon name="close" size={13} />
              </button>
            )}
          </label>
          <div role="tablist" aria-label={t('help.title')} className="scroll-x flex min-w-0 gap-1.5 sm:flex-wrap [@media(max-height:520px)]:flex-nowrap">
            {TAB_IDS.map((k) => {
              const on = tab === k && !query;
              return (
                <button
                  key={k}
                  role="tab"
                  id={`tab-${k}`}
                  aria-selected={on}
                  aria-controls="help-page"
                  ref={on ? showTab : undefined}
                  className={`f-choice min-h-11 shrink-0 px-3 font-display text-[0.8rem] font-bold tracking-wide ${on ? 'is-on' : ''}`}
                  onClick={() => {
                    setWords('');
                    setTab(k);
                  }}
                >
                  {t(`help.tab.${k}`)}
                </button>
              );
            })}
          </div>
        </div>
      }
    >
      <div role="tabpanel" id="help-page" key={query ? 'found' : tab} aria-labelledby={query ? undefined : `tab-${tab}`}>
        {query ? <Results query={query} /> : <Page />}
      </div>
    </Modal>
  );
}
