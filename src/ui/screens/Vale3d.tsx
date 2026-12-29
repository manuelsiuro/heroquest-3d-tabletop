// The land on its 3D map.
import type { ComponentProps } from 'react';
import { createValeMap } from '../../render/vale/valeMap';
import { landMapBy } from '../vale/landMap';
import { ValeScreen } from './Vale';

const useValeMap = landMapBy(createValeMap);

export const Vale3d = (props: Omit<ComponentProps<typeof ValeScreen>, 'drawn'>) => <ValeScreen {...props} drawn={useValeMap} />;
