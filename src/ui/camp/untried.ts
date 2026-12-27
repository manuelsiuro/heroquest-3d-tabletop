// A company that has done nothing yet: its camp shows the way in and little else. The market, the
// spell book, the fire, the logbook and the vale's map come with the first victory, or the first gold.
import { cycleOf } from '../../content/reckoning';
import { companyGold, type Campaign } from '../../engine/campaign';

export const untried = (c: Campaign): boolean => !c.completed.length && !c.world && cycleOf(c) === 1 && !companyGold(c);
