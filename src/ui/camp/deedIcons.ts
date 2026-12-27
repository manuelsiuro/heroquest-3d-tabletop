import type { DeedId } from '../../content/deeds';
import type { IconName } from '../forge/icons';

export const DEED_ICON: Record<DeedId, IconName> = {
  first_light: 'candle', all_home: 'heart', untouched: 'shield', swift: 'boots', still_waters: 'droplet', high_tide: 'flame',
  shoulders: 'hand', lifeline: 'hand', whirlwind: 'swords', heavy_hand: 'swords', safe_steps: 'search', mender: 'flask',
  lords: 'skull', king: 'crown', grim_king: 'crown', ledger_burned: 'flame', ledger_read: 'speech', ledger_kept: 'key', wayfarers: 'map', masters: 'mind', purse: 'coin', delvers: 'door',
  daily_one: 'hourglass', daily_seven: 'hourglass', slain_100: 'skull', slain_1000: 'skull', kinds_30: 'book', kinds_100: 'book',
  finds_30: 'bag', finds_100: 'bag',
};
