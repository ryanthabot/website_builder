import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'pricing',
  layout: 9,
  name: 'Range cards',
  description: 'A card per plan with its price on a scale. The marked plan stands raised.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
