import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'pricing',
  layout: 9,
  name: 'Range cards',
  description: 'A card per plan, its price on a scale: a range between two figures, a from price.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
