// What waits for a company between two quests, or two chapters of a scenario: the road's scene, the
// trinket a boss left, the choices of a level.
import { useState } from 'react';
import { resolvePendingTrinket, type Campaign } from '../../engine/campaign';
import { TrinketOffer } from '../hud/TrinketOffer';
import { RoadScene } from './Road';
import { LevelUp } from './LevelUp';

interface Props {
  campaign: Campaign;
  /** The levels' choices were put off. */
  later: boolean;
  onLater(): void;
  onChange(c: Campaign): void;
}

/** With the road's scene first. `away`: a quest is under way, and its party is the one that counts: the road and the levels wait for it. */
export function WaitingOnRoad({ away, ...p }: Props & { away: boolean }) {
  /** The scene's outcome is on screen (the campaign has moved on already). */
  const [onRoad, setOnRoad] = useState(false);
  if (!p.campaign.pendingTrinket && ((p.campaign.road && !away) || onRoad))
    return (
      <RoadScene
        campaign={p.campaign}
        onChange={(next) => {
          setOnRoad(true);
          p.onChange(next);
        }}
        onDone={() => setOnRoad(false)}
      />
    );
  return <Waiting {...p} later={p.later || away} />;
}

export function Waiting({ campaign, later, onLater, onChange }: Props) {
  const offer = campaign.pendingTrinket;
  if (offer) return <TrinketOffer offer={offer} worn={campaign.party.find((p) => p.cls === offer.hero)?.trinket} onPick={(pick) => onChange(resolvePendingTrinket(campaign, pick))} />;
  return later ? null : <LevelUp campaign={campaign} onChange={onChange} onLater={onLater} />;
}
