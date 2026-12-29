// The quest's screen and the land's, as a phone beside a shared screen has them: the same ones, on flat ground.
import type { ComponentProps } from 'react';
import { Game } from '../../screens/Game';
import { ValeScreen } from '../../screens/Vale';
import { landMapBy } from '../../vale/landMap';
import { createSheetMap } from './sheetMap';
import { useFlat } from './useFlat';

const useSheet = landMapBy(createSheetMap);

export const PadQuest = (props: Omit<ComponentProps<typeof Game>, 'board'>) => <Game {...props} board={useFlat} />;
export const PadVale = (props: Omit<ComponentProps<typeof ValeScreen>, 'drawn'>) => <ValeScreen {...props} drawn={useSheet} />;
