// The talk as the company would have it, by the game's own rules (src/engine/talk.ts), with the facts one chooses.

import { t } from '../../../src/i18n';
import { useState } from 'react';
import type { FolkId } from '../../../src/content/world/folk';
import type { Reply } from '../../../src/content/world/talks';
import { greeting, nodeOf, pledge, replies } from '../../../src/engine/talk';
import { consumableLabel } from '../../core/catalog';
import type { FactChoice } from '../../core/conditions';
import { answerText, factsToOpen, folkLabel, nodesOf, saidKey, talkFacts, talkText } from '../../core/talks';
import type { LocaleText, ScenarioChapter } from '../../../src/scenario/pack';

const PURSE = 50;

interface Play {
  facts: string[];
  /** Where an answer led; null: their first words. */
  at: string | null;
  gold: number;
  log: string[];
  over: boolean;
}

const begin = (facts: string[], at: string | null = null): Play => ({ facts, at, gold: PURSE, log: [], over: false });

export function TalkPreview({ chapter, folk, known, from, onLine }: { chapter: ScenarioChapter; folk: FolkId; known: FactChoice[]; from: string | null; onLine(node: string): void }) {
  const nodes = nodesOf(chapter, folk);
  const [play, setPlay] = useState<Play>(() => {
    const node = from === null ? undefined : nodeOf(nodes, from);
    if (!node) return begin([]);
    const opens = factsToOpen(nodes, node);
    return opens ? begin(opens) : begin([...(node.when?.has ?? [])], node.id);
  });
  const [lang, setLang] = useState<'en' | 'fr'>('en');
  const node = (play.at !== null && nodeOf(nodes, play.at)) || greeting(nodes, play.facts);
  const { asked, given } = talkFacts(nodes);
  const told = (v: LocaleText | undefined) => v?.[lang] || (v?.en ? `${v.en} (no French yet)` : '…');

  const answer = (r: Reply) => {
    const gold = r.gold ? pledge(r.gold, chapter.quest.order) : 0;
    const news = (r.facts ?? []).filter((f) => !play.facts.includes(f));
    const log = [
      ...news.map((f) => `Remembered: ${f}`),
      ...(r.cost ? [`The hero pays ${r.cost} gold`] : []),
      ...(gold ? [`The company shares ${gold} gold`] : []),
      ...(r.items ?? []).map((it) => `Handed over: ${consumableLabel(it)}`),
      ...(r.bye ? ['The talk ends'] : []),
    ];
    setPlay({ facts: [...play.facts, ...news], at: r.bye ? null : (r.to ?? null), gold: play.gold - (r.cost ?? 0), log: [...play.log, ...log], over: Boolean(r.bye) });
  };

  return (
    <>
      <div className="ed-card">
        <div className="ed-card-head">
          <span className="ed-card-title">{folkLabel(chapter, folk)}</span>
          <div className="ed-segmented" role="group" aria-label="Preview language">
            {(['en', 'fr'] as const).map((l) => <button key={l} type="button" className={lang === l ? 'is-active' : ''} aria-pressed={lang === l} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}
          </div>
        </div>
        <div className="ed-said" aria-live="polite" lang={lang}>
          {!node ? 'They nod, and have nothing to say.' : told(talkText(chapter, saidKey(folk, node.id))).split('\n').map((l, i) => <p key={i}>{l}</p>)}
        </div>
        {node && <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => onLine(node.id)}>Edit “{node.id}”</button>}
        {play.over ? (
          <button type="button" className="ed-btn ed-btn-primary" onClick={() => setPlay({ ...play, over: false })}>Talk to them again</button>
        ) : (
          node && replies(node, play.facts).map((r, i) => (
            <button key={`${node.id}.${i}`} type="button" className="ed-answer" lang={lang} disabled={r.cost !== undefined && r.cost > play.gold} onClick={() => answer(r)}>
              {r.hero && <span className="ed-badge">{t(`hero.${r.hero}.name`)}</span>}
              <span>{told(answerText(chapter, folk, node.id, r.id))}</span>
              {r.cost !== undefined && <span className="ed-badge ed-badge-warn">−{r.cost} gold</span>}
              {r.gold !== undefined && <span className="ed-badge ed-badge-brass">+{pledge(r.gold, chapter.quest.order)} gold</span>}
              {r.items && <span className="ed-badge ed-badge-brass">{r.items.length} item{r.items.length > 1 ? 's' : ''}</span>}
            </button>
          ))
        )}
        {node && !play.over && !replies(node, play.facts).length && <div className="ed-hint">No answer is left here: the game offers to take one’s leave.</div>}
      </div>
      <div className="ed-card">
        <div className="ed-card-head">
          <span className="ed-card-title">What is remembered</span>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => setPlay(begin([]))}>Start again</button>
        </div>
        <div className="ed-hint">Tick what has happened before the talk. The hero has {play.gold} gold.</div>
        {[...new Set([...asked, ...given, ...play.facts])].sort().map((f) => (
          <label key={f} className="ed-check">
            <span className="ed-mono" title={known.find((k) => k.fact === f)?.label}>{f}</span>
            <input
              type="checkbox"
              checked={play.facts.includes(f)}
              onChange={(e) => setPlay({ ...play, at: null, over: false, facts: e.target.checked ? [...play.facts, f] : play.facts.filter((x) => x !== f) })}
            />
          </label>
        ))}
        {play.log.length > 0 && <ol className="ed-play-log">{play.log.map((l, i) => <li key={i}>{l}</li>)}</ol>}
      </div>
    </>
  );
}
