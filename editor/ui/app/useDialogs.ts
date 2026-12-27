// The dialog over the workspace, one at a time, and what it opens on.

import { useCallback, useState } from 'react';
import type { PartyPreset } from '../../../src/scenario/pack';
import type { Fragment } from '../../core/fragment';
import type { StoryPlace } from '../../core/types';
import type { PlaytestRun } from '../../runtime/playtestRun';
import type { StudioTab } from '../campaign/CampaignStudio';
import type { SetupChoices } from '../PlaytestSetup';

export type Modal =
  | 'io' | 'templates' | 'library' | 'balance' | 'playtest' | 'setup' | 'campaign' | 'story'
  | 'palette' | 'help' | 'pieces' | 'replace' | 'versions';

export interface Playtest {
  seed: number;
  preset: PartyPreset;
  finds: boolean;
  run?: PlaytestRun;
}

export function useDialogs() {
  const [modal, setModal] = useState<Modal | null>(null);
  const [storyAt, setStoryAt] = useState<StoryPlace>({ tab: 'talks' });
  const [studioTab, setStudioTab] = useState<StudioTab>('board');
  const [playtest, setPlaytest] = useState<Playtest | null>(null);
  const [setup, setSetup] = useState<SetupChoices>({ company: 'fresh', chain: false, seed: 42 });
  /** The piece to be kept, when the pieces were opened for that. */
  const [saving, setSaving] = useState<Fragment | null>(null);
  return {
    modal,
    open: setModal,
    close: useCallback(() => setModal(null), []),
    storyAt,
    openStory: (at: StoryPlace) => {
      setStoryAt(at);
      setModal('story');
    },
    studioTab,
    setStudioTab,
    playtest,
    openPlaytest: (p: Playtest) => {
      setPlaytest(p);
      setModal('playtest');
    },
    setup,
    setSetup,
    openSetup: (choices: SetupChoices) => {
      setSetup(choices);
      setModal('setup');
    },
    saving,
    openPieces: (piece: Fragment | null) => {
      setSaving(piece);
      setModal('pieces');
    },
  };
}
