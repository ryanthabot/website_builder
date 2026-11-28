import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'trust',
  layout: 1,
  name: 'Figure row',
  description: 'Three or four large figures with their labels, side by side in a row.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
