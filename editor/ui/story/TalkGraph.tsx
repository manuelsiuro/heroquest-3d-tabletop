// A conversation at a glance: as a graph of its lines and the links between them, or as a list in the
// order the game reads them.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { FolkId } from '../../../src/content/world/folk';
import type { TalkNode } from '../../../src/content/world/talks';
import { answerText, CARD, nodesOf, saidKey, talkGraph, talkText } from '../../core/talks';
import type { ScenarioChapter } from '../../../src/scenario/pack';
import { conditionText } from './FactFields';

const rem = (n: number) => `${n / 16}rem`;

interface TalkViewProps {
  chapter: ScenarioChapter;
  folk: FolkId;
  selected: string | null;
  /** The lines with something wrong. */
  faulty: ReadonlySet<string>;
  onSelect(node: string): void;
}

/** The chosen line stays in sight, wherever it was chosen. */
function useInSight(selected: string | null) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    void ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected]);
  return ref;
}

const said = (c: ScenarioChapter, folk: FolkId, n: TalkNode) => {
  const v = talkText(c, saidKey(folk, n.id));
  return v.en || v.fr || '(nothing written yet)';
};

export function TalkGraphView({ chapter, folk, selected, faulty, onSelect }: TalkViewProps) {
  const nodes = nodesOf(chapter, folk);
  const graph = useMemo(() => talkGraph(nodes), [nodes]);
  const [zoom, setZoom] = useState(1);
  const chosen = useInSight(selected);
  return (
    <>
      <div className="ed-graph-zoom ed-segmented" role="group" aria-label="Zoom">
        <button type="button" aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => setZoom((z) => z - 0.25)}>−</button>
        <button type="button" aria-label="Zoom to 100%" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
        <button type="button" aria-label="Zoom in" disabled={zoom >= 1.5} onClick={() => setZoom((z) => z + 0.25)}>+</button>
      </div>
      <div className="ed-graph" style={{ width: rem(graph.w), height: rem(graph.h), zoom }}>
        <svg viewBox={`0 0 ${graph.w} ${graph.h}`} aria-hidden="true">
          <defs>
            <marker id="ed-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0L8 4L0 8z" fill="context-stroke" />
            </marker>
          </defs>
          {graph.links.map((l) => (
            <path key={`${l.from}.${l.reply}`} d={l.path} className={l.from === selected ? 'is-out' : l.to === selected ? 'is-in' : ''} markerEnd="url(#ed-arrow)" />
          ))}
        </svg>
        {nodes.map((n) => {
          const box = graph.boxes.get(n.id)!;
          return (
            <button
              key={n.id}
              ref={n.id === selected ? chosen : undefined}
              type="button"
              className={`ed-node ${n.sub ? '' : 'is-opener'} ${n.id === selected ? 'is-active' : ''} ${faulty.has(n.id) ? 'is-faulty' : ''}`}
              aria-pressed={n.id === selected}
              style={{ left: rem(box.x), top: rem(box.y), width: rem(CARD.w), height: rem(box.h) }}
              title={conditionText(n.when) && `Only if: ${conditionText(n.when)}`}
              onClick={() => onSelect(n.id)}
            >
              <span className="ed-node-head" style={{ height: rem(CARD.head) }}>
                <b>{n.id}</b>
                <i>{conditionText(n.when) || (n.sub ? '' : 'always')}</i>
              </span>
              <span className="ed-node-words" style={{ height: rem(CARD.words) }}>{said(chapter, folk, n)}</span>
              {n.replies.map((r, i) => (
                <span key={i} className="ed-node-reply" style={{ height: rem(CARD.row) }}>
                  <span>{answerText(chapter, folk, n.id, r.id)?.en || r.id}</span>
                  {(r.gold || r.items) && <em>gives</em>}
                  {r.cost && <em>−{r.cost}</em>}
                  {r.facts && <em title={r.facts.join(', ')}>fact</em>}
                  <em>{r.bye ? 'end' : r.to === undefined ? 'back' : ''}</em>
                </span>
              ))}
            </button>
          );
        })}
      </div>
    </>
  );
}

export function TalkListView({ chapter, folk, selected, faulty, onSelect }: TalkViewProps) {
  const chosen = useInSight(selected);
  return (
    <ol className="ed-talk-list">
      {nodesOf(chapter, folk).map((n) => (
        <li key={n.id}>
          <button ref={n.id === selected ? chosen : undefined} type="button" className={`ed-line ${n.sub ? 'is-sub' : ''} ${n.id === selected ? 'is-active' : ''} ${faulty.has(n.id) ? 'is-faulty' : ''}`} aria-pressed={n.id === selected} onClick={() => onSelect(n.id)}>
            <span><b>{n.id}</b> <i>{n.sub ? 'after an answer' : conditionText(n.when) ? `opens if ${conditionText(n.when)}` : 'opens the talk'}</i></span>
            <span className="ed-line-words">{said(chapter, folk, n)}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
