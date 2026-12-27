// Collapsible bottom validation diagnostics drawer with jump-to-tile, filter chips, & Quick Fixes.

import { useState } from 'react';
import type { EditorIssue, QuickFixId } from '../core/types';
import { EdIcon } from './icons';

interface ValidationDrawerProps {
  issues: EditorIssue[];
  open: boolean;
  onToggle(): void;
  onJump(issue: EditorIssue): void;
  onFix(fixId: QuickFixId): void;
}

export function ValidationDrawer({ issues, open, onToggle, onJump, onFix }: ValidationDrawerProps) {
  const [filter, setFilter] = useState<'all' | 'error' | 'warning'>('all');
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const visible = filter === 'all' ? issues : issues.filter((i) => i.severity === filter);

  return (
    <section className="ed-drawer" aria-label="Validation diagnostics">
      <div
        className="ed-drawer-bar"
        onClick={onToggle}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onKeyDown={(e) => {
          // A key pressed on a button inside is for that button
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onToggle();
          }
        }}
      >
        <EdIcon name={open ? 'down' : 'up'} size={13} />
        <span style={{ fontWeight: 600, fontSize: '0.71875rem', color: 'var(--ed-text-2)' }}>Validation</span>
        {errors.length === 0 ? (
          <span className="ed-badge ed-badge-ok">
            <EdIcon name="check" size={11} /> Valid Quest
          </span>
        ) : (
          <span className="ed-badge ed-badge-fail">
            <EdIcon name="error" size={11} /> {errors.length} error{errors.length === 1 ? '' : 's'}
          </span>
        )}
        {warnings.length > 0 && (
          <span className="ed-badge ed-badge-warn">
            <EdIcon name="warn" size={11} /> {warnings.length} warning{warnings.length === 1 ? '' : 's'}
          </span>
        )}
        <span style={{ flex: 1 }} />
        {open && issues.length > 0 && (
          <div className="ed-segmented" onClick={(e) => e.stopPropagation()} style={{ marginRight: 4 }}>
            <button type="button" style={{ height: '1.25rem', fontSize: '0.625rem', padding: '0 0.375rem' }} className={filter === 'all' ? 'is-active' : ''} onClick={() => setFilter('all')}>
              All ({issues.length})
            </button>
            <button type="button" style={{ height: '1.25rem', fontSize: '0.625rem', padding: '0 0.375rem' }} className={filter === 'error' ? 'is-active' : ''} onClick={() => setFilter('error')}>
              Errors ({errors.length})
            </button>
            <button type="button" style={{ height: '1.25rem', fontSize: '0.625rem', padding: '0 0.375rem' }} className={filter === 'warning' ? 'is-active' : ''} onClick={() => setFilter('warning')}>
              Warns ({warnings.length})
            </button>
          </div>
        )}
        {!open && issues.length > 0 && (
          <span style={{ color: 'var(--ed-text-3)', fontSize: '0.6875rem', maxWidth: '26.25rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {issues[0].message}
          </span>
        )}
      </div>

      {open && (
        <div className="ed-drawer-list">
          {visible.length === 0 ? (
            <div style={{ padding: '0.625rem 0.5rem', color: 'var(--ed-ok)', fontSize: '0.75rem' }}>
              {issues.length === 0
                ? 'All engine validation checks, design lint, and EN/FR typography checks passed.'
                : `No ${filter}s found.`}
            </div>
          ) : (
            visible.map((issue) => {
              const clickable = Boolean(issue.tile || issue.selection || issue.story);
              return (
                <div
                  key={issue.id}
                  className={`ed-issue ${clickable ? 'is-clickable' : ''}`}
                  role={clickable ? 'button' : undefined}
                  tabIndex={clickable ? 0 : undefined}
                  onClick={() => clickable && onJump(issue)}
                  onKeyDown={(e) => {
                    if (clickable && e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onJump(issue);
                    }
                  }}
                >
                  <span className={`ed-badge ${issue.severity === 'error' ? 'ed-badge-fail' : 'ed-badge-warn'}`}>
                    {issue.source}
                  </span>
                  <span className="ed-issue-msg">{issue.message}</span>
                  {issue.tile && (
                    <span className="ed-mono" style={{ color: 'var(--ed-text-3)', fontSize: '0.65625rem' }}>
                      ({issue.tile[0]},{issue.tile[1]})
                    </span>
                  )}
                  {issue.fixId && (
                    <button
                      type="button"
                      className="ed-btn ed-btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onFix(issue.fixId!);
                      }}
                    >
                      {issue.fixLabel ?? 'Quick fix'}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
