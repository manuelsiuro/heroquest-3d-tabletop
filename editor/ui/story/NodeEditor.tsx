// One line of a conversation: what is said, when, and what the company may answer.

import { useState } from 'react';
import type { FolkId } from '../../../src/content/world/folk';
import type { Reply, TalkNode } from '../../../src/content/world/talks';
import { pledge } from '../../../src/engine/talk';
import {
  addNode, addReply, answerText, BLANK, deleteNode, deleteReply, duplicateNode, duplicateReply, type KnownFact, moveNode, moveReply, nodeIdError, nodesOf,
  patchNode, patchReply, renameNode, renameReply, replyIdError, replyKey, saidKey, setTalkText, talkText,
} from '../../core/talks';
import type { ScenarioChapter } from '../../core/types';
import { EdIcon, type EdIconName } from '../icons';
import { ItemCounter, OptionalNumberField } from '../inspector/fields';
import { ConditionFields, FactList } from './FactFields';
import { LocalePair } from './LocalePair';

type EditChapter = (change: (c: ScenarioChapter) => ScenarioChapter, coalesceKey?: string) => boolean;

/** A name that takes effect when the field is left: texts and links go by it, and half a name must not be one. */
function NameField({ label, value, error, onRename }: { label: string; value: string; error(name: string): string | null; onRename(name: string): void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const bad = draft !== null && draft !== value ? error(draft.trim()) : null;
  const commit = () => {
    if (draft !== null && !bad && draft.trim() !== value) onRename(draft.trim());
    setDraft(null);
  };
  return (
    <label className="ed-field" style={{ flex: 1, minWidth: 0 }}>
      <span className="ed-label">{label}</span>
      <input
        className="ed-input ed-mono"
        value={draft ?? value}
        aria-invalid={bad !== null}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape' && draft !== null) {
            e.stopPropagation();
            setDraft(null);
          }
        }}
      />
      {bad && <span className="ed-hint" style={{ color: 'var(--ed-fail)' }}>{bad}</span>}
    </label>
  );
}

function IconButton({ icon, label, disabled, danger, onClick }: { icon: EdIconName; label: string; disabled?: boolean; danger?: boolean; onClick(): void }) {
  return (
    <button type="button" className={`ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon ${danger ? 'ed-btn-danger' : ''}`} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <EdIcon name={icon} size={11} />
    </button>
  );
}

interface NodeProps {
  chapter: ScenarioChapter;
  folk: FolkId;
  node: TalkNode;
  known: KnownFact[];
  editChapter: EditChapter;
  onSelect(node: string | null): void;
  onPlay(): void;
  onToast(msg: string): void;
}

export function NodeEditor(props: NodeProps) {
  const { chapter, folk, node, known, editChapter, onSelect } = props;
  const nodes = nodesOf(chapter, folk);
  const at = nodes.indexOf(node);
  const key = saidKey(folk, node.id);
  return (
    <>
      <div className="ed-card">
        <div className="ed-card-head">
          <span className="ed-card-title">Line</span>
          <div style={{ display: 'flex', gap: 2 }}>
            <IconButton icon="play" label="Play the talk from this line" onClick={props.onPlay} />
            <IconButton icon="up" label="Move line earlier" disabled={at === 0} onClick={() => editChapter((c) => moveNode(c, folk, node.id, -1))} />
            <IconButton icon="down" label="Move line later" disabled={at === nodes.length - 1} onClick={() => editChapter((c) => moveNode(c, folk, node.id, 1))} />
            <IconButton
              icon="copy"
              label="Duplicate line"
              onClick={() => {
                let id = node.id;
                editChapter((c) => {
                  const res = duplicateNode(c, folk, node.id);
                  id = res.id;
                  return res.chapter;
                });
                onSelect(id);
              }}
            />
            <IconButton
              icon="trash"
              label="Delete line"
              danger
              onClick={() => {
                let freed = 0;
                editChapter((c) => {
                  const res = deleteNode(c, folk, node.id);
                  freed = res.freed;
                  return res.chapter;
                });
                onSelect(null);
                props.onToast(freed ? `Deleted: ${freed} answer${freed > 1 ? 's' : ''} that led here now go${freed > 1 ? '' : 'es'} back to the first words` : 'Deleted line');
              }}
            />
          </div>
        </div>
        <NameField
          label="Name (yours, never shown)"
          value={node.id}
          error={(id) => nodeIdError(nodes, id, node)}
          onRename={(id) => {
            editChapter((c) => renameNode(c, folk, node.id, id));
            onSelect(id);
          }}
        />
        <LocalePair label="What is said" multiline value={talkText(chapter, key)} onChange={(v) => editChapter((c) => setTalkText(c, key, v), `talk:${key}`)} />
        <div className="ed-segmented" role="group" aria-label="When it is said">
          <button type="button" style={{ flex: 1 }} className={node.sub ? '' : 'is-active'} aria-pressed={!node.sub} onClick={() => editChapter((c) => patchNode(c, folk, node.id, { sub: undefined }))}>
            Opens the talk
          </button>
          <button type="button" style={{ flex: 1 }} className={node.sub ? 'is-active' : ''} aria-pressed={Boolean(node.sub)} onClick={() => editChapter((c) => patchNode(c, folk, node.id, { sub: true }))}>
            After an answer
          </button>
        </div>
        <div className="ed-hint">{node.sub ? 'Said only when an answer leads to it.' : 'They open with the first of these lines, from top to bottom, whose condition holds.'}</div>
        <ConditionFields when={node.when} known={known} onChange={(when) => editChapter((c) => patchNode(c, folk, node.id, { when }))} />
      </div>

      {node.replies.map((r, i) => <ReplyCard key={i} {...props} reply={r} index={i} />)}
      <button type="button" className="ed-btn" onClick={() => editChapter((c) => addReply(c, folk, node.id))}>
        <EdIcon name="plus" size={12} /> Add answer
      </button>
    </>
  );
}

