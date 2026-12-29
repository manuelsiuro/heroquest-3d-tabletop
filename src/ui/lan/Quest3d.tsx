// A quest of the table on the 3D board, once its figures are there.
import type { ComponentProps } from 'react';
import { gameFigures } from '../../render/models';
import { FigureGate } from '../components/FigureGate';
import { Game3d } from '../screens/Game3d';
import { questT } from '../text';

export const Quest3d = (props: ComponentProps<typeof Game3d>) => (
  <FigureGate ids={gameFigures(props.start)} title={questT(props.start.questId, 'title')} onBack={props.onExit}>
    <Game3d {...props} />
  </FigureGate>
);
