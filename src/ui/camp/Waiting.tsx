// What waits for a company between two quests, or two chapters of a scenario: the road's scene, the
// trinket a boss left, the choices of a level.
import { useState } from 'react';
import type { CampDo } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import type { HeroClass } from '../../engine/types';
import { TrinketOffer } from '../hud/TrinketOffer';
import { RoadScene } from './Road';
import { LevelUp } from './LevelUp';

interface Props {
  campaign: Campaign;
  /** The levels' choices were put off. */
  later: boolean;
  onLater(): void;
  act: CampDo;
  /** Whose levels are chosen here (none: everybody's). */
  who?: readonly HeroClass[];
}

/** With the road's scene first. `away`: a quest is under way, and its party is the one that counts: the road and the levels wait for it. */
export function WaitingOnRoad({ away, ...p }: Props & { away: boolean }) {
  /** The scene's outcome is on screen (the campaign has moved on already). */
  const [onRoad, setOnRoad] = useState(false);
  if (!p.campaign.pendingTrinket && ((p.campaign.road && !away) || onRoad))
    return (
      <RoadScene
        campaign={p.campaign}
        act={(a) => {
          setOnRoad(true);
          return p.act(a);
        }}
        onDone={() => setOnRoad(false)}
      />
    );
  return <Waiting {...p} later={p.later || away} />;
}

export function Waiting({ campaign, later, onLater, act, who }: Props) {
  const offer = campaign.pendingTrinket;
  if (offer) return <TrinketOffer offer={offer} worn={campaign.party.find((p) => p.cls === offer.hero)?.trinket} onPick={(pick) => act({ t: 'trinket', hero: offer.hero, pick })} />;
  return later ? null : <LevelUp campaign={campaign} who={who} act={act} onLater={onLater} />;
}
