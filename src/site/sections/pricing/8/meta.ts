import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'pricing',
  layout: 8,
  name: 'Cards on a dark band',
  description: 'A card per plan on the dark band, led by its price, with what it includes and a button.',
  band: 'dark',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