const NEW = '+new';

function ReplyCard({ chapter, folk, node, known, editChapter, onSelect, reply: r, index }: NodeProps & { reply: Reply; index: number }) {
  const [more, setMore] = useState(Boolean(r.gold || r.cost || r.items || r.when));
  const nodes = nodesOf(chapter, folk);
  const key = replyKey(folk, node.id, r.id);
  const own = talkText(chapter, key);
  const edit = (patch: Partial<Omit<Reply, 'id'>>, coalesce?: string) => editChapter((c) => patchReply(c, folk, node.id, index, patch), coalesce && `reply:${folk}:${node.id}:${index}:${coalesce}`);
  const target = r.bye ? 'bye' : r.to === undefined ? 'back' : `to:${r.to}`;
  const paid = r.gold ? pledge(r.gold, chapter.quest.order) : 0;
  return (
    <div className="ed-card" role="group" aria-label={`Answer ${index + 1}`}>
      <div className="ed-card-head">
        <span className="ed-card-title">Answer {index + 1}</span>
        <div style={{ display: 'flex', gap: 2 }}>
          <IconButton icon="up" label="Move answer up" disabled={index === 0} onClick={() => editChapter((c) => moveReply(c, folk, node.id, index, -1))} />
          <IconButton icon="down" label="Move answer down" disabled={index === node.replies.length - 1} onClick={() => editChapter((c) => moveReply(c, folk, node.id, index, 1))} />
          <IconButton icon="copy" label="Duplicate answer" onClick={() => editChapter((c) => duplicateReply(c, folk, node.id, index))} />
          <IconButton icon="trash" label="Delete answer" danger onClick={() => editChapter((c) => deleteReply(c, folk, node.id, index))} />
        </div>
      </div>
      <LocalePair label="The company says" value={own} hints={own.en || own.fr ? undefined : (answerText(chapter, folk, node.id, r.id) ?? BLANK)} onChange={(v) => editChapter((c) => setTalkText(c, key, v), `talk:${key}`)} />
      <label className="ed-field">
        <span className="ed-label">Then</span>
        <select
          className="ed-select"
          value={target}
          onChange={(e) => {
            const v = e.target.value;
            if (v === NEW) {
              let id = '';
              editChapter((c) => {
                const made = addNode(c, folk, true);
                id = made.id;
                return patchReply(made.chapter, folk, node.id, index, { to: id, bye: undefined });
              });
              return onSelect(id);
            }
            edit(v === 'bye' ? { bye: true, to: undefined } : { bye: undefined, to: v === 'back' ? undefined : v.slice('to:'.length) });
          }}
        >
          <option value="bye">the talk ends</option>
          <option value="back">back to their first words</option>
          <option value={NEW}>a new line…</option>
          <optgroup label="They say">
            {nodes.map((n) => <option key={n.id} value={`to:${n.id}`}>{n.id}{talkText(chapter, saidKey(folk, n.id)).en && `: ${talkText(chapter, saidKey(folk, n.id)).en.slice(0, 48)}`}</option>)}
            {r.to !== undefined && !nodes.some((n) => n.id === r.to) && <option value={target}>{r.to} (not there)</option>}
          </optgroup>
        </select>
      </label>
      <FactList label="Remembered from now on" facts={r.facts} known={known} onChange={(facts) => edit({ facts })} />
      <details className="ed-more" open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
        <summary>Gold, items, condition, name</summary>
        <div className="ed-field-row">
          <OptionalNumberField label="Pays the company" min={1} value={r.gold} placeholder="0" onChange={(gold) => edit({ gold }, 'gold')} />
          <OptionalNumberField label="Costs the hero" min={1} value={r.cost} placeholder="0" onChange={(cost) => edit({ cost }, 'cost')} />
        </div>
        {paid > 0 && paid !== r.gold && <div className="ed-hint">{paid} gold in this chapter: what is paid grows with the quest’s order.</div>}
        <span className="ed-label">Hands over</span>
        <ItemCounter items={r.items ?? []} onChange={(items) => edit({ items })} />
        <ConditionFields when={r.when} known={known} onChange={(when) => edit({ when })} />
        <NameField label="Name (yours, never shown)" value={r.id} error={(id) => replyIdError(nodes, node, id, r)} onRename={(id) => editChapter((c) => renameReply(c, folk, node.id, index, id))} />
      </details>
    </div>
  );
}
