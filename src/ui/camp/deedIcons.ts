import type { DeedId } from '../../content/deeds';
import type { IconName } from '../forge/icons';

export const DEED_ICON: Record<DeedId, IconName> = {
  first_light: 'candle', all_home: 'heart', untouched: 'shield', swift: 'boots', still_waters: 'droplet', high_tide: 'flame',
  shoulders: 'hand', lifeline: 'hand', whirlwind: 'swords', heavy_hand: 'swords', safe_steps: 'search', mender: 'flask',
  lords: 'skull', king: 'crown', grim_king: 'crown', ledger_burned: 'flame', ledger_read: 'speech', ledger_kept: 'key',
  bell: 'droplet', noon: 'flame', winter: 'hourglass', grove: 'hand', five_lands: 'map',
  reckoning_2: 'scroll', reckoning_3: 'scroll', reckoning_4: 'scroll', oath_lamp: 'candle', oath_water: 'droplet', oath_worthy: 'swords', oath_bare: 'crown',
  oath_scars: 'heart', oath_cup: 'flask', oath_stone: 'lock', oath_drums: 'speech', wayfarers: 'map', masters: 'mind', purse: 'coin', delvers: 'door',
  daily_one: 'hourglass', daily_seven: 'hourglass', slain_100: 'skull', slain_1000: 'skull', kinds_30: 'book', kinds_100: 'book',
  finds_30: 'bag', finds_100: 'bag',
};
