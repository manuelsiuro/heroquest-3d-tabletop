// The quest on the 3D table.
import type { ComponentProps } from 'react';
import { Game } from './Game';
import { useWorld } from './game/useWorld';

export const Game3d = (props: Omit<ComponentProps<typeof Game>, 'board'>) => <Game {...props} board={useWorld} />;
