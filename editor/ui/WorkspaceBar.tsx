// The bar at the top of the three workspaces, with the switch between them at the same place in each.

import type { ReactNode } from 'react';
import { EdIcon } from './icons';
import { COMMANDS, keyOf } from './shortcuts';

export const WORKSPACES = ['map', 'campaign', 'story'] as const;
export type Workspace = (typeof WORKSPACES)[number];
const ABOUT: Record<Workspace, string> = {
  map: 'Draw and furnish the chapter on screen',
  campaign: 'The whole campaign: chapters, curves, simulation, publish check',
  story: 'Conversations, and every text in English and French',
};

export function WorkspaceBar({ at, onGo, children }: { at: Workspace; onGo(to: Workspace): void; children: ReactNode }) {
  return (
    <header className="ed-topbar">
      <div className="ed-brand">
        <img className="ed-brand-mark" src="/icon.svg" alt="" width={24} height={24} />
        <div>
          <div className="ed-brand-title">Ashen Vaults</div>
          <div className="ed-brand-sub">Level & Scenario Studio</div>
        </div>
      </div>
      <nav className="ed-segmented ed-workspaces" aria-label="Workspaces">
        {WORKSPACES.map((id) => (
          <button key={id} type="button" className={at === id ? 'is-active' : ''} aria-current={at === id ? 'page' : undefined} title={`${ABOUT[id]} (${keyOf(id)})`} onClick={() => at !== id && onGo(id)}>
            <EdIcon name={COMMANDS[id].icon ?? 'fit'} size={13} /> {COMMANDS[id].label}
          </button>
        ))}
      </nav>
      {children}
    </header>
  );
}
