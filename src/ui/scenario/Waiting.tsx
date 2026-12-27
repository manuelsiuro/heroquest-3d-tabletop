// What waits for a scenario's company between two chapters: the trinket a boss left, a talent to learn.
import { learners, learnTalent, resolvePendingTrinket, victories, type Campaign } from '../../engine/campaign';
import { audio } from '../../game/audio';
import { TalentChoice } from '../camp/Talents';
import { TrinketOffer } from '../hud/TrinketOffer';
import { menuStage } from '../stage/menuStage';

export function Waiting({ campaign, later, onLater, onChange }: { campaign: Campaign; /** The talents were put off. */ later: boolean; onLater(): void; onChange(c: Campaign): void }) {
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
