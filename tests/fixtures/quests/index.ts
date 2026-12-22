// The ten campaign quests as they were before habitats: boards for the tests of the rules, which
// place their foes by tile and id, so that rewriting the campaign never breaks them. Importing this
// file (tests/helpers.ts does) puts the copies before the real quests of the same id in questById;
// a test file runs on its own, so the others still get the real ones. Tests about the campaign
// itself import src/content/quests, and nothing from here or from the helpers.
// Never edit these to follow the campaign: a rule that needs another board makes its own quest.
import { registerCustomQuest } from '../../../src/content/quests';
import type { QuestDef } from '../../../src/engine/types';
import { ARCHIVE } from './archive';
import { ASHGATE } from './ashgate';
import { BELLFIELD } from './bellfield';
import { CARTOGRAPHER } from './cartographer';
import { CINDERS } from './cinders';
import { FALLINGHALL } from './fallinghall';
import { GALLERIES } from './galleries';
import { LANTERNS } from './lanterns';
import { SUNKEN } from './sunken';
import { THRONE } from './throne';

export { ARCHIVE, ASHGATE, BELLFIELD, CARTOGRAPHER, CINDERS, FALLINGHALL, GALLERIES, LANTERNS, SUNKEN, THRONE };

/** In the campaign's order (each quest's `order` is its index here). */
export const BOARDS: QuestDef[] = [ASHGATE, LANTERNS, BELLFIELD, CARTOGRAPHER, GALLERIES, CINDERS, SUNKEN, ARCHIVE, FALLINGHALL, THRONE];

BOARDS.forEach(registerCustomQuest);
