// What waits for a company between two quests, or two chapters of a scenario: the road's scene, the
// trinket a boss left, a talent to learn.
import { useState } from 'react';
import { learners, learnTalent, resolvePendingTrinket, victories, type Campaign } from '../../engine/campaign';
import { audio } from '../../game/audio';
import { TrinketOffer } from '../hud/TrinketOffer';
import { menuStage } from '../stage/menuStage';
import { RoadScene } from './Road';
import { TalentChoice } from './Talents';

interface Props {
  campaign: Campaign;
  /** The talents were put off. */
  later: boolean;
  onLater(): void;
  onChange(c: Campaign): void;
}

/** With the road's scene first. `away`: a quest is under way, and its party is the one that counts: the road and the talents wait for it. */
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
  const hero = campaign.party.find((p) => p.cls === learners(campaign)[0]);
  if (!hero || later) return null;
  return (
    <TalentChoice
      key={`${hero.cls}${hero.talents?.length ?? 0}`}
      hero={hero}
      won={victories(campaign)}
      onPick={(cls, id) => {
        audio.play('raise');
        menuStage.play(cls, 'cheer');
        onChange(learnTalent(campaign, cls, id));
      }}
      onLater={onLater}
    />
  );
}
